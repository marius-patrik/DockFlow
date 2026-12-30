import type { MacroRecorder } from './macros';

export function pauseRecording(recorder: MacroRecorder): MacroRecorder {
  return recorder.state === 'recording' ? { ...recorder, state: 'paused' } : recorder;
}
