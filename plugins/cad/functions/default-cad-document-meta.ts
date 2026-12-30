import type { CadDocumentMeta } from '../cad-types';

export function defaultCadDocumentMeta(): CadDocumentMeta {
  return {
    partNumber: '',
    description: '',
    project: '',
    folder: '',
    projectArchived: false,
    pinned: false,
    hiddenFromRecent: false,
    readOnly: false,
    directModelling: false,
    settings: {
      displayUnit: 'mm',
      fractionalInches: false,
      precision: 2,
      orientation: 'z-up',
      standard: 'iso',
    },
    customProperties: [],
    autosave: { enabled: true, intervalMinutes: 5 },
  };
}
