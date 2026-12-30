import { MACRO_MAX_STEPS, type MacroRecorder, type MacroStep } from './macros';
import { validateMacroStep } from './validate-macro-step';

/** Steps are captured only while recording — paused steps are dropped. */
export function recordStep(recorder: MacroRecorder, step: MacroStep): MacroRecorder {
  if (recorder.state !== 'recording' || !validateMacroStep(step)) return recorder;
  if (recorder.steps.length >= MACRO_MAX_STEPS) return recorder;
  return { ...recorder, steps: [...recorder.steps, step] };
}
