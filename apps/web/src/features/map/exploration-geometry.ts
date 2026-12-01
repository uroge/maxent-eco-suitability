import type { Map as MapLibreMap } from 'maplibre-gl';

type Position = [number, number];
type WindowBounds = { west: number; south: number; east: number; north: number };

export type RasterRegion = { bounds: WindowBounds; polygon: Float64Array<ArrayBuffer> };
export type ViewFootprint = { regions: RasterRegion[]; estimated: boolean };

const mercatorLatitude = 85.0511287798066;
const earthRadius = 6_378_137;
const radians = Math.PI / 180;

function mercator([longitude, latitude]: Position): Position {
  return [
    earthRadius * longitude * radians,
    earthRadius * Math.asinh(Math.tan(latitude * radians)),
  ];
}

function region(positions: Position[]): RasterRegion | null {
  if (positions.length < 3) {
    return null;
  }
  const longitude = positions.map(([x]) => x);
  const latitude = positions.map(([, y]) => y);
  const bounds = {
    west: Math.min(...longitude),
    south: Math.min(...latitude),
    east: Math.max(...longitude),
    north: Math.max(...latitude),
  };
  if (bounds.west === bounds.east || bounds.south === bounds.north) {
    return null;
  }
  return { bounds, polygon: new Float64Array(positions.flatMap(mercator)) };
}

function cross([ax, ay]: Position, [bx, by]: Position, [cx, cy]: Position): number {
  return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}

function hull(points: Position[]): Position[] {
  const sorted = [...points].sort(([ax, ay], [bx, by]) => ax - bx || ay - by);
  // Build the hull in Mercator so its edges match the rendered map geometry.
  function half(order: Position[]): Position[] {
    const edge: Position[] = [];
    for (const point of order) {
      while (
        edge.length > 1 &&
        cross(
          mercator(edge[edge.length - 2]!),
          mercator(edge[edge.length - 1]!),
          mercator(point)
        ) <= 0
      ) {
        edge.pop();
      }
      edge.push(point);
    }
    edge.pop();
    return edge;
  }
  return [...half(sorted), ...half(sorted.reverse())];
}

function clipLongitude(points: Position[], limit: number, keepEast: boolean): Position[] {
  const clipped: Position[] = [];
  let start = points.at(-1);
  function inside([longitude]: Position) {
    return keepEast ? longitude >= limit : longitude <= limit;
  }
  for (const end of points) {
    if (start && inside(start) !== inside(end)) {
      const fraction = (limit - start[0]) / (end[0] - start[0]);
      const from = mercator(start)[1];
      const to = mercator(end)[1];
      clipped.push([
        limit,
        Math.atan(Math.sinh((from + (to - from) * fraction) / earthRadius)) / radians,
      ]);
    }
    if (inside(end)) {
      clipped.push(end);
    }
    start = end;
  }
  return clipped;
}

export function groundFootprint(map: MapLibreMap): ViewFootprint {
  const { clientWidth: width, clientHeight: height } = map.getContainer();
  const estimated = Boolean(map.getTerrain());
  const divisions = estimated ? 8 : 1;
  const positions: Position[] = [];
  for (let row = 0; row <= divisions; row += 1) {
    for (let column = 0; column <= divisions; column += 1) {
      // The horizon is outside the drawable ground in some camera positions.
      try {
        const x = (column * width) / divisions;
        const y = (row * height) / divisions;
        const { lng, lat } = map.unproject([x, y]);
        if (Number.isFinite(lng) && Number.isFinite(lat)) {
          if (estimated) {
            // A terrain ray miss can unproject to the reference plane instead.
            const ground = map.project([lng, lat]);
            if (
              !Number.isFinite(ground.x) ||
              !Number.isFinite(ground.y) ||
              Math.hypot(x - ground.x, y - ground.y) > 2
            ) {
              continue;
            }
          }
          positions.push([lng, Math.max(-mercatorLatitude, Math.min(mercatorLatitude, lat))]);
        }
      } catch {
        continue;
      }
    }
  }
  if (width === 0 || height === 0 || positions.length < 3) {
    return { regions: [], estimated };
  }
  const footprint = hull(positions);
  const longitudes = footprint.map(([longitude]) => longitude);
  const center = map.getCenter().lng;
  const minimum = Math.max(Math.min(...longitudes), center - 180);
  const maximum = Math.min(Math.max(...longitudes), center + 180);
  const firstWorld = Math.floor((minimum + 180) / 360);
  const lastWorld = Math.floor((maximum + 180) / 360);
  const regions: RasterRegion[] = [];
  for (let world = firstWorld; world <= lastWorld; world += 1) {
    const shift = world * 360;
    const west = Math.max(minimum, -180 + shift);
    const east = Math.min(maximum, 180 + shift);
    const clipped = clipLongitude(clipLongitude(footprint, west, true), east, false);
    const candidate = region(clipped.map(([longitude, latitude]) => [longitude - shift, latitude]));
    if (candidate) {
      regions.push(candidate);
    }
  }
  return { regions, estimated };
}

export function polygonRegion(ring: number[][]): RasterRegion {
  const vertices = ring.slice(0, -1);
  if (vertices.length < 3 || vertices.length > 128) {
    throw new Error('Draw an area with 3 to 128 vertices.');
  }
  // Move the whole ring into one world so longitude 180 is not confused with -180.
  const westernmost = Math.min(...vertices.map(([longitude]) => longitude ?? NaN));
  const shift = Math.floor((westernmost + 180) / 360) * 360;
  const positions: Position[] = vertices.map(([longitude, latitude]) => [
    (longitude ?? NaN) - shift,
    latitude ?? NaN,
  ]);
  if (
    positions.some(
      ([x, y]) => !Number.isFinite(x) || !Number.isFinite(y) || Math.abs(y) > mercatorLatitude
    )
  ) {
    throw new Error('Draw an area within the map’s geographic extent.');
  }
  if (
    positions.some(([longitude], index) => {
      const previous = positions[(index + positions.length - 1) % positions.length]!;
      return longitude > 180 || Math.abs(longitude - previous[0]) > 180;
    })
  ) {
    throw new Error('Draw the area on one side of the antimeridian.');
  }

  const result = region(positions);
  if (!result) {
    throw new Error('Draw an area with a nonzero width and height.');
  }
  return result;
}
