import type { AutosaveSettings } from './lifecycle';

export const defaultAutosave = (): AutosaveSettings => ({ enabled: true, intervalSeconds: 120 });
