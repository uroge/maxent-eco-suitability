import { describe, expect, it } from 'vitest';
import { sha256File } from './file-hash';

describe('sha256File', () => {
  it('hashes files above the native limit in bounded chunks', async () => {
    const bytes = new Uint8Array(150 * 1024 * 1024 + 7);
    for (let index = 0; index < bytes.length; index += 4096) {
      bytes[index] = index % 251;
    }
    const large = new Blob([bytes]);
    const chunked = await sha256File(large, { chunkBytes: 32 * 1024 * 1024 });
    const native = Buffer.from(await crypto.subtle.digest('SHA-256', bytes)).toString('hex');

    expect(chunked).toBe(native);
  });

  it('stops when cancelled', async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(sha256File(new Blob(['abc']), { signal: controller.signal })).rejects.toThrow(
      'cancelled'
    );
  });
});
