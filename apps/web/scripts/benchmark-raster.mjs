import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { writeArrayBuffer } from 'geotiff';

execFileSync(
  process.execPath,
  [fileURLToPath(new URL('./build-raster-wasm.mjs', import.meta.url))],
  {
    stdio: 'inherit',
  }
);

const output = await build({
  entryPoints: {
    benchmark: fileURLToPath(new URL('./benchmark-raster.worker.ts', import.meta.url)),
  },
  bundle: true,
  splitting: true,
  format: 'esm',
  platform: 'browser',
  outdir: 'benchmark',
  write: false,
});
const resources = new Map(
  output.outputFiles.map((file) => [
    `/${file.path.split('/').at(-1)}`,
    ['text/javascript', file.contents],
  ])
);
const fixtureWidth = 512;
const largerFixture = writeArrayBuffer(
  Float32Array.from({ length: fixtureWidth ** 2 }, (_, index) => (index % 1000) / 100),
  {
    width: fixtureWidth,
    height: fixtureWidth,
    ModelPixelScale: [0.125, 0.125, 0],
    ModelTiepoint: [0, 0, 0, -32, 32, 0],
    GeographicTypeGeoKey: 4326,
    GTRasterTypeGeoKey: 1,
  }
);
resources.set('/large.tif', ['image/tiff', new Uint8Array(largerFixture)]);
resources.set('/example.tif', [
  'image/tiff',
  await readFile(new URL('../public/example/synthetic-elevation.tif', import.meta.url)),
]);
resources.set('/raster-v1.wasm', [
  'application/wasm',
  await readFile(new URL('../public/raster-v1.wasm', import.meta.url)),
]);
resources.set('/', [
  'text/html; charset=utf-8',
  await readFile(new URL('./benchmark-raster.html', import.meta.url)),
]);

const host = process.env.RASTER_BENCHMARK_HOST ?? '127.0.0.1';
const port = Number(process.env.RASTER_BENCHMARK_PORT ?? 4175);
createServer((request, response) => {
  const resource = resources.get(request.url);
  if (!resource) {
    response.writeHead(404).end();
    return;
  }
  const [type, body] = resource;
  response
    .writeHead(200, {
      'Content-Type': type,
      'Cache-Control': 'no-store',
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
    })
    .end(body);
}).listen(port, host, () =>
  process.stdout.write(`Raster benchmark listening at http://${host}:${port}\n`)
);
