import type { OccurrenceArea } from '@ecosuitability/geo-utils';
import type { PredictorSubsetResult } from './predictor-subset';
import type { SubsetWindow, TiffSubsetResult } from './tiff-subset';

export type RasterSummary = {
  valid: number;
  qualifying: number;
  sum: number;
  estimated: boolean;
};

export type RasterPreview = {
  width: number;
  height: number;
  thumbnailWidth: number;
  thumbnailHeight: number;
  epsg: number;
  bounds: [number, number, number, number];
  range: [number, number] | null;
  pixels: Uint8ClampedArray<ArrayBuffer>;
};

export const maxPreviewBytes = 32 * 1024 * 1024;

export type RasterOperations = {
  load: { input: object; output: null };
  store: { input: { key: string; buffer: ArrayBuffer }; output: { estimated: boolean } };
  forget: { input: { key: string }; output: null };
  mask: { input: { key: string; cutoff: number; color: number }; output: ArrayBuffer };
  summary: {
    input: { key: string; cutoff: number; polygon: Float64Array<ArrayBuffer> };
    output: RasterSummary;
  };
  preview: { input: { file: File }; output: RasterPreview | null };
  hash: { input: { file: Blob }; output: string };
  'occurrence-points': {
    input: { format: string; files: File[] };
    output: Array<[number, number]> | null;
  };
  subset: {
    input: { file: Blob; automaticArea: OccurrenceArea; uploadArea: OccurrenceArea['bounds'] };
    output: PredictorSubsetResult;
  };
  'subset-window': { input: { file: Blob; window: SubsetWindow }; output: TiffSubsetResult };
};

export type RasterRequest = {
  [Operation in keyof RasterOperations]: RasterOperations[Operation]['input'] & {
    id: number;
    operation: Operation;
  };
}[keyof RasterOperations];

export type RasterReply =
  | { id: number; result: RasterOperations[keyof RasterOperations]['output'] }
  | { id: number; error: string };
