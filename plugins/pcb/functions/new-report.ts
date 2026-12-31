import type { ConversionReport } from './import-export';

export const newReport = (format: string): ConversionReport => ({
  format,
  mapped: [],
  approximated: [],
  dropped: [],
});
