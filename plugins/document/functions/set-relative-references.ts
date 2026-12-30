import type { MacroRecorder } from './macros';

export function setRelativeReferences(
  recorder: MacroRecorder,
  relativeReferences: boolean,
): MacroRecorder {
  return { ...recorder, relativeReferences };
}
