import {
  DEFAULT_PASTE_DEFAULTS,
  PASTE_OPTIONS,
  type PasteDefaults,
  type PasteOption,
} from './clipboard-paste';

export function normalizePasteDefaults(raw: unknown): PasteDefaults {
  const source = (raw ?? {}) as Record<string, unknown>;
  const pick = (value: unknown, fallback: PasteOption): PasteOption =>
    PASTE_OPTIONS.includes(value as PasteOption) ? (value as PasteOption) : fallback;
  return {
    withinDocument: pick(source.withinDocument, DEFAULT_PASTE_DEFAULTS.withinDocument),
    betweenDocuments: pick(source.betweenDocuments, DEFAULT_PASTE_DEFAULTS.betweenDocuments),
    fromOtherPrograms: pick(source.fromOtherPrograms, DEFAULT_PASTE_DEFAULTS.fromOtherPrograms),
  };
}
