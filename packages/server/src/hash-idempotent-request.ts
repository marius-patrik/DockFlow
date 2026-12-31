import { createHash } from 'node:crypto';

/** SHA-256 hex of the canonical request payload. */
export function hashIdempotentRequest(payload: string): string {
  return createHash('sha256').update(payload).digest('hex');
}
