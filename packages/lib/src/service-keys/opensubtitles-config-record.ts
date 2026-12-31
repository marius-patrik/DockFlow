import type { OpenSubtitlesConfig } from './resolve-opensubtitles-config';

/** Stored config record: only fields the account actually set. */
export function openSubtitlesConfigRecord(config: OpenSubtitlesConfig): Record<string, unknown> {
  return config.username ? { username: config.username } : {};
}
