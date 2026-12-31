import type { ConversionReport } from '@dockflow/lib/pcb/import-export';

export const newReport = (format: string): ConversionReport => ({
  format,
  mapped: [],
  approximated: [],
  dropped: [],
});
