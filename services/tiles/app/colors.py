"""Colour maps for rendered tiles.

The suitability stops mirror the Terrain ramp in
packages/contracts/src/suitability-ramp.ts; keep the two in step.
"""

from __future__ import annotations

import numpy

TERRAIN_STOPS = ("#efe9d6", "#d6cf8c", "#97b86a", "#4e9361", "#1d6650", "#0f3d3b")

VIRIDIS_STOPS = ("#440154", "#414487", "#2a788e", "#22a884", "#7ad151", "#fde725")

# Below-threshold cells get a translucent sand wash: distinct from nodata
# (fully transparent) while the basemap still shows through.
THRESHOLD_COLORMAP: dict[int, tuple[int, int, int, int]] = {
    0: (0xEF, 0xE9, 0xD6, 150),
    1: (0x1D, 0x66, 0x50, 255),
}


def _rgb(hex_color: str) -> tuple[int, int, int]:
    value = int(hex_color[1:], 16)
    return (value >> 16) & 255, (value >> 8) & 255, value & 255


def suitability_colormap(
    stops: tuple[str, ...] = TERRAIN_STOPS,
) -> dict[int, tuple[int, int, int, int]]:
    """A 256-entry colour map interpolated linearly between the ramp stops."""
    anchors = numpy.linspace(0, 255, len(stops))
    channels = numpy.array([_rgb(stop) for stop in stops], dtype=float)
    levels = numpy.arange(256)
    interpolated = [numpy.interp(levels, anchors, channels[:, index]) for index in range(3)]
    return {
        int(level): (
            int(round(interpolated[0][level])),
            int(round(interpolated[1][level])),
            int(round(interpolated[2][level])),
            255,
        )
        for level in levels
    }
