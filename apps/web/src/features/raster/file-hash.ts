import { sha256 } from '@noble/hashes/sha2.js';

// Native hashing reads the whole file into memory, so larger files are hashed in bounded chunks.
const nativeHashLimitBytes = 128 * 1024 * 1024;

type HashOptions = {
  chunkBytes?: number;
  yieldBetweenChunks?: boolean;
  signal?: AbortSignal;
};

const toHex = (bytes: Uint8Array): string =>
  Array.from(bytes)
    .map((value) => value.toString(16).padStart(2, '0'))
    .join('');

const nextTask = async (): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, 0);
  });

const throwIfAborted = (signal: AbortSignal | undefined): void => {
  if (signal?.aborted) {
    throw new DOMException('Hashing was cancelled.', 'AbortError');
  }
};

/**
 * Returns the lowercase hexadecimal SHA-256 of a file. On the main thread, pass
 * `yieldBetweenChunks` with small chunks so that no single task blocks the page.
 */
export const sha256File = async (file: Blob, options: HashOptions = {}): Promise<string> => {
  throwIfAborted(options.signal);
  if (file.size <= nativeHashLimitBytes && globalThis.crypto?.subtle) {
    // A slice reads the same bytes and works for every Blob implementation, including jsdom's.
    const bytes = await file.slice(0, file.size).arrayBuffer();
    const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    return toHex(new Uint8Array(digest));
  }

  const chunkBytes = options.chunkBytes ?? 8 * 1024 * 1024;
  const hash = sha256.create();
  for (let offset = 0; offset < file.size; offset += chunkBytes) {
    throwIfAborted(options.signal);
    hash.update(new Uint8Array(await file.slice(offset, offset + chunkBytes).arrayBuffer()));
    if (options.yieldBetweenChunks) {
      await nextTask();
    }
  }
  return toHex(hash.digest());
};
