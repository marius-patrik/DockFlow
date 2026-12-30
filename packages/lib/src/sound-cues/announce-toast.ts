import { playSoundCue } from './play-sound-cue';
import { shouldPlaySoundCue } from './should-play-sound-cue';
import { soundGateState } from './sound-gate-state';

export function announceToast(type: string | undefined, date: Date = new Date()): void {
  const event = shouldPlaySoundCue(type, soundGateState.current, date, soundGateState.lastPlayedAt);
  if (!event) return;
  soundGateState.lastPlayedAt = date.getTime();
  playSoundCue(event, soundGateState.current.volume);
}
