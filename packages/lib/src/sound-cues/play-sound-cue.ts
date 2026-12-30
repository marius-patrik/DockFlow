import { cueForCategory } from './cue-for-category';
import { cueGain } from './should-play-sound-cue';
import type { SoundEvent } from './sound-preferences';

/**
 * WebAudio renderer for sound cues (UX phase 24): one lazily
 * created AudioContext shared by every cue, a sine oscillator with
 * a short decay envelope per note, no audio assets. A suspended
 * context (autoplay policy) is resumed best-effort; any failure is
 * silent — a cue must never break the action it announces.
 */
let context: AudioContext | null = null;

export function playSoundCue(event: SoundEvent, volume: number): void {
  try {
    context ??= new AudioContext();
    if (context.state === 'suspended') void context.resume();
    const gain = cueGain(volume);
    if (gain <= 0) return;
    const now = context.currentTime;
    for (const note of cueForCategory(event)) {
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = note.frequency;
      const start = now + note.start;
      const peak = gain * note.level;
      envelope.gain.setValueAtTime(0, start);
      envelope.gain.linearRampToValueAtTime(peak, start + 0.012);
      envelope.gain.exponentialRampToValueAtTime(0.0001, start + note.duration);
      oscillator.connect(envelope).connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + note.duration + 0.02);
    }
  } catch {
    // No audio device / blocked context: stay silent.
  }
}
