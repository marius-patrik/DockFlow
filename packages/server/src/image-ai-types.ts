/** Slice 8 AI shared types (kept separate to avoid an import cycle
 * between image-core and image-ai). */
export interface ProvenanceRecord {
  id: string;
  at: string;
  operation: string;
  modelId: string;
  modelVersion: string;
  prompt?: string | undefined;
  seed?: number | undefined;
  generated: boolean;
  hash: string;
}
export interface GenerativeParams {
  prompt: string;
  seed: number;
  variationIndex: number;
  variations: { seed: number; pngBase64: string; rating?: number }[];
  referenceLayerId?: string | undefined;
}
