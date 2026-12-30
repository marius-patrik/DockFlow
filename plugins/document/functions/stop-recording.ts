import { createMacro } from './create-macro';
import type { DocumentMacro, MacroRecorder } from './macros';

export function stopRecording(recorder: MacroRecorder): DocumentMacro {
  return createMacro({
    name: recorder.name,
    store: recorder.store,
    description: recorder.description,
    steps: recorder.steps,
    button: recorder.button,
    keyboard: recorder.keyboard,
    relativeReferences: recorder.relativeReferences,
  });
}
