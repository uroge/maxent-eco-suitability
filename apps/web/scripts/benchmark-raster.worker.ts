import type { RasterWindow } from '../src/features/raster/raster-window';
import { loadRasterWasm } from '../src/features/raster/raster-wasm';

const color = 0xb425e7fd;

function contains(x: number, y: number, polygon: Float64Array): boolean {
  let inside = false;
  for (
    let current = 0, previous = polygon.length - 2;
    current < polygon.length;
    previous = current, current += 2
  ) {
    const ax = polygon[previous]!;
    const ay = polygon[previous + 1]!;
    const bx = polygon[current]!;
    const by = polygon[current + 1]!;
    const dx = bx - ax;
    const dy = by - ay;
    const epsilon = 1e-6;
    const scale = Math.max(Math.abs(dx), Math.abs(dy));
    if (
      scale > 0 &&
      Math.abs((x - ax) * dy - (y - ay) * dx) <= epsilon * scale &&
      x >= Math.min(ax, bx) - epsilon &&
      x <= Math.max(ax, bx) + epsilon &&
      y >= Math.min(ay, by) - epsilon &&
      y <= Math.max(ay, by) + epsilon
    ) {
      return true;
    }
    if (ay > y !== by > y && x < ax + (dx * (y - ay)) / dy) {
      inside = !inside;
    }
  }
  return inside;
}

function summarize(window: RasterWindow, polygon: Float64Array, cutoff: number) {
  let valid = 0;
  let qualifying = 0;
  let sum = 0;
  for (const [index, value] of window.scores.entries()) {
    if (
      Number.isFinite(value) &&
      contains(window.centers![2 * index]!, window.centers![2 * index + 1]!, polygon)
    ) {
      valid += 1;
      qualifying += Number(value >= cutoff);
      sum += value;
    }
  }
  return { valid, qualifying, sum, estimated: false };
}

function encodeMask(window: RasterWindow, cutoff: number, canvas: OffscreenCanvas): Promise<Blob> {
  const pixels = new Uint32Array(window.scores.length);
  for (const [index, value] of window.scores.entries()) {
    if (Number.isFinite(value) && value >= cutoff) {
      pixels[index] = color;
    }
  }
  const image = new ImageData(new Uint8ClampedArray(pixels.buffer), window.width, window.height);
  canvas.getContext('2d')!.putImageData(image, 0, 0);
  return canvas.convertToBlob({ type: 'image/png' });
}

function rasterWindow(width: number): RasterWindow {
  const scores = new Float32Array(width * width);
  const centers = new Float64Array(scores.length * 2);
  for (let index = 0; index < scores.length; index += 1) {
    scores[index] = index % 17 === 0 ? NaN : (index % 101) / 100;
    centers[2 * index] = (index % width) + 0.5;
    centers[2 * index + 1] = Math.floor(index / width) + 0.5;
  }
  return { scores, centers, width, height: width, overview: 0 };
}

function polygonFor(width: number) {
  return Float64Array.from({ length: 256 }, (_, index) => {
    const angle = (Math.floor(index / 2) * 2 * Math.PI) / 128;
    return width * (0.5 + 0.45 * (index % 2 === 0 ? Math.cos(angle) : Math.sin(angle)));
  });
}

function equal(actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error('Benchmark implementations returned different results.');
  }
}

async function timed<Result>(run: () => Result | Promise<Result>) {
  const start = performance.now();
  const result = await run();
  return { result, milliseconds: performance.now() - start };
}

async function samples(run: (cutoff: number) => unknown, iterations = 20) {
  const times: number[] = [];
  for (let index = 0; index < iterations; index += 1) {
    const { milliseconds } = await timed(() => run(index / iterations));
    times.push(milliseconds);
  }
  times.sort((a, b) => a - b);
  return {
    medianMs: times[Math.floor((times.length - 1) / 2)],
    p95Ms: times[Math.ceil(times.length * 0.95) - 1],
  };
}

async function typescriptPreview(decoder: typeof import('geotiff'), input: ArrayBuffer) {
  const image = await (await decoder.fromArrayBuffer(input)).getImage();
  const width = image.getWidth();
  const height = image.getHeight();
  const factor = 256 / Math.max(width, height, 256);
  const thumbnailWidth = Math.max(1, Math.floor(width * factor));
  const thumbnailHeight = Math.max(1, Math.floor(height * factor));
  const source = await image.readRasters({ samples: [0], interleave: true });
  const nodata = image.getGDALNoData();
  let min = Infinity;
  let max = -Infinity;
  const values = new Float64Array(thumbnailWidth * thumbnailHeight);
  for (let row = 0; row < thumbnailHeight; row += 1) {
    const y = Math.floor(((row + 0.5) * height) / thumbnailHeight);
    for (let column = 0; column < thumbnailWidth; column += 1) {
      const x = Math.floor(((column + 0.5) * width) / thumbnailWidth);
      const value = source[y * width + x]!;
      const valid = Number.isFinite(value) && value !== nodata;
      values[row * thumbnailWidth + column] = valid ? value : NaN;
      if (valid) {
        min = Math.min(min, value);
        max = Math.max(max, value);
      }
    }
  }
  const pixels = new Uint8ClampedArray(values.length * 4);
  for (const [index, value] of values.entries()) {
    if (Number.isFinite(value)) {
      const gray = min === max ? 128 : Math.round(255 * ((value - min) / (max - min)));
      pixels.set([gray, gray, gray, 255], index * 4);
    }
  }
  return {
    width,
    height,
    thumbnailWidth,
    thumbnailHeight,
    epsg: image.getGeoKeys()?.ProjectedCSTypeGeoKey ?? image.getGeoKeys()?.GeographicTypeGeoKey,
    bounds: image.getBoundingBox(),
    range: min === Infinity ? null : [min, max],
    pixels,
  };
}

