/**
 * Internet radio pure logic (music slice 8, .agents/notes/plans/music-app.md):
 * station normalisation, Radio Browser directory mapping, playlist
 * (PLS/M3U) stream extraction, and ICY now-playing metadata parsing.
 * No I/O here — the server fetches, the panel renders.
 */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

export interface RadioStationInput {
  name: string;
  streamUrl: string;
  homepage?: string | undefined;
  favicon?: string;
  country?: string | undefined;
  language?: string | undefined;
  tags?: string;
  codec?: string;
  bitrate?: number;
  source?: 'custom' | 'radio-browser';
  externalId?: string;
}

export interface RadioDirectoryStation extends Required<Omit<RadioStationInput, 'source'>> {
  source: 'radio-browser';
  votes: number;
  clickCount: number;
  lastCheckOk: boolean;
}

export interface RadioSearchFilters {
  name?: string | undefined;
  country?: string | undefined;
  tag?: string | undefined;
  language?: string | undefined;
  limit?: number | undefined;
}

export interface SavedRadioStation {
  id: number;
  favourite: boolean;
  lastPlayedAt: Date | string | null;
  playCount: number;
  name: string;
}
