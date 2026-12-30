import type { MacroRecorder, MacroStore } from './macros';
import { validateMacroName } from './validate-macro-name';

export function startRecording(input: {
  name: string;
  store?: MacroStore;
  description?: string;
  button?: string | null;
  keyboard?: string | null;
  relativeReferences?: boolean;
}): MacroRecorder {
  const error = validateMacroName(input.name);
  if (error) throw new Error(error);
  return {
    state: 'recording',
    name: input.name,
    store: input.store ?? 'document',
    description: input.description ?? '',
    button: input.button ?? null,
    keyboard: input.keyboard ?? null,
    relativeReferences: input.relativeReferences ?? false,
    steps: [],
  };
}
