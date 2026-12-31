import { FAB_PRESETS, type FabPreset, type FabPresetId } from './manufacturing-outputs';

export const fabPresetById = (id: FabPresetId) =>
  FAB_PRESETS.find((preset) => preset.id === id) ?? (FAB_PRESETS[0] as FabPreset);
