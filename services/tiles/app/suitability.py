from __future__ import annotations

import math
import struct

import numpy
import rasterio
from rasterio.errors import RasterioError
from rasterio.warp import transform, transform_bounds
from rasterio.windows import Window
from rio_tiler.errors import TileOutsideBounds
from rio_tiler.io import COGReader

TILE_SIZE = 256
MAX_CELLS = 65_536
MAX_BYTES = 2 * 1024 * 1024
GEOGRAPHIC = "EPSG:4326"
MERCATOR = "EPSG:3857"
OVERVIEW_TOLERANCE = 1.25


def encode_window(
    scores: numpy.ndarray, centers: numpy.ndarray | None = None, overview: int = 0
) -> bytes:
    height, width = scores.shape
    count = scores.size
    if count > MAX_CELLS:
        raise ValueError("Raster window exceeds its cell budget")
    flags = (1 if centers is not None else 0) | (2 if overview else 0)
    header = struct.pack("<4sIIHH", b"ESR1", width, height, flags, overview)
    body = scores.astype("<f4", copy=False).tobytes()
    if centers is not None:
        body += (b"\0" * 4 if count % 2 else b"") + centers.astype("<f8", copy=False).tobytes()
    if len(header) + len(body) > MAX_BYTES:
        raise ValueError("Raster window exceeds its byte budget")
    return header + body


def finite_scores(values: numpy.ma.MaskedArray) -> numpy.ndarray:
    scores = values.astype(numpy.float32).filled(numpy.nan)
    scores[~numpy.isfinite(scores)] = numpy.nan
    return scores


def display_overview(dataset: rasterio.io.DatasetReader, bounds: tuple) -> int:
    """Return the 1-based overview a display tile can read, or 0 for native cells."""
    west, south, east, north = transform_bounds(MERCATOR, dataset.crs, *bounds, densify_pts=21)
    cells = max((east - west) / dataset.res[0], (north - south) / dataset.res[1]) / TILE_SIZE
    if not math.isfinite(cells):
        return len(dataset.overviews(1))
    # GDAL accepts an overview that is slightly coarser than the requested resolution.
    return sum(factor <= cells * OVERVIEW_TOLERANCE for factor in dataset.overviews(1))


def display_tile(path: str, z: int, x: int, y: int) -> bytes:
    try:
        with COGReader(path) as cog:
            image = cog.tile(
                x, y, z, tilesize=TILE_SIZE, indexes=1,
                resampling_method="nearest", reproject_method="nearest",
            )
            scores = finite_scores(image.array[0])
            overview = display_overview(cog.dataset, cog.tms.xy_bounds(x, y, z))
    except TileOutsideBounds:
        scores = numpy.full((TILE_SIZE, TILE_SIZE), numpy.nan, dtype=numpy.float32)
        overview = 0
    return encode_window(scores, overview=overview)


def clipped_window(
    dataset: rasterio.io.DatasetReader, bounds: tuple[float, float, float, float]
) -> Window | None:
    west, south, east, north = transform_bounds(GEOGRAPHIC, dataset.crs, *bounds, densify_pts=64)
    if not all(math.isfinite(value) for value in (west, south, east, north)) or west > east:
        raise ValueError("Bounds cannot be projected to this raster")
    inverse = ~dataset.transform
    columns, rows = zip(
        *(inverse @ (x, y) for x in (west, east) for y in (south, north)),
        strict=True,
    )
    left = max(0, math.floor(min(columns)))
    top = max(0, math.floor(min(rows)))
    right = min(dataset.width, math.ceil(max(columns)))
    bottom = min(dataset.height, math.ceil(max(rows)))
    if left >= right or top >= bottom:
        return None
    return Window(left, top, right - left, bottom - top)


def encode_statistical_window(
    dataset: rasterio.io.DatasetReader, window: Window, overview: int
) -> bytes:
    scores = finite_scores(dataset.read(1, window=window, masked=True))
    rows, columns = numpy.indices(scores.shape, dtype=numpy.float64)
    xs, ys = dataset.window_transform(window) @ (columns.ravel() + 0.5, rows.ravel() + 0.5)
    xs, ys = transform(dataset.crs, MERCATOR, xs, ys)
    return encode_window(scores, numpy.column_stack((xs, ys)), overview)


def statistical_window(path: str, bounds: tuple[float, float, float, float]) -> bytes:
    with rasterio.open(path) as dataset:
        window = clipped_window(dataset, bounds)
        if window is None:
            return encode_window(numpy.empty((0, 0)), numpy.empty((0, 2)))
        if window.width * window.height <= MAX_CELLS:
            return encode_statistical_window(dataset, window, 0)
        overview_count = len(dataset.overviews(1))
    for index in range(overview_count):
        with rasterio.open(path, overview_level=index) as dataset:
            window = clipped_window(dataset, bounds)
            if window is not None and window.width * window.height <= MAX_CELLS:
                return encode_statistical_window(dataset, window, index + 1)
    raise RasterioError("No overview fits the raster window budget")
