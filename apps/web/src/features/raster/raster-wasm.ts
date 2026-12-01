import type { RasterPreview, RasterSummary } from './raster-worker-protocol';
import type { RasterWindow } from './raster-window';

type RasterExports = {
  memory: WebAssembly.Memory;
  raster_allocate(bytes: number): number;
  raster_release(pointer: number, bytes: number): void;
  raster_mask(
    scores: number,
    width: number,
    height: number,
    cutoff: number,
    color: number,
    output: number,
    capacity: number
  ): number;
  raster_summarize(
    scores: number,
    centers: number,
    count: number,
    polygon: number,
    vertices: number,
    cutoff: number,
    output: number
  ): void;
  raster_preview(input: number, length: number, output: number, capacity: number): number;
};

export async function loadRasterWasm() {
  const response = await fetch('/raster-v1.wasm');
  if (!response.ok) {
    throw new Error('The raster module could not be loaded.');
  }
  const { instance } = await WebAssembly.instantiateStreaming(response);
  const wasm = instance.exports as unknown as RasterExports;

  function withBuffers<Result>(
    inputs: ArrayBufferView<ArrayBuffer>[],
    outputBytes: number,
    run: (inputs: number[], output: number) => Result
  ): Result {
    const allocations: { pointer: number; bytes: number }[] = [];
    function allocate(bytes: number): number {
      const pointer = wasm.raster_allocate(bytes);
      if (!pointer) {
        throw new Error('The raster module ran out of memory.');
      }
      allocations.push({ pointer, bytes });
      return pointer;
    }
    try {
      const output = allocate(outputBytes);
      const pointers = inputs.map((input) => {
        const pointer = allocate(input.byteLength);
        new Uint8Array(wasm.memory.buffer, pointer, input.byteLength).set(
          new Uint8Array(input.buffer, input.byteOffset, input.byteLength)
        );
        return pointer;
      });
      return run(pointers, output);
    } finally {
      for (const { pointer, bytes } of allocations) {
        wasm.raster_release(pointer, bytes);
      }
    }
  }

  return {
    memoryBytes: () => wasm.memory.buffer.byteLength,
    mask(window: RasterWindow, cutoff: number, color: number): ArrayBuffer {
      const capacity = window.scores.length * 4 + 8192;
      return withBuffers([window.scores], capacity, ([scores], output) => {
        const length = wasm.raster_mask(
          scores!,
          window.width,
          window.height,
          cutoff,
          color,
          output,
          capacity
        );
        if (!length) {
          throw new Error('The suitability overlay could not be encoded.');
        }
        return wasm.memory.buffer.slice(output, output + length);
      });
    },
    summary(
      window: RasterWindow,
      polygon: Float64Array<ArrayBuffer>,
      cutoff: number
    ): RasterSummary {
      if (!window.centers || polygon.length < 6 || polygon.length % 2 || polygon.length > 256) {
        throw new Error('Invalid raster summary geometry.');
      }
      return withBuffers([window.scores, window.centers, polygon], 24, (inputs, output) => {
        wasm.raster_summarize(
          inputs[0]!,
          inputs[1]!,
          window.scores.length,
          inputs[2]!,
          polygon.length / 2,
          cutoff,
          output
        );
        const result = new DataView(wasm.memory.buffer, output, 24);
        return {
          valid: result.getFloat64(0, true),
          qualifying: result.getFloat64(8, true),
          sum: result.getFloat64(16, true),
          estimated: window.overview !== 0,
        };
      });
    },
    preview(input: ArrayBuffer): RasterPreview | null {
      const headerBytes = 72;
      const capacity = headerBytes + 256 * 256 * 4;
      return withBuffers([new Uint8Array(input)], capacity, ([pointer], output) => {
        const length = wasm.raster_preview(pointer!, input.byteLength, output, capacity);
        if (!length) {
          return null;
        }
        const header = new DataView(wasm.memory.buffer, output, headerBytes);
        const minimum = header.getFloat64(56, true);
        return {
          width: header.getUint32(0, true),
          height: header.getUint32(4, true),
          thumbnailWidth: header.getUint32(8, true),
          thumbnailHeight: header.getUint32(12, true),
          epsg: header.getUint32(16, true),
          bounds: [24, 32, 40, 48].map((offset) =>
            header.getFloat64(offset, true)
          ) as RasterPreview['bounds'],
          range: Number.isFinite(minimum) ? [minimum, header.getFloat64(64, true)] : null,
          pixels: new Uint8ClampedArray(
            wasm.memory.buffer.slice(output + headerBytes, output + length)
          ),
        };
      });
    },
  };
}
