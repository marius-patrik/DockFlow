import type { AgentAttachment } from './agent-attachment-types';

/** One persisted attachment, re-validated; only data URLs survive. */
export function parsePersistedAttachment(entry: unknown): AgentAttachment | null {
  if (typeof entry !== 'object' || entry === null) return null;
  const { name, mediaType, url, size } = entry as Record<string, unknown>;
  if (typeof name !== 'string' || !name) return null;
  if (typeof mediaType !== 'string' || !mediaType) return null;
  if (typeof url !== 'string' || !url.startsWith('data:')) return null;
  return {
    name: name.slice(0, 255),
    mediaType: mediaType.slice(0, 127),
    url,
    size: typeof size === 'number' && Number.isFinite(size) && size >= 0 ? size : 0,
  };
}
