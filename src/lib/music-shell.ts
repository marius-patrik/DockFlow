/**
 * Music shell integration (docs/plans/music-app.md slice 21): the
 * now-playing snapshot the shell reads (status-bar element, toolbar),
 * the transport command catalogue registered in the central keybinding
 * registry (rebindable, palette-visible), omnibar library suggestions,
 * and the context-bus item for sending a track/queue to Chat/Percy/ACP.
 * Pure logic + a tiny external store; the Music panel owns playback and
 * publishes snapshots + a command handler while mounted.
 */

export interface MusicNowPlayingSnapshot {
  title: string;
  artist: string;
  album: string;
  playing: boolean;
  shuffle: boolean;
  repeat: 'off' | 'all' | 'one';
  queueLength: number;
  queueIndex: number;
  contextLabel: string;
}

export type MusicShellCommand =
  'toggle' | 'next' | 'previous' | 'shuffle' | 'repeat' | 'queue' | 'lyrics' | 'now';

export interface MusicCommandDef {
  id: string;
  command: MusicShellCommand;
  labelKey: string;
  defaultBinding: string;
}

/** Rebindable transport commands; defaults avoid shell/editor chords. */
export const MUSIC_COMMANDS: MusicCommandDef[] = [
  {
    id: 'music.toggle-play',
    command: 'toggle',
    labelKey: 'music.shellToggle',
    defaultBinding: 'mod+alt+space',
  },
  {
    id: 'music.next-track',
    command: 'next',
    labelKey: 'music.next',
    defaultBinding: 'mod+alt+arrowright',
  },
  {
    id: 'music.previous-track',
    command: 'previous',
    labelKey: 'music.previous',
    defaultBinding: 'mod+alt+arrowleft',
  },
  {
    id: 'music.toggle-shuffle',
    command: 'shuffle',
    labelKey: 'music.shuffle',
    defaultBinding: 'mod+alt+s',
  },
  {
    id: 'music.cycle-repeat',
    command: 'repeat',
    labelKey: 'music.repeat',
    defaultBinding: 'mod+alt+r',
  },
  {
    id: 'music.open-queue',
    command: 'queue',
    labelKey: 'music.queue',
    defaultBinding: 'mod+alt+q',
  },
  {
    id: 'music.open-lyrics',
    command: 'lyrics',
    labelKey: 'music.shellLyrics',
    defaultBinding: 'mod+alt+y',
  },
  {
    id: 'music.open-now-playing',
    command: 'now',
    labelKey: 'music.shellNowPlaying',
    defaultBinding: 'mod+alt+u',
  },
];

export function formatNowPlaying(snapshot: MusicNowPlayingSnapshot | null): string {
  if (!snapshot) return '';
  return snapshot.artist ? `${snapshot.artist} — ${snapshot.title}` : snapshot.title;
}

export function nextRepeatMode(mode: 'off' | 'all' | 'one'): 'off' | 'all' | 'one' {
  return mode === 'off' ? 'all' : mode === 'all' ? 'one' : 'off';
}

/** Omnibar submit verbs: "pause", "next", "shuffle", … (EN + CS/SK). */
const COMMAND_VERBS: Record<string, MusicShellCommand> = {
  play: 'toggle',
  pause: 'toggle',
  resume: 'toggle',
  prehrat: 'toggle',
  pauza: 'toggle',
  next: 'next',
  skip: 'next',
  dalsi: 'next',
  dalsia: 'next',
  previous: 'previous',
  prev: 'previous',
  back: 'previous',
  predchozi: 'previous',
  predchadzajuca: 'previous',
  shuffle: 'shuffle',
  nahodne: 'shuffle',
  repeat: 'repeat',
  opakovat: 'repeat',
  queue: 'queue',
  fronta: 'queue',
  lyrics: 'lyrics',
  text: 'lyrics',
};

export function foldMusicText(value: string): string {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

export function parseMusicOmnibarCommand(input: string): MusicShellCommand | null {
  return COMMAND_VERBS[foldMusicText(input)] ?? null;
}

export interface MusicOmnibarTrack {
  id: number;
  title: string;
  artist: string;
  album: string | null;
}

export interface MusicOmnibarSuggestion {
  id: string;
  label: string;
  description: string;
  trackId: number | null;
  command: MusicShellCommand | null;
}

/** Library matches (diacritics-folded, title > artist > album) plus a
 *  transport-command suggestion when the query is a verb. */
export function buildMusicOmnibarSuggestions(
  tracks: MusicOmnibarTrack[],
  query: string,
  limit = 8,
): MusicOmnibarSuggestion[] {
  const folded = foldMusicText(query);
  const suggestions: MusicOmnibarSuggestion[] = [];
  const command = parseMusicOmnibarCommand(query);
  if (command) {
    suggestions.push({
      id: `cmd:${command}`,
      label: query.trim(),
      description: 'Music',
      trackId: null,
      command,
    });
  }
  if (!folded) return suggestions;
  const scored = tracks
    .map((track) => {
      const title = foldMusicText(track.title);
      const artist = foldMusicText(track.artist);
      const album = foldMusicText(track.album ?? '');
      const score = title.startsWith(folded)
        ? 0
        : title.includes(folded)
          ? 1
          : artist.includes(folded)
            ? 2
            : album.includes(folded)
              ? 3
              : -1;
      return { track, score };
    })
    .filter((entry) => entry.score >= 0)
    .sort((a, b) => a.score - b.score || a.track.title.localeCompare(b.track.title));
  for (const { track } of scored.slice(0, limit)) {
    suggestions.push({
      id: `track:${track.id}`,
      label: track.title,
      description: [track.artist, track.album].filter(Boolean).join(' · '),
      trackId: track.id,
      command: null,
    });
  }
  return suggestions;
}

/** Context-bus body for a track/queue send (kind 'text'). */
export function musicContextBody(input: {
  title: string;
  artist: string;
  album?: string;
  queue?: { title: string; artist: string }[];
  contextLabel?: string;
}): { label: string; body: string } {
  const lines = [
    `Track: ${input.artist ? `${input.artist} — ` : ''}${input.title}`,
    ...(input.album ? [`Album: ${input.album}`] : []),
    ...(input.contextLabel ? [`Context: ${input.contextLabel}`] : []),
  ];
  if (input.queue && input.queue.length > 1) {
    lines.push(
      '',
      'Queue:',
      ...input.queue
        .slice(0, 50)
        .map(
          (item, index) => `${index + 1}. ${item.artist ? `${item.artist} — ` : ''}${item.title}`,
        ),
    );
  }
  return { label: `Music: ${input.title}`, body: lines.join('\n') };
}

// --- External store: panel publishes, shell element subscribes. ---

let snapshot: MusicNowPlayingSnapshot | null = null;
let handler: ((command: MusicShellCommand) => void) | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function publishMusicNowPlaying(next: MusicNowPlayingSnapshot | null): void {
  const signature = JSON.stringify(next);
  if (signature === JSON.stringify(snapshot)) return;
  snapshot = next;
  emit();
}

export function getMusicNowPlaying(): MusicNowPlayingSnapshot | null {
  return snapshot;
}

export function subscribeMusicNowPlaying(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Panel registers its transport handler; returns an unregister fn. */
export function registerMusicShellHandler(next: (command: MusicShellCommand) => void): () => void {
  handler = next;
  return () => {
    if (handler === next) handler = null;
  };
}

/** Run a transport command; false when no Music panel is mounted. */
export function runMusicShellCommand(command: MusicShellCommand): boolean {
  if (!handler) return false;
  handler(command);
  return true;
}

export function musicShellHandlerMounted(): boolean {
  return handler !== null;
}
