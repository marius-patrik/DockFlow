import { type DocumentIntent, INTENT_PRESETS, type IntentPreset } from './lifecycle';

export function intentPresets(intent: DocumentIntent): IntentPreset[] {
  return INTENT_PRESETS.filter((preset) => preset.intent === intent);
}
