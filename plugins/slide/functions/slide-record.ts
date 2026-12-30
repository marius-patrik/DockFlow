export type RecordSessionState = 'idle' | 'recording' | 'paused';

export interface RecordSession {
  state: RecordSessionState;
  slideIndex: number;
  elapsedMs: number;
}

export interface ExportSlidePlan {
  slideIndex: number;
  durationMs: number;
  startMs: number;
  hasNarration: boolean;
  captionOffsetMs: number;
}
export { addRecordStroke } from '../../../packages/client/src/lib/add-record-stroke';
export { captionsFromTranscript } from '../../../packages/client/src/lib/captions-from-transcript';
export { captionsToWebVtt } from '../../../packages/client/src/lib/captions-to-web-vtt';
export { clearNarration } from '../../../packages/client/src/lib/clear-narration';
export { clearRecordInk } from '../../../packages/client/src/lib/clear-record-ink';
export { clearRecordTiming } from '../../../packages/client/src/lib/clear-record-timing';
export { editCaption } from '../../../packages/client/src/lib/edit-caption';
export { exportVideoPlan } from '../../../packages/client/src/lib/export-video-plan';
export { normalizeRecordSettings } from '../../../packages/client/src/lib/normalize-record-settings';
export { recordSessionStep } from '../../../packages/client/src/lib/record-session-step';
export { recordSummary } from '../../../packages/client/src/lib/record-summary';
export { setCaptions } from '../../../packages/client/src/lib/set-captions';
export { setNarration } from '../../../packages/client/src/lib/set-narration';
export { teleprompterLines } from '../../../packages/client/src/lib/teleprompter-lines';
