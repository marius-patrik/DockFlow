/**
 * Music shell integration (.agents/plans/music-app.md slice 21): the
 * now-playing snapshot the shell reads (status-bar element, toolbar),
 * the transport command catalogue registered in the central keybinding
 * registry (rebindable, palette-visible), omnibar library suggestions,
 * and the context-bus item for sending a track/queue to Agent/Assistant/ACP.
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
  | 'toggle'
  | 'next'
  | 'previous'
  | 'shuffle'
  | 'repeat'
  | 'queue'
  | 'lyrics'
  | 'now'
  | 'favourite'
  | 'volume-up'
  | 'volume-down'
  | 'mute'
  | 'seek-forward'
  | 'seek-back';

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
  {
    id: 'music.favourite-current',
    command: 'favourite',
    labelKey: 'music.shellFavouriteCurrent',
    defaultBinding: 'mod+alt+f',
  },
  {
    id: 'music.volume-up',
    command: 'volume-up',
    labelKey: 'music.shellVolumeUp',
    defaultBinding: 'mod+alt+arrowup',
  },
  {
    id: 'music.volume-down',
    command: 'volume-down',
    labelKey: 'music.shellVolumeDown',
    defaultBinding: 'mod+alt+arrowdown',
  },
  {
    id: 'music.toggle-mute',
    command: 'mute',
    labelKey: 'music.shellMute',
    defaultBinding: 'mod+alt+m',
  },
  {
    id: 'music.seek-forward',
    command: 'seek-forward',
    labelKey: 'music.shellSeekForward',
    defaultBinding: 'mod+alt+.',
  },
  {
    id: 'music.seek-back',
    command: 'seek-back',
    labelKey: 'music.shellSeekBack',
    defaultBinding: 'mod+alt+,',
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
export const COMMAND_VERBS: Record<string, MusicShellCommand> = {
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
  album?: string | undefined;
  queue?: { title: string; artist: string }[];
  contextLabel?: string | undefined;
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
export const listeners = new Set<() => void>();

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

// --- Slice 22: focused targets, context menus, cross-panel open ---

/** Audio extensions Explorer offers "Open in Music" / send-to for.
 *  Mirrors the server import set (music-store-constants). */
export const MUSIC_AUDIO_EXTENSIONS = [
  '.mp3',
  '.m4a',
  '.aac',
  '.flac',
  '.ogg',
  '.opus',
  '.wav',
  '.aiff',
  '.aif',
  '.wma',
  '.alac',
] as const;

export function isMusicAudioPath(path: string): boolean {
  const lower = path.toLowerCase();
  return MUSIC_AUDIO_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

export type MusicTargetKind = 'track' | 'album' | 'artist' | 'playlist';

/** The thing focused inside Music (toolbar focus + context menus). */
export interface MusicFocusTarget {
  kind: MusicTargetKind;
  /** Stable identity: track/playlist id, album/artist key. */
  id: string;
  label: string;
  trackIds: number[];
}

export function musicTargetKey(target: MusicFocusTarget): string {
  return `music-${target.kind}:${target.id}`;
}

/** Context-target type declared via ctxAttrs for each kind. */
export function musicContextType(kind: MusicTargetKind): string {
  return `music-${kind}`;
}

/**
 * Action ids a target offers, in menu order. Track targets get the
 * full set; collections (album/artist/playlist) play/enqueue/send.
 * Pure so the catalogue is unit-testable; the panel binds handlers.
 */
export function musicTargetActionIds(target: MusicFocusTarget): string[] {
  if (target.trackIds.length === 0) return [];
  const base = ['music.target.play', 'music.target.play-next', 'music.target.add-to-queue'];
  if (target.kind === 'track') {
    return [
      ...base,
      'music.target.favourite',
      'music.target.edit-metadata',
      'music.target.send-to-agent',
      'music.target.remove',
    ];
  }
  return [...base, 'music.target.send-to-agent'];
}

/** Parse a ctxAttrs payload (track ids travel comma-joined). */
export function musicTargetFromPayload(
  kind: MusicTargetKind,
  payload: Record<string, string>,
): MusicFocusTarget | null {
  const trackIds = (payload['track-ids'] ?? '')
    .split(',')
    .map((part) => Number(part))
    .filter((id) => Number.isInteger(id) && id > 0);
  if (trackIds.length === 0) return null;
  return {
    kind,
    id: payload.id ?? payload.label ?? String(trackIds[0]),
    label: payload.label ?? '',
    trackIds,
  };
}

export function musicTargetPayload(target: MusicFocusTarget): Record<string, string> {
  return { id: target.id, label: target.label, 'track-ids': target.trackIds.join(',') };
}

// Cross-panel playback requests (Explorer open-with, sidebar section):
// the requester may run before the Music panel mounts, so an
// unhandled request stays pending and drains on registration.

export interface MusicPlaybackRequest {
  trackIds: number[];
  label: string;
}

let playbackHandler: ((request: MusicPlaybackRequest) => void) | null = null;
let pendingPlayback: MusicPlaybackRequest | null = null;

/** Ask Music to play library tracks; queues until the panel mounts. */
export function requestMusicPlayback(request: MusicPlaybackRequest): void {
  if (request.trackIds.length === 0) return;
  if (playbackHandler) playbackHandler(request);
  else pendingPlayback = request;
}

/** Panel registers its playback handler; drains any pending request. */
export function registerMusicPlaybackHandler(
  next: (request: MusicPlaybackRequest) => void,
): () => void {
  playbackHandler = next;
  if (pendingPlayback) {
    const request = pendingPlayback;
    pendingPlayback = null;
    next(request);
  }
  return () => {
    if (playbackHandler === next) playbackHandler = null;
  };
}

export function musicPlaybackPending(): boolean {
  return pendingPlayback !== null;
}
