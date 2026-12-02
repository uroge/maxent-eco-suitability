import type { UploadFileDerivation } from '@ecosuitability/contracts';

const derivations = new WeakMap<File, UploadFileDerivation>();

/** Remembers how a file was derived from an original, for the upload request that sends it. */
export const setFileDerivation = (file: File, derivation: UploadFileDerivation): void => {
  derivations.set(file, derivation);
};

export const fileDerivation = (file: File): UploadFileDerivation | undefined =>
  derivations.get(file);
