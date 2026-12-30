import type { RecordSession } from '@dockflow/plugin-slide/functions/slide-record';

/** Pure session transitions; the panel drives MediaRecorder from these. */
export function recordSessionStep(
  session: RecordSession,
  action: 'start' | 'pause' | 'resume' | 'advance' | 'stop',
  slideCount: number,
  startIndex = 0,
): RecordSession {
  switch (action) {
    case 'start':
      return { state: 'recording', slideIndex: Math.min(startIndex, slideCount - 1), elapsedMs: 0 };
    case 'pause':
      return session.state === 'recording' ? { ...session, state: 'paused' } : session;
    case 'resume':
      return session.state === 'paused' ? { ...session, state: 'recording' } : session;
    case 'advance':
      return session.state === 'idle'
        ? session
        : {
            ...session,
            slideIndex: Math.min(session.slideIndex + 1, slideCount - 1),
            elapsedMs: 0,
          };
    case 'stop':
      return { state: 'idle', slideIndex: session.slideIndex, elapsedMs: 0 };
  }
}
