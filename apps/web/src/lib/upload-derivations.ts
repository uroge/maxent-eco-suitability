import type { UploadFileDerivation } from '@ecosuitability/contracts';

const derivations = new WeakMap<File, () => Promise<UploadFileDerivation>>();

/**
 * Remembers how a file was derived from an original, for the upload request that sends it. The
 * description is built when the upload needs it, so expensive parts such as hashing the original
 * run then and at most once.
 */
export const setFileDerivation = (
  file: File,
  describe: () => Promise<UploadFileDerivation>
): void => {
  let described: Promise<UploadFileDerivation> | undefined;
  derivations.set(file, () => {
    described ??= describe();
    return described;
  });
};

export const fileDerivation = async (file: File): Promise<UploadFileDerivation | undefined> =>
  derivations.get(file)?.();
