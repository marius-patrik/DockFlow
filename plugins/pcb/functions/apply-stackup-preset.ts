import { type BoardDesignSetup, STACKUP_PRESETS } from './board-setup';

export function applyStackupPreset(setup: BoardDesignSetup, presetId: string): BoardDesignSetup {
  const preset = STACKUP_PRESETS.find((entry) => entry.id === presetId);
  if (!preset) throw new Error(`Unknown stackup preset ${presetId}`);
  return {
    ...setup,
    copperLayers: preset.copperLayers,
    stackup: structuredClone(preset.stackup),
  };
}
