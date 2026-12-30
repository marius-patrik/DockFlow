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
