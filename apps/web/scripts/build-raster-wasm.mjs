import { execFileSync } from 'node:child_process';
import { accessSync, copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const crate = new URL('../raster-wasm/', import.meta.url);
const output = new URL('../public/raster-v1.wasm', import.meta.url);

if (process.env.RASTER_WASM_PREBUILT === '1') {
  accessSync(output);
} else {
  execFileSync('cargo', ['build', '--locked', '--release', '--target', 'wasm32-unknown-unknown'], {
    cwd: fileURLToPath(crate),
    stdio: 'inherit',
  });
  copyFileSync(
    new URL('target/wasm32-unknown-unknown/release/ecosuitability_raster.wasm', crate),
    output
  );
}
