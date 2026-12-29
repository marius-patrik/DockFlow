import {
  type AgentAttachment,
  PERSISTED_ATTACHMENT_MAX_AGE_MS,
  PERSISTED_ATTACHMENT_MAX_CHARS,
  PERSISTED_ATTACHMENT_MAX_COUNT,
  type PersistedAttachmentMap,
} from './agent-attachment-types';
import { parsePersistedAttachment } from './parse-persisted-attachment';

/**
 * Junk-tolerant parse of persisted composer attachments: stored
 * data is untrusted, so every field is re-validated, only data
 * URLs survive, stale entries expire and the persistence caps
 * re-apply. An attachment that survives is exactly the file part
 * the composer would have sent.
 */
export function parsePersistedAttachments(
  raw: unknown,
  now: number = Date.now(),
): PersistedAttachmentMap {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  const result: PersistedAttachmentMap = {};
  for (const [draftId, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!draftId || typeof value !== 'object' || value === null) continue;
    const { attachments, updatedAt } = value as {
      attachments?: unknown;
      updatedAt?: unknown;
    };
    if (!Array.isArray(attachments)) continue;
    if (typeof updatedAt !== 'number' || !Number.isFinite(updatedAt)) continue;
    if (now - updatedAt > PERSISTED_ATTACHMENT_MAX_AGE_MS) continue;
    const kept: AgentAttachment[] = [];
    let chars = 0;
    for (const entry of attachments) {
      if (kept.length >= PERSISTED_ATTACHMENT_MAX_COUNT) break;
      const attachment = parsePersistedAttachment(entry);
      if (!attachment) continue;
      if (chars + attachment.url.length > PERSISTED_ATTACHMENT_MAX_CHARS) continue;
      chars += attachment.url.length;
      kept.push(attachment);
    }
    if (kept.length > 0) result[draftId] = { attachments: kept, updatedAt };
  }
  return result;
}
