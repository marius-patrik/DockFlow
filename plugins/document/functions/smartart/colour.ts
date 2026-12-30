import type { SmartArtColour } from './smartart-model';

export const colour = (fill: string, outline: string, text = '#ffffff'): SmartArtColour => ({
  fill,
  outline,
  text,
});
