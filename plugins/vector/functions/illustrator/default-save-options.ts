import type { SaveFormat, SaveOptions } from './lifecycle';

export const defaultSaveOptions = (format: SaveFormat = 'ai'): SaveOptions => ({
  format,
  compatibility: 'Illustrator 2024',
  pdfCompatible: true,
  embedIccProfile: true,
  includeLinkedFiles: false,
  fontSubsetThreshold: 100,
});
