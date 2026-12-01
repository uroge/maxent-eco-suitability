import { suitabilityWindowFormat as format } from '@ecosuitability/contracts';

export type RasterWindow = {
  width: number;
  height: number;
  overview: number;
  scores: Float32Array<ArrayBuffer>;
  centers?: Float64Array<ArrayBuffer>;
};

export function decodeRasterWindow(buffer: ArrayBuffer): RasterWindow {
  if (buffer.byteLength < format.headerBytes || buffer.byteLength > format.maxBytes) {
    throw new Error('Invalid suitability window size.');
  }
  const header = new DataView(buffer);
  const width = header.getUint32(4, true);
  const height = header.getUint32(8, true);
  const flags = header.getUint16(12, true);
  const overview = header.getUint16(14, true);
  const count = width * height;
  const hasCenters = (flags & format.centersFlag) !== 0;
  const scoresEnd = format.headerBytes + count * Float32Array.BYTES_PER_ELEMENT;
  const centersStart = scoresEnd + (count % 2) * Float32Array.BYTES_PER_ELEMENT;
  const end = hasCenters ? centersStart + count * 2 * Float64Array.BYTES_PER_ELEMENT : scoresEnd;
  if (
    header.getUint32(0, true) !== format.magic ||
    flags > (format.centersFlag | format.estimatedFlag) ||
    count > format.maxCells ||
    (width === 0) !== (height === 0) ||
    Boolean(flags & format.estimatedFlag) !== overview > 0 ||
    (!hasCenters && (width !== format.tileSize || height !== format.tileSize || overview !== 0)) ||
    end !== buffer.byteLength
  ) {
    throw new Error('Invalid suitability window format.');
  }
  return {
    width,
    height,
    overview,
    scores: new Float32Array(buffer, format.headerBytes, count),
    centers: hasCenters ? new Float64Array(buffer, centersStart, count * 2) : undefined,
  };
}
