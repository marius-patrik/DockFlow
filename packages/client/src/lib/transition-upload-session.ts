import {
  TERMINAL,
  type UploadSession,
  type UploadSessionEvent,
  type UploadTransition,
} from './music-upload';
import { uploadProgress } from './upload-progress';

/**
 * One session step. Inputs are never mutated; invalid transitions
 * (acking a cancelled session, pausing a planned one, anything on a
 * terminal session) refuse by name instead of silently no-opping.
 */
export function transitionUploadSession(
  session: UploadSession,
  event: UploadSessionEvent,
): UploadTransition {
  const refuse = (refusal: string): UploadTransition => ({
    session,
    progress: uploadProgress(session.plan, session.ackedIndexes),
    refusal,
  });
  if (session.plan.refusal !== null) return refuse(session.plan.refusal);
  if (TERMINAL.has(session.state)) return refuse('session-terminal');
  switch (event.type) {
    case 'start':
      if (session.state !== 'planned') return refuse('not-planned');
      return {
        session: { ...session, state: 'uploading' },
        progress: uploadProgress(session.plan, session.ackedIndexes),
        refusal: null,
      };
    case 'pause':
      if (session.state !== 'uploading') return refuse('not-uploading');
      return {
        session: { ...session, state: 'paused' },
        progress: uploadProgress(session.plan, session.ackedIndexes),
        refusal: null,
      };
    case 'resume':
      if (session.state !== 'paused') return refuse('not-paused');
      return {
        session: { ...session, state: 'uploading' },
        progress: uploadProgress(session.plan, session.ackedIndexes),
        refusal: null,
      };
    case 'cancel':
      return {
        session: { ...session, state: 'cancelled' },
        progress: uploadProgress(session.plan, session.ackedIndexes),
        refusal: null,
      };
    case 'fail':
      if (session.state !== 'uploading' && session.state !== 'paused') {
        return refuse('not-active');
      }
      return {
        session: { ...session, state: 'failed', failure: event.reason || 'upload-failed' },
        progress: uploadProgress(session.plan, session.ackedIndexes),
        refusal: null,
      };
    case 'ack': {
      if (session.state !== 'uploading') return refuse('not-uploading');
      const ackedIndexes = [...new Set([...session.ackedIndexes, ...event.indexes])].sort(
        (a, b) => a - b,
      );
      const progress = uploadProgress(session.plan, ackedIndexes);
      return {
        session: {
          ...session,
          ackedIndexes,
          state: progress.complete ? 'complete' : 'uploading',
        },
        progress,
        refusal: null,
      };
    }
  }
}
