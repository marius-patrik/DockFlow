import type {
  SmartField,
  SmartPlaylistRules,
} from '@dockflow/plugin-music/functions/music-smart-playlist';

export const TEXT_FIELDS = new Set<SmartField>([
  'title',
  'artist',
  'album',
  'residency',
  'source',
  'format',
  'albumArtist',
  'composer',
  'genre',
  'musicalKey',
]);

export const BOOL_FIELDS = new Set<SmartField>(['favourite', 'lossless']);

export interface SmartPlaylistBuilderProps {
  initialName?: string | undefined;
  initialRules?: SmartPlaylistRules | undefined;
  onSave: (name: string, rules: SmartPlaylistRules) => void;
  onPreview: (rules: SmartPlaylistRules) => Promise<number>;
  onCancel: () => void;
}
export { MusicSmartPlaylistBuilder } from './music-smart-playlist-builder';
