import {
  COLUMN_PRESETS,
  DEFAULT_COLUMNS,
  DEFAULT_HYPHENATION,
  DEFAULT_LINE_NUMBERS,
} from './layout';

export function layoutCatalogue() {
  return {
    columnPresets: Object.entries(COLUMN_PRESETS).map(([id, preset]) => ({
      id,
      label: preset.label,
      columns: preset.columns,
    })),
    orientations: ['portrait', 'landscape'],
    gutterPositions: ['left', 'top'],
    lineNumberModes: ['none', 'continuous', 'restart-page', 'restart-section'],
    hyphenationModes: ['none', 'automatic', 'manual'],
    verticalAlignments: ['top', 'center', 'justified', 'bottom'],
    defaults: {
      columns: DEFAULT_COLUMNS,
      lineNumbers: DEFAULT_LINE_NUMBERS,
      hyphenation: DEFAULT_HYPHENATION,
    },
  };
}
