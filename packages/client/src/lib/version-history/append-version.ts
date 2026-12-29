import { canonicalJson } from '@/lib/save-queue/canonical-json';
import {
  MAX_VERSION_PAYLOAD_CHARS,
  MAX_VERSIONS,
  type VersionEntry,
} from './version-history-types';

/**
 * Append a version to a surface's ring (UX §12): identical payloads
 * collapse (autosave echoes never flood history), oversized payloads
 * are refused rather than evicting everything else, and the ring
 * keeps the newest MAX_VERSIONS, newest first.
 */
export function appendVersion(
  entries: readonly VersionEntry[],
  entry: VersionEntry,
): VersionEntry[] {
  const payloadJson = canonicalJson(entry.payload);
  if (payloadJson.length > MAX_VERSION_PAYLOAD_CHARS) return [...entries];
  if (entries[0] && canonicalJson(entries[0].payload) === payloadJson) return [...entries];
  return [entry, ...entries].slice(0, MAX_VERSIONS);
}
