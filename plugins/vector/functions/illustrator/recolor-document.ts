import type { RecolorMode } from './appearance';
import { grayscaleHex } from './grayscale-hex';
import { invertHex } from './invert-hex';
import { mapDocumentColors } from './map-document-colors';
import type { VectorDocument } from './model';
import { saturateHex } from './saturate-hex';

export function recolorDocument(doc: VectorDocument, mode: RecolorMode): VectorDocument {
  const fn = {
    invert: invertHex,
    grayscale: grayscaleHex,
    saturate: (c: string) => saturateHex(c, 25),
    desaturate: (c: string) => saturateHex(c, -25),
  }[mode];
  return mapDocumentColors(doc, fn);
}
