type Position = readonly [number, number];

type Plane = [number, number];

export type GeographicExtent = readonly [number, number, number, number];

export type OccurrenceArea = {
  spanKm: number;
  bufferKm: number;
  // Closed ring around the buffered hull. Longitudes are continuous and can pass 180 degrees.
  outline: [number, number][];
  bounds: [number, number, number, number];
};

const earthRadiusKm = 6371.0088;

const radians = Math.PI / 180;

const arcPoints = 48;

// The scientific runtime applies the same rule and is authoritative.
export const automaticBuffer = { fraction: 0.25, minimumKm: 100, maximumKm: 500 } as const;

export const automaticAreaShare = 0.5;

export const maximumSpanKm = 12_000;

export function automaticBufferKm(spanKm: number): number {
  return Math.min(
    automaticBuffer.maximumKm,
    Math.max(automaticBuffer.minimumKm, automaticBuffer.fraction * spanKm)
  );
}

function center(points: readonly Position[]): Position {
  let x = 0;
  let y = 0;
  let z = 0;
  for (const [longitude, latitude] of points) {
    x += Math.cos(latitude * radians) * Math.cos(longitude * radians);
    y += Math.cos(latitude * radians) * Math.sin(longitude * radians);
    z += Math.sin(latitude * radians);
  }
  return [Math.atan2(y, x) / radians, Math.atan2(z, Math.hypot(x, y)) / radians];
}

// Azimuthal equidistant projection in kilometres around the origin.
function project([longitude, latitude]: Position, [originLon, originLat]: Position): Plane {
  const delta = (longitude - originLon) * radians;
  const phi = latitude * radians;
  const phi0 = originLat * radians;
  const x = Math.cos(phi) * Math.sin(delta);
  const y = Math.cos(phi0) * Math.sin(phi) - Math.sin(phi0) * Math.cos(phi) * Math.cos(delta);
  const z = Math.sin(phi0) * Math.sin(phi) + Math.cos(phi0) * Math.cos(phi) * Math.cos(delta);
  const planar = Math.hypot(x, y);
  const scale = planar === 0 ? 0 : (Math.atan2(planar, z) * earthRadiusKm) / planar;
  return [x * scale, y * scale];
}

function unproject([x, y]: Plane, [originLon, originLat]: Position): [number, number] {
  const distance = Math.hypot(x, y);
  if (distance === 0) {
    return [originLon, originLat];
  }
  const angle = distance / earthRadiusKm;
  const phi0 = originLat * radians;
  const latitude = Math.asin(
    Math.min(
      1,
      Math.max(
        -1,
        Math.cos(angle) * Math.sin(phi0) + (y * Math.sin(angle) * Math.cos(phi0)) / distance
      )
    )
  );
  const longitude = Math.atan2(
    x * Math.sin(angle),
    distance * Math.cos(phi0) * Math.cos(angle) - y * Math.sin(phi0) * Math.sin(angle)
  );
  return [originLon + longitude / radians, latitude / radians];
}

function convexHull(points: readonly Plane[]): Plane[] {
  const sorted = [...points].sort(([ax, ay], [bx, by]) => ax - bx || ay - by);
  const half = (ordered: readonly Plane[]): Plane[] => {
    const chain: Plane[] = [];
    for (const point of ordered) {
      while (chain.length > 1) {
        const [ax, ay] = chain[chain.length - 2]!;
        const [bx, by] = chain[chain.length - 1]!;
        if ((bx - ax) * (point[1] - ay) - (by - ay) * (point[0] - ax) > 0) {
          break;
        }
        chain.pop();
      }
      chain.push(point);
    }
    chain.pop();
    return chain;
  };
  return sorted.length < 3 ? sorted : [...half(sorted), ...half(sorted.reverse())];
}

