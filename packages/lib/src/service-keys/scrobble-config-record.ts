import type { ScrobbleConfig } from './resolve-scrobble-config';

/** Stored config record: only fields the account actually set. */
export function scrobbleConfigRecord(config: ScrobbleConfig): Record<string, unknown> {
  const record: Record<string, unknown> = {};
  if (config.username) record.username = config.username;
  if (config.apiKey) record.apiKey = config.apiKey;
  if (config.baseUrl) record.baseUrl = config.baseUrl;
  if (!config.enabled) record.enabled = false;
  return record;
}
