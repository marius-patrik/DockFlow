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

/** Mutable shell registry shared by the split music-shell units. */
export const musicShellState: {
  snapshot: MusicNowPlayingSnapshot | null;
  handler: ((command: MusicShellCommand) => void) | null;
  playbackHandler: ((request: MusicPlaybackRequest) => void) | null;
  pendingPlayback: MusicPlaybackRequest | null;
} = { snapshot: null, handler: null, playbackHandler: null, pendingPlayback: null };

export const listeners = new Set<() => void>();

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

export type MusicTargetKind = 'track' | 'album' | 'artist' | 'playlist';

/** The thing focused inside Music (toolbar focus + context menus). */
export interface MusicFocusTarget {
  kind: MusicTargetKind;
  /** Stable identity: track/playlist id, album/artist key. */
  id: string;
  label: string;
  trackIds: number[];
}

export interface MusicPlaybackRequest {
  trackIds: number[];
  label: string;
}
