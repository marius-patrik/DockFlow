import { createHmac } from 'node:crypto';
import { streamSecret } from './video-pipeline';

export function signStreamToken(accountId: string, sessionId: string, expiresAtMs: number): string {
  const payload = Buffer.from(
    JSON.stringify({ a: accountId, s: sessionId, e: expiresAtMs }),
  ).toString('base64url');
  const signature = createHmac('sha256', streamSecret).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}
