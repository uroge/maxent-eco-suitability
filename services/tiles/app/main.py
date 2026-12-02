from __future__ import annotations

import hmac
import os
import re
from typing import Annotated, Literal

import numpy
from fastapi import Depends, FastAPI, Header, HTTPException, Query, Response
from rasterio.errors import RasterioError
from rio_tiler.colormap import cmap
from rio_tiler.errors import PointOutsideBounds, TileOutsideBounds
from rio_tiler.io import COGReader
from rio_tiler.utils import render

from .colors import THRESHOLD_COLORMAP, VIRIDIS_STOPS, suitability_colormap
from .suitability import display_tile, statistical_window

OBJECT_KEY = re.compile(r"^analyses/an_[a-z0-9]{32}/(?:results|map-assets)/[A-Za-z0-9._/-]+$")
MAX_TILE_BYTES = 2 * 1024 * 1024
SUITABILITY_COLORMAPS = {
    "terrain": suitability_colormap(),
    "viridis": suitability_colormap(VIRIDIS_STOPS),
}


def transparent_tile() -> bytes:
    data = numpy.zeros((1, 256, 256), dtype=numpy.uint8)
    mask = numpy.zeros((256, 256), dtype=numpy.uint8)
    return render(data, mask=mask, img_format="PNG")


def require_secret(x_tile_secret: Annotated[str | None, Header()] = None) -> None:
    expected = os.environ.get("TILE_INTERNAL_SHARED_SECRET", "")
    if not expected or not x_tile_secret or not hmac.compare_digest(expected, x_tile_secret):
        raise HTTPException(status_code=404, detail="Not found")


def source_path(key: str) -> str:
    if not OBJECT_KEY.fullmatch(key) or ".." in key:
        raise HTTPException(status_code=400, detail="Invalid object key")
    bucket = os.environ["STORAGE_BUCKET"]
    return f"/vsis3/{bucket}/{key}"


def terrain_rgb(data: numpy.ndarray) -> numpy.ndarray:
    encoded = numpy.clip(numpy.rint((data + 10000.0) * 10.0), 0, 16777215).astype(
        numpy.uint32
    )
    return numpy.stack(
        [encoded >> 16, (encoded >> 8) & 255, encoded & 255], axis=0
    ).astype(numpy.uint8)


app = FastAPI(
    title="EcoSuitability Tiles",
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
)


@app.get("/health/live")
def live() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/health/ready")
def ready() -> dict[str, str]:
    required = ["STORAGE_BUCKET", "TILE_INTERNAL_SHARED_SECRET"]
    if any(not os.environ.get(name) for name in required):
        raise HTTPException(status_code=503, detail="Configuration unavailable")
    return {"status": "ok"}


@app.get("/v1/tiles/{style}/{z}/{x}/{y}.png", dependencies=[Depends(require_secret)])
def tile(
    style: Literal["suitability", "threshold", "predictor", "terrainrgb"],
    z: int,
    x: int,
    y: int,
    key: Annotated[str, Query(min_length=1, max_length=1024)],
    minimum: Annotated[float | None, Query()] = None,
    maximum: Annotated[float | None, Query()] = None,
    ramp: Annotated[Literal["terrain", "viridis"], Query()] = "terrain",
) -> Response:
    if z < 0 or z > 22 or x < 0 or y < 0 or x >= 2**z or y >= 2**z:
        raise HTTPException(status_code=400, detail="Invalid tile coordinates")
    try:
        with COGReader(source_path(key)) as cog:
            image = cog.tile(x, y, z, tilesize=256)
    except TileOutsideBounds:
        return Response(
            transparent_tile(),
            media_type="image/png",
            headers={"Cache-Control": "private, max-age=300"},
        )
    if style == "terrainrgb":
        content = render(terrain_rgb(image.data[0]), mask=image.mask, img_format="PNG")
    elif style == "threshold":
        content = render(
            image.data.astype(numpy.uint8),
            mask=image.mask,
            img_format="PNG",
            colormap=THRESHOLD_COLORMAP,
        )
    else:
        if style == "predictor" and (
            minimum is None or maximum is None or not minimum < maximum
        ):
            raise HTTPException(status_code=400, detail="Predictor range is required")
        value_range = (0.0, 1.0) if style == "suitability" else (minimum, maximum)
        rescaled = image.rescale(in_range=(value_range,))
        content = render(
            rescaled.data,
            mask=rescaled.mask,
            img_format="PNG",
            colormap=SUITABILITY_COLORMAPS[ramp] if style == "suitability" else cmap.get("viridis"),
        )
    if len(content) > MAX_TILE_BYTES:
        raise HTTPException(status_code=502, detail="Tile response exceeds limit")
    return Response(
        content,
        media_type="image/png",
        headers={"Cache-Control": "private, max-age=300"},
    )


@app.get("/v1/suitability/tile", dependencies=[Depends(require_secret)])
def suitability_tile(
    key: Annotated[str, Query(min_length=1, max_length=1024)],
    z: Annotated[int, Query(ge=0, le=22)],
    x: Annotated[int, Query(ge=0)],
    y: Annotated[int, Query(ge=0)],
) -> Response:
    if x >= 2**z or y >= 2**z:
        raise HTTPException(status_code=400, detail="Invalid tile coordinates")
    try:
        content = display_tile(source_path(key), z, x, y)
    except (RasterioError, ValueError) as error:
        raise HTTPException(status_code=502, detail="Raster window unavailable") from error
    return Response(content, media_type="application/octet-stream")


@app.get("/v1/suitability/window", dependencies=[Depends(require_secret)])
def suitability_window(
    key: Annotated[str, Query(min_length=1, max_length=1024)],
    west: Annotated[float, Query(ge=-180, le=180)],
    south: Annotated[float, Query(ge=-85.051129, le=85.051129)],
    east: Annotated[float, Query(ge=-180, le=180)],
    north: Annotated[float, Query(ge=-85.051129, le=85.051129)],
) -> Response:
    if not west < east or not south < north:
        raise HTTPException(status_code=400, detail="Invalid raster bounds")
    try:
        content = statistical_window(source_path(key), (west, south, east, north))
    except (RasterioError, ValueError) as error:
        raise HTTPException(status_code=502, detail="Raster window unavailable") from error
    return Response(content, media_type="application/octet-stream")


@app.get("/v1/point", dependencies=[Depends(require_secret)])
def point(
    key: Annotated[str, Query(min_length=1, max_length=1024)],
    longitude: Annotated[float, Query(ge=-180, le=180)],
    latitude: Annotated[float, Query(ge=-90, le=90)],
) -> dict[str, object]:
    try:
        with COGReader(source_path(key)) as cog:
            value = cog.point(longitude, latitude, coord_crs="epsg:4326")
            nodata = cog.dataset.nodata
    except PointOutsideBounds:
        return {"coordinates": [longitude, latitude], "values": [None]}
    data = numpy.asarray(value.data).reshape(-1)
    mask = numpy.asarray(value.mask).reshape(-1)
    values = [
        float(item)
        if mask.size > 0
        and bool(mask[index if mask.size > 1 else 0])
        and numpy.isfinite(item)
        and (nodata is None or not numpy.isclose(item, nodata))
        else None
        for index, item in enumerate(data)
    ]
    return {"coordinates": [longitude, latitude], "values": values}
