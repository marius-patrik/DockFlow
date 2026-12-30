import type { MacroRecorder } from './macros';

export function resumeRecording(recorder: MacroRecorder): MacroRecorder {
  return recorder.state === 'paused' ? { ...recorder, state: 'recording' } : recorder;
}
