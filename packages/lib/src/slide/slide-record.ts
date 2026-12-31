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
export { addRecordStroke } from '@dockflow/lib/add-record-stroke';
export { captionsFromTranscript } from '@dockflow/lib/captions-from-transcript';
export { captionsToWebVtt } from '@dockflow/lib/captions-to-web-vtt';
export { clearNarration } from '@dockflow/lib/clear-narration';
export { clearRecordInk } from '@dockflow/lib/clear-record-ink';
export { clearRecordTiming } from '@dockflow/lib/clear-record-timing';
export { editCaption } from '@dockflow/lib/edit-caption';
export { exportVideoPlan } from '@dockflow/lib/export-video-plan';
export { normalizeRecordSettings } from '@dockflow/lib/normalize-record-settings';
export { recordSessionStep } from '@dockflow/lib/record-session-step';
export { recordSummary } from '@dockflow/lib/record-summary';
export { setCaptions } from '@dockflow/lib/set-captions';
export { setNarration } from '@dockflow/lib/set-narration';
export { teleprompterLines } from '@dockflow/lib/teleprompter-lines';
