import type { A11ySettings } from './accessibility-model';

export function normalizeA11ySettings(input: unknown): A11ySettings {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  return {
    checkOnSave: raw.checkOnSave === true,
    checkOnExport: raw.checkOnExport === true,
    highContrast: raw.highContrast === true,
    announcements: raw.announcements !== false,
  };
}