// Returns null when the locations are too far apart or the area would contain a pole.
export function occurrenceArea(
  points: readonly Position[],
  bufferKm?: number
): OccurrenceArea | null {
  const valid = points.filter(
    ([longitude, latitude]) =>
      Number.isFinite(longitude) && Number.isFinite(latitude) && Math.abs(latitude) <= 90
  );
  if (valid.length === 0) {
    return null;
  }
  const origin = center(valid);
  const hull = convexHull(valid.map((point) => project(point, origin)));
  let spanKm = 0;
  for (const [ax, ay] of hull) {
    for (const [bx, by] of hull) {
      spanKm = Math.max(spanKm, Math.hypot(ax - bx, ay - by));
    }
  }
  if (spanKm > maximumSpanKm) {
    return null;
  }
  const distance = bufferKm ?? automaticBufferKm(spanKm);
  // The hull of circles around the corners is exactly the buffered hull.
  const buffered = convexHull(
    hull.flatMap(([x, y]) =>
      Array.from({ length: arcPoints }, (_, index): Plane => {
        const angle = (2 * Math.PI * index) / arcPoints;
        return [x + distance * Math.cos(angle), y + distance * Math.sin(angle)];
      })
    )
  );
  const containsPole = [90, -90].some((latitude) =>
    insidePlane(project([origin[0], latitude], origin), buffered)
  );
  if (containsPole) {
    return null;
  }
  const outline: [number, number][] = [];
  buffered.forEach((from, index) => {
    const to = buffered[(index + 1) % buffered.length]!;
    const steps = Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / 100));
    for (let step = 0; step < steps; step += 1) {
      const share = step / steps;
      outline.push(
        unproject(
          [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share],
          origin
        )
      );
    }
  });
  outline.push(outline[0]!);
  const longitudes = outline.map(([longitude]) => longitude);
  const latitudes = outline.map(([, latitude]) => latitude);
  return {
    spanKm,
    bufferKm: distance,
    outline,
    bounds: [
      Math.min(...longitudes),
      Math.min(...latitudes),
      Math.max(...longitudes),
      Math.max(...latitudes),
    ],
  };
}

function insidePlane([x, y]: Plane, ring: readonly Plane[]): boolean {
  let inside = false;
  for (let index = 0, previous = ring.length - 1; index < ring.length; previous = index++) {
    const [ax, ay] = ring[index]!;
    const [bx, by] = ring[previous]!;
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) {
      inside = !inside;
    }
  }
  return inside;
}

export type AreaCoverage = {
  // Share of the extent's surface that the area covers.
  share: number;
  // Estimated cells of a grid with the given size that lie in the area.
  cells: number;
};

const samples = 96;

// Estimates how much of a longitude and latitude extent an occurrence area covers.
export function areaCoverage(
  area: OccurrenceArea,
  extent: GeographicExtent,
  grid: { width: number; height: number }
): AreaCoverage {
  const [west, south, east, north] = extent;
  const surface = (from: number, to: number) => Math.sin(to * radians) - Math.sin(from * radians);
  const total = (east - west) * surface(south, north);
  let covered = 0;
  let cells = 0;
  for (const shift of [-360, 0, 360]) {
    const left = Math.max(west, area.bounds[0] + shift);
    const right = Math.min(east, area.bounds[2] + shift);
    const bottom = Math.max(south, area.bounds[1]);
    const top = Math.min(north, area.bounds[3]);
    if (left >= right || bottom >= top) {
      continue;
    }
    const width = (right - left) / samples;
    const height = (top - bottom) / samples;
    let inside = 0;
    for (let row = 0; row < samples; row += 1) {
      const latitude = bottom + (row + 0.5) * height;
      for (let column = 0; column < samples; column += 1) {
        const longitude = left + (column + 0.5) * width - shift;
        if (insidePlane([longitude, latitude], area.outline)) {
          inside += 1;
          covered += width * surface(latitude - height / 2, latitude + height / 2);
        }
      }
    }
    cells +=
      (inside / samples ** 2) *
      (((right - left) / (east - west)) * grid.width) *
      (((top - bottom) / (north - south)) * grid.height);
  }
  return { share: covered / total, cells: Math.round(cells) };
}
