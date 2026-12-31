/** Minimal context surface resumeAudioContext needs (testable without WebAudio). */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

export interface ResumableAudioContext {
  state: AudioContextState;
  resume(): Promise<void>;
}

/**
 * Resume an AudioContext only when resuming is legal: resume() on a
 * closed context rejects with InvalidStateError ("Cannot resume a
 * closed AudioContext"), which surfaces as an unhandled rejection in
 * the console when a panel unmount closed the graph and a remount (or
 * a queued play) still holds the ref. A running context needs no
 * resume; a suspended/interrupted one resumes, and a rejection (autoplay
 * policy, context closing mid-flight) is swallowed — playback state is
 * observable through the media element, not this promise.
 * Returns true when a resume was actually requested.
 */
export function resumeAudioContext(context: ResumableAudioContext | null | undefined): boolean {
  if (!context || context.state === 'closed' || context.state === 'running') return false;
  void context.resume().catch((error) => {
    ignoreCaughtError(
      'resume audio context',
      error,
      'autoplay policy or a closing context leaves playback state observable on the element',
    );
    return undefined;
  });
  return true;
}
