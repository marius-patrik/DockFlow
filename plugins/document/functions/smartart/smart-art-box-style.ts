import type { DocumentSmartArt } from './smartart-model';

/** CSS box for the node view: real cm size. */
export function smartArtBoxStyle(graphic: DocumentSmartArt): string {
  return `width:${graphic.widthCm}cm;height:${graphic.heightCm}cm;max-width:100%;`;
}
