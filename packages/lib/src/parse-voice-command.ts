import { foldDiacritics } from '@dockflow/lib/fold-diacritics';
import { type MusicVoiceCommand, VOICE_EXACT } from '@dockflow/lib/music-accessibility';

/**
 * Deterministic EN/CS/SK voice-command parser. Exact transport words,
 * `volume N` / `hlasitost N`, `seek forward/back N (seconds)`,
 * `play <query>` / `hraj <query>` library search. Unknown → null.
 */
export function parseVoiceCommand(raw: string): MusicVoiceCommand | null {
  const text = foldDiacritics(raw).replace(/[.!?]+$/, '');
  if (!text) return null;
  const exact = VOICE_EXACT[text];
  if (exact) return exact;

  const volume = /^(?:volume|hlasitost)\s+(?:to\s+)?(\d{1,3})(?:\s*(?:%|percent|procent))?$/.exec(
    text,
  );
  if (volume) return { kind: 'set-volume', percent: Math.min(100, Number(volume[1])) };

  const seek =
    /^(?:seek|skip|posun)\s+(forward|back|dopredu|dopredu|dozadu|spat|zpet)?\s*(\d{1,4})?\s*(?:seconds?|sekund|s)?$/.exec(
      text,
    );
  if (seek && (seek[1] || seek[2])) {
    const back = ['back', 'dozadu', 'spat', 'zpet'].includes(seek[1] ?? '');
    const amount = seek[2] ? Number(seek[2]) : 15;
    return { kind: 'seek', seconds: back ? -amount : amount };
  }

  const playQuery = /^(?:play|hraj|prehraj|pust|pusti)\s+(.+)$/.exec(text);
  if (playQuery) {
    const query = (playQuery[1] as string).trim();
    if (query && !VOICE_EXACT[query]) return { kind: 'play-query', query };
  }
  return null;
}