async function browserBenchmark(fixture: string) {
  const [wasmStartup, tsStartup, fixtureRead] = await Promise.all([
    timed(loadRasterWasm),
    timed(() => import('geotiff')),
    timed(async () => {
      const response = await fetch(fixture);
      if (!response.ok) {
        throw new Error('Benchmark fixture unavailable.');
      }
      return response.arrayBuffer();
    }),
  ]);
  const raster = wasmStartup.result;
  const width = fixture.includes('large') ? 256 : 32;
  const window = rasterWindow(width);
  const polygon = polygonFor(width);
  const canvas = new OffscreenCanvas(width, width);
  const input = fixtureRead.result;
  const wasmPreview = () => {
    const preview = raster.preview(input);
    if (!preview) {
      throw new Error('WASM cannot decode the benchmark fixture.');
    }
    return preview;
  };
  const tsPreview = () => typescriptPreview(tsStartup.result, input);

  const wasmFirst = await timed(wasmPreview);
  const tsFirst = await timed(tsPreview);
  equal(wasmFirst.result, tsFirst.result);
  equal(raster.summary(window, polygon, 0.5), summarize(window, polygon, 0.5));
  const wasmDownload = performance.getEntriesByName(
    new URL('/raster-v1.wasm', location.href).href
  )[0];
  return {
    fixture,
    userAgent: navigator.userAgent,
    cells: window.scores.length,
    firstUse: {
      fixtureNetworkMs: fixtureRead.milliseconds,
      wasmNetworkMs: wasmDownload?.duration ?? null,
      wasmFetchAndInstantiateMs: wasmStartup.milliseconds,
      geotiffJsImportMs: tsStartup.milliseconds,
      wasmFirstDecodeMs: wasmFirst.milliseconds,
      typescriptFirstDecodeMs: tsFirst.milliseconds,
    },
    interaction: {
      wasmThresholdPng: await samples((cutoff) => raster.mask(window, cutoff, color)),
      typescriptThresholdPng: await samples((cutoff) => encodeMask(window, cutoff, canvas)),
      wasmPolygon: await samples((cutoff) => raster.summary(window, polygon, cutoff)),
      typescriptPolygon: await samples((cutoff) => summarize(window, polygon, cutoff)),
      wasmPreview: await samples(wasmPreview),
      typescriptPreview: await samples(tsPreview),
    },
    memory: {
      wasmLinearHighWaterBytes: raster.memoryBytes(),
      inputBytes: input.byteLength + window.centers!.byteLength + window.scores.byteLength,
    },
  };
}

type Engine = 'wasm' | 'typescript';

async function profileEngine(fixture: string, engine: Engine) {
  const response = await fetch(fixture);
  if (!response.ok) {
    throw new Error('Benchmark fixture unavailable.');
  }
  const input = await response.arrayBuffer();
  const width = fixture.includes('large') ? 256 : 32;
  const window = rasterWindow(width);
  const polygon = polygonFor(width);
  const peaks: number[] = [];
  async function recordMemory() {
    // Keep the worker alive while the page measures its attributed memory.
    const channel = new MessageChannel();
    const measure = new Promise<number | null>((resolve) => {
      channel.port1.onmessage = ({ data }: MessageEvent<number | null>) => resolve(data);
    });
    let timer: ReturnType<typeof globalThis.setTimeout> | undefined;
    const timeout = new Promise<null>((resolve) => {
      timer = globalThis.setTimeout(() => resolve(null), 1500);
    });
    globalThis.postMessage({ sampleMemory: true }, { transfer: [channel.port2] });
    const value = await Promise.race([measure, timeout]);
    globalThis.clearTimeout(timer);
    channel.port1.close();
    if (value !== null) {
      peaks.push(value);
    }
  }
  let wasmLinearHighWaterBytes: number | null = null;
  if (engine === 'wasm') {
    const wasm = await loadRasterWasm();
    wasm.mask(window, 0.5, color);
    wasm.summary(window, polygon, 0.5);
    await recordMemory();
    wasm.preview(input);
    wasmLinearHighWaterBytes = wasm.memoryBytes();
  } else {
    const decoder = await import('geotiff');
    await encodeMask(window, 0.5, new OffscreenCanvas(width, width));
    summarize(window, polygon, 0.5);
    await recordMemory();
    await typescriptPreview(decoder, input);
  }
  await recordMemory();
  return {
    engine,
    sampledPeakWorkerBytes: peaks.length ? Math.max(...peaks) : null,
    wasmLinearHighWaterBytes,
  };
}

globalThis.onmessage = ({ data }: MessageEvent<{ fixture: string; profile?: Engine }>) => {
  const job = data.profile
    ? profileEngine(data.fixture, data.profile)
    : browserBenchmark(data.fixture);
  void job.then(
    (result) => globalThis.postMessage(result),
    (error: unknown) =>
      globalThis.postMessage({ error: error instanceof Error ? error.message : String(error) })
  );
};
