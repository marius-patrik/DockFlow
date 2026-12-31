/**
 * Pure MCP & automation logic for the Music panel (slice 23,
 * .agents/notes/requirements/music-mcp-automation.md): deterministic natural-language
 * smart-playlist parsing (EN/CS/SK, diacritics-folded) over the
 * existing rules API, the automation event catalogue, webhook URL
 * validation, event envelopes and now-playing summarising. Shared by
 * the server procedures (auto-MCP), the panel Automation view and
 * .dev/scripts/music-automation-smoke.ts. No new dependencies.
 */
import type { SmartPlaylistRules } from './music-smart-playlist';
export interface SmartPlaylistRequest {
  name: string;
  rules: SmartPlaylistRules;
  explanations: string[];
}
export const GENRES = [
  'hip hop',
  'hip-hop',
  'drum and bass',
  'lo-fi',
  'lofi',
  'rock',
  'pop',
  'jazz',
  'metal',
  'rap',
  'electronic',
  'dance',
  'classical',
  'folk',
  'blues',
  'country',
  'punk',
  'indie',
  'ambient',
  'techno',
  'house',
  'soul',
  'funk',
  'reggae',
  'latin',
  'soundtrack',
  'alternative',
  'r&b',
  'rnb',
];
export const DAY_UNITS: Array<[RegExp, number]> = [
  [/\b(days?|dni|dnu|den|dna)\b/, 1],
  [/\b(weeks?|tydnu|tydne|tyzden|tyzdna|tyzdne)\b/, 7],
  [/\b(months?|mesicu|mesice|mesiac\w*|mesic\w*)\b/, 30],
  [/\b(years?|roku|rokov|let|roky)\b/, 365],
];
export const MUSIC_AUTOMATION_EVENTS = [
  'track.change',
  'playlist.created',
  'playlist.updated',
  'playlist.deleted',
  'queue.changed',
  'automation.test',
] as const;
export type MusicAutomationEventType = (typeof MUSIC_AUTOMATION_EVENTS)[number];
export interface MusicAutomationEvent {
  id: string;
  type: MusicAutomationEventType;
  createdAt: string;
  data: Record<string, unknown>;
}
export const METADATA_HOSTS = new Set(['169.254.169.254', 'metadata.google.internal', 'metadata']);
export interface NowPlayingQueueLike {
  items: Array<{ trackId: number | null; title: string; artist: string }>;
  currentIndex: number;
  contextLabel: string;
  shuffle: boolean;
  repeat: string;
}
export interface NowPlayingDeviceLike {
  deviceId: string;
  name: string;
  online: boolean;
  lastSeenMs: number;
  state: {
    playing?: boolean;
    title?: string;
    artist?: string;
    positionSec?: number;
    durationSec?: number;
    volume?: number;
  };
}
/** MCP resources + prompts catalogue, shown in the panel. */
export const MUSIC_MCP_RESOURCES = [
  { uri: 'dockflow://state/music/now-playing', title: 'Music now playing' },
  { uri: 'dockflow://state/music/queue', title: 'Music queue' },
  { uri: 'dockflow://state/music/stats', title: 'Music library stats' },
] as const;
export const MUSIC_MCP_PROMPTS = [
  { name: 'dockflow_music_build_playlist', title: 'Build a playlist' },
  { name: 'dockflow_music_rediscover', title: 'Rediscover my library' },
  { name: 'dockflow_music_focus_mix', title: 'Focus mix' },
] as const;
