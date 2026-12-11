import importlib
import struct
from pathlib import Path

import numpy
import pytest
import rasterio
from fastapi import HTTPException
from fastapi.testclient import TestClient
from rasterio.io import MemoryFile
from rasterio.shutil import copy as copy_raster
from rasterio.transform import from_bounds

ANALYSIS_ID = "an_0123456789abcdef0123456789abcdef"
SECRET = "a" * 32


def client(monkeypatch) -> TestClient:
    monkeypatch.setenv("STORAGE_BUCKET", "ecosuitability")
    monkeypatch.setenv("TILE_INTERNAL_SHARED_SECRET", SECRET)
    module = importlib.import_module("app.main")
    return TestClient(module.app)


@pytest.fixture
def raster_fixtures(tmp_path: Path, monkeypatch) -> dict[str, str]:
    module = importlib.import_module("app.main")
    width = 256
    height = 128
    transform = from_bounds(-180, -85.05112878, 180, 85.05112878, width, height)
    arrays = {
        "suitability": numpy.tile(numpy.linspace(0, 1, width, dtype="float32"), (height, 1)),
        "threshold": numpy.tile(
            numpy.concatenate([numpy.zeros(width // 2), numpy.ones(width // 2)]).astype("uint8"),
            (height, 1),
        ),
        "predictor": numpy.full((height, width), 123.25, dtype="float32"),
        "terrain": numpy.full((height, width), 250.0, dtype="float32"),
    }
    arrays["suitability"][:16, :16] = -9999
    paths: dict[str, str] = {}
    keys: dict[str, str] = {}
    for name, data in arrays.items():
        source = tmp_path / f"{name}-source.tif"
        target = tmp_path / f"{name}.tif"
        nodata = 255 if name == "threshold" else -9999
        with rasterio.open(
            source,
            "w",
            driver="GTiff",
            width=width,
            height=height,
            count=1,
            dtype=data.dtype,
            crs="EPSG:4326",
            transform=transform,
            nodata=nodata,
            tiled=True,
            compress="DEFLATE",
        ) as dataset:
            dataset.write(data, 1)
        copy_raster(
            source,
            target,
            driver="COG",
            compress="DEFLATE",
            overview_count=1,
            overview_resampling="nearest" if name == "threshold" else "average",
        )
        with rasterio.open(target) as cog:
            assert cog.tags(ns="IMAGE_STRUCTURE")["LAYOUT"] == "COG"
            assert cog.compression.name == "deflate"
            assert cog.nodata == nodata
            assert cog.overviews(1)
        key = f"analyses/{ANALYSIS_ID}/map-assets/{name}.tif"
        keys[name] = key
        paths[key] = str(target)
    monkeypatch.setattr(module, "source_path", lambda key: paths[key])
    return keys


def get_tile(test_client: TestClient, style: str, key: str):
    params = {"key": key}
    if style == "predictor":
        params.update({"minimum": 100, "maximum": 150})
    return test_client.get(
        f"/v1/tiles/{style}/0/0/0.png",
        params=params,
        headers={"x-tile-secret": SECRET},
    )


def test_health_is_public(monkeypatch) -> None:
    response = client(monkeypatch).get("/health/live")
    assert response.status_code == 200


def test_tile_boundary_hides_auth_failures(monkeypatch) -> None:
    response = client(monkeypatch).get("/v1/tiles/suitability/0/0/0.png", params={"key": "x"})
    assert response.status_code == 404


def test_raw_window_preserves_scores_and_centers(monkeypatch, raster_fixtures) -> None:
    test_client = client(monkeypatch)
    params = {
        "key": raster_fixtures["suitability"],
        "west": -180,
        "south": -85,
        "east": 180,
        "north": 85,
    }
    assert test_client.get("/v1/suitability/window", params=params).status_code == 404
    response = test_client.get(
        "/v1/suitability/window", params=params, headers={"x-tile-secret": SECRET}
    )
    assert response.status_code == 200
    assert response.headers["content-type"] == "application/octet-stream"
    magic, width, height, flags, overview = struct.unpack_from("<4sIIHH", response.content)
    assert (magic, width, height, flags, overview) == (b"ESR1", 256, 128, 1, 0)
    count = width * height
    scores = numpy.frombuffer(response.content, "<f4", count=count, offset=16)
    centers = numpy.frombuffer(response.content, "<f8", count=2 * count, offset=16 + 4 * count)
    assert numpy.isnan(scores[0])
    assert scores[255] == 1
    assert scores[128] == pytest.approx(128 / 255)
    assert scores[256] != scores[256]  # NoData persists into the next row.
    assert centers[0] < centers[2] < 0
    assert centers[1] > centers[513] > 0


def test_raw_display_tile_preserves_mask(monkeypatch, raster_fixtures) -> None:
    response = client(monkeypatch).get(
        "/v1/suitability/tile",
        params={"key": raster_fixtures["suitability"], "z": 0, "x": 0, "y": 0},
        headers={"x-tile-secret": SECRET},
    )
    assert response.status_code == 200
    assert struct.unpack_from("<4sIIHH", response.content) == (b"ESR1", 256, 256, 0, 0)
    scores = numpy.frombuffer(response.content, "<f4", offset=16)
    assert numpy.isnan(scores).any()
    assert numpy.nanmax(scores) == 1


@pytest.mark.parametrize(
    ("crs", "extent"),
    [
        ("EPSG:4326", (8, 45, 10, 47)),
        ("EPSG:32632", (400_000, 4_980_000, 600_000, 5_180_000)),
        ("EPSG:3035", (4_100_000, 2_500_000, 4_300_000, 2_700_000)),
    ],
)
def test_display_tile_marks_reduced_resolution_scores(monkeypatch, tmp_path, crs, extent) -> None:
    import morecantile

    width = 1024
    source = tmp_path / "source.tif"
    target = tmp_path / "mixed.tif"
    with rasterio.open(
        source, "w", driver="GTiff", width=width, height=width, count=1,
        dtype="float32", crs=crs, transform=from_bounds(*extent, width, width), nodata=-9999,
    ) as dataset:
        # Native cells are only 0 or 1, so any other score is an average.
        checkerboard = numpy.indices((width, width)).sum(axis=0) % 2
        dataset.write(checkerboard.astype("float32"), 1)
    copy_raster(source, target, driver="COG", overview_count=2, resampling="AVERAGE")
    monkeypatch.setattr(importlib.import_module("app.main"), "source_path", lambda _: str(target))
    test_client = client(monkeypatch)
    marked = {}
    for zoom in range(13):
        tile = morecantile.tms.get("WebMercatorQuad").tile(9.0, 46.0, zoom)
        response = test_client.get(
            "/v1/suitability/tile",
            params={"key": "fixture", "z": tile.z, "x": tile.x, "y": tile.y},
            headers={"x-tile-secret": SECRET},
        )
        assert response.status_code == 200
        _, _, _, flags, overview = struct.unpack_from("<4sIIHH", response.content)
        scores = numpy.frombuffer(response.content, "<f4", offset=16)
        finite = scores[numpy.isfinite(scores)]
        averaged = bool(((finite != 0) & (finite != 1)).any())
        marked[zoom] = flags == 2
        assert (flags == 2) == (overview > 0)
        assert marked[zoom] == averaged
    assert marked[0] and marked[5] and not marked[12]


def test_unprojectable_display_tile_is_treated_as_reduced(tmp_path) -> None:
    from app.suitability import display_overview

    width = 1024
    target = tmp_path / "geostationary.tif"
    with rasterio.open(
        target, "w", driver="GTiff", width=width, height=width, count=1, dtype="float32",
        crs="+proj=geos +h=35785831 +lon_0=0 +datum=WGS84",
        transform=from_bounds(-1_000_000, 3_000_000, 1_000_000, 5_000_000, width, width),
    ) as dataset:
        dataset.build_overviews([2, 4])
    world = 20_037_508.342789244
    with rasterio.open(target) as dataset:
        assert display_overview(dataset, (-world, -world, world, world)) == 2


def test_projected_window_selects_overview_within_budget(monkeypatch, tmp_path) -> None:
    from rasterio.warp import transform_bounds

    width = 512
    source = tmp_path / "source.tif"
    target = tmp_path / "projected.tif"
    extent = transform_bounds("EPSG:4326", "EPSG:32632", 8, 45, 10, 47)
    with rasterio.open(
        source, "w", driver="GTiff", width=width, height=width, count=1,
        dtype="float32", crs="EPSG:32632",
        transform=from_bounds(*extent, width, width), nodata=-9999,
    ) as dataset:
        dataset.write(numpy.full((width, width), 0.5, dtype="float32"), 1)
    copy_raster(source, target, driver="COG", overview_count=1)
    monkeypatch.setattr(importlib.import_module("app.main"), "source_path", lambda _: str(target))
    response = client(monkeypatch).get(
        "/v1/suitability/window",
        params={"key": "fixture", "west": 7, "south": 44, "east": 11, "north": 48},
        headers={"x-tile-secret": SECRET},
    )
    assert response.status_code == 200
    _, columns, rows, flags, overview = struct.unpack_from("<4sIIHH", response.content)
    assert (columns, rows, flags, overview) == (256, 256, 3, 1)
    assert len(response.content) == 16 + 20 * columns * rows


def test_object_keys_are_scoped() -> None:
    module = importlib.import_module("app.main")
    with pytest.raises(HTTPException) as captured:
        module.source_path("../../etc/passwd")
    assert captured.value.status_code == 400


@pytest.mark.parametrize(
    ("style", "fixture"),
    [("suitability", "suitability"), ("threshold", "threshold"), ("predictor", "predictor")],
)
def test_cog_tile_styles(monkeypatch, raster_fixtures, style: str, fixture: str) -> None:
    response = get_tile(client(monkeypatch), style, raster_fixtures[fixture])
    assert response.status_code == 200
    assert response.headers["content-type"] == "image/png"
    assert response.headers["cache-control"].startswith("private")
    with MemoryFile(response.content) as memory:
        with memory.open() as image:
            assert image.width == 256
            assert image.height == 256


def test_nodata_is_transparent(monkeypatch, raster_fixtures) -> None:
    response = get_tile(client(monkeypatch), "suitability", raster_fixtures["suitability"])
    with MemoryFile(response.content) as memory:
        with memory.open() as image:
            assert image.dataset_mask().min() == 0


def test_tile_outside_raster_bounds_is_transparent(monkeypatch, tmp_path: Path) -> None:
    module = importlib.import_module("app.main")
    source = tmp_path / "local.tif"
    with rasterio.open(
        source,
        "w",
        driver="GTiff",
        width=32,
        height=32,
        count=1,
        dtype="float32",
        crs="EPSG:4326",
        transform=from_bounds(10, 10, 11, 11, 32, 32),
        nodata=-9999,
    ) as dataset:
        dataset.write(numpy.ones((32, 32), dtype="float32"), 1)
    key = f"analyses/{ANALYSIS_ID}/results/local.tif"
    monkeypatch.setattr(module, "source_path", lambda candidate: str(source) if candidate == key else "")

    response = client(monkeypatch).get(
        "/v1/tiles/suitability/2/0/0.png",
        params={"key": key},
        headers={"x-tile-secret": SECRET},
    )

    assert response.status_code == 200
    with MemoryFile(response.content) as memory:
        with memory.open() as image:
            assert image.dataset_mask().max() == 0


def test_point_sampling_reads_predictor_value(monkeypatch, raster_fixtures) -> None:
    response = client(monkeypatch).get(
        "/v1/point",
        params={"key": raster_fixtures["predictor"], "longitude": 0, "latitude": 0},
        headers={"x-tile-secret": SECRET},
    )
    assert response.status_code == 200
    assert response.json()["values"][0] == pytest.approx(123.25)


def test_point_sampling_returns_null_for_nodata(monkeypatch, raster_fixtures) -> None:
    response = client(monkeypatch).get(
        "/v1/point",
        params={
            "key": raster_fixtures["suitability"],
            "longitude": -175,
            "latitude": 80,
        },
        headers={"x-tile-secret": SECRET},
    )
    assert response.status_code == 200
    assert response.json()["values"][0] is None


def test_predictor_requires_server_controlled_range(monkeypatch, raster_fixtures) -> None:
    response = client(monkeypatch).get(
        "/v1/tiles/predictor/0/0/0.png",
        params={"key": raster_fixtures["predictor"]},
        headers={"x-tile-secret": SECRET},
    )
    assert response.status_code == 400


def test_terrain_rgb_encodes_elevation(monkeypatch, raster_fixtures) -> None:
    response = get_tile(client(monkeypatch), "terrainrgb", raster_fixtures["terrain"])
    assert response.status_code == 200
    with MemoryFile(response.content) as memory:
        with memory.open() as image:
            red, green, blue = image.read((1, 2, 3))[:, 128, 128]
    elevation = ((int(red) * 256 * 256 + int(green) * 256 + int(blue)) / 10) - 10000
    assert elevation == pytest.approx(250.0, abs=0.1)


def test_suitability_colormap_spans_the_terrain_ramp() -> None:
    colors = importlib.import_module("app.colors")
    colormap = colors.suitability_colormap()
    assert len(colormap) == 256
    assert colormap[0] == (0xEF, 0xE9, 0xD6, 255)
    assert colormap[255] == (0x0F, 0x3D, 0x3B, 255)


def test_threshold_colormap_washes_unsuitable_cells_without_hiding_the_basemap() -> None:
    colors = importlib.import_module("app.colors")
    assert colors.THRESHOLD_COLORMAP[0][:3] == (0xEF, 0xE9, 0xD6)
    assert 0 < colors.THRESHOLD_COLORMAP[0][3] < 255
    assert colors.THRESHOLD_COLORMAP[1] == (0x1D, 0x66, 0x50, 255)


def test_suitability_tiles_accept_only_known_ramps(monkeypatch, raster_fixtures) -> None:
    test_client = client(monkeypatch)
    for ramp, status in (("terrain", 200), ("viridis", 200), ("rainbow", 422)):
        response = test_client.get(
            "/v1/tiles/suitability/0/0/0.png",
            params={"key": raster_fixtures["suitability"], "ramp": ramp},
            headers={"x-tile-secret": SECRET},
        )
        assert response.status_code == status


def test_viridis_colormap_spans_the_viridis_stops() -> None:
    colors = importlib.import_module("app.colors")
    colormap = colors.suitability_colormap(colors.VIRIDIS_STOPS)
    assert colormap[0] == (0x44, 0x01, 0x54, 255)
    assert colormap[255] == (0xFD, 0xE7, 0x25, 255)
