import { sha256File } from './file-hash';
import { occurrencePoints } from './occurrence-points';
import { predictorSubset } from './predictor-subset';
import { subsetGeoTiffWindow } from './tiff-subset';
import { loadRasterWasm } from './raster-wasm';
import { decodeRasterWindow, type RasterWindow } from './raster-window';
import { maxPreviewBytes, type RasterReply, type RasterRequest } from './raster-worker-protocol';

const windows = new Map<string, RasterWindow>();
let wasm: ReturnType<typeof loadRasterWasm> | undefined;

function moduleReady() {
  wasm ??= loadRasterWasm().catch((error: unknown) => {
    wasm = undefined;
    throw error;
  });
  return wasm;
}

async function execute(message: RasterRequest): Promise<void> {
  const { id } = message;
  const reply = (
    result: Extract<RasterReply, { result: unknown }>['result'],
    transfer: Transferable[] = []
  ) => {
    globalThis.postMessage({ id, result } satisfies RasterReply, { transfer });
  };
  try {
    switch (message.operation) {
      case 'load':
        await moduleReady();
        reply(null);
        break;
      case 'store':
        windows.set(message.key, decodeRasterWindow(message.buffer));
        reply({ estimated: windows.get(message.key)!.overview > 0 });
        break;
      case 'forget':
        windows.delete(message.key);
        reply(null);
        break;
      case 'hash':
        reply(await sha256File(message.file));
        break;
      case 'occurrence-points':
        reply(await occurrencePoints(message.format, message.files));
        break;
      case 'subset':
        reply(await predictorSubset(message.file, message.automaticArea, message.uploadArea));
        break;
      case 'subset-window':
        reply(await subsetGeoTiffWindow(message.file, message.window));
        break;
      case 'preview': {
        if (message.file.size > maxPreviewBytes) {
          reply(null);
          break;
        }
        const [raster, input] = await Promise.all([moduleReady(), message.file.arrayBuffer()]);
        const preview = raster.preview(input);
        reply(preview, preview ? [preview.pixels.buffer] : []);
        break;
      }
      default: {
        const window = windows.get(message.key);
        if (!window) {
          throw new Error('This raster window is unavailable.');
        }
        const raster = await moduleReady();
        if (message.operation === 'mask') {
          const png = raster.mask(window, message.cutoff, message.color);
          reply(png, [png]);
        } else {
          reply(raster.summary(window, message.polygon, message.cutoff));
        }
      }
    }
  } catch (error) {
    globalThis.postMessage({
      id,
      error: error instanceof Error ? error.message : 'Raster processing failed.',
    } satisfies RasterReply);
  }
}

globalThis.onmessage = (event: MessageEvent<RasterRequest>) => void execute(event.data);
