import { z } from 'zod';
import { jsonObjectWithinBytes } from '../json-object-within-bytes';

export const documentInput = jsonObjectWithinBytes(4 * 1024 * 1024);

export const marksInput = z
  .object({
    trim: z.boolean().default(true),
    registration: z.boolean().default(false),
    colorBars: z.boolean().default(false),
    pageInfo: z.boolean().default(false),
  })
  .default({ trim: true, registration: false, colorBars: false, pageInfo: false });

export const PDF_PRESETS = [
  'illustrator-default',
  'press-quality',
  'high-quality-print',
  'smallest-file',
  'pdfx-1a',
  'pdfx-3',
  'pdfx-4',
] as const;

export type PdfPreset = (typeof PDF_PRESETS)[number];

export const BLEND_PDF: Record<string, string> = {
  multiply: 'Multiply',
  screen: 'Screen',
  overlay: 'Overlay',
  darken: 'Darken',
  lighten: 'Lighten',
  'color-dodge': 'ColorDodge',
  'color-burn': 'ColorBurn',
  'hard-light': 'HardLight',
  'soft-light': 'SoftLight',
  difference: 'Difference',
  exclusion: 'Exclusion',
  hue: 'Hue',
  saturation: 'Saturation',
  color: 'Color',
  luminosity: 'Luminosity',
};
