import { createHmac, timingSafeEqual } from 'node:crypto';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { streamSecret } from './video-pipeline';

export function verifyStreamToken(
  token: string,
  accountId: string,
  nowMs: number,
): { valid: boolean; sessionId: string | null; reason: string } {
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return { valid: false, sessionId: null, reason: 'malformed token' };
  const expected = createHmac('sha256', streamSecret).update(payload).digest('base64url');
  const given = Buffer.from(signature);
  const wanted = Buffer.from(expected);
  if (given.length !== wanted.length || !timingSafeEqual(given, wanted))
    return { valid: false, sessionId: null, reason: 'bad signature' };
  let parsed: { a?: unknown; s?: unknown; e?: unknown };
  try {
    parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as typeof parsed;
  } catch (error) {
    ignoreCaughtError(
      'verify stream token in video pipeline',
      error,
      'malformed or absent input is an expected validation outcome',
    );
    return { valid: false, sessionId: null, reason: 'malformed payload' };
  }
  if (parsed.a !== accountId) return { valid: false, sessionId: null, reason: 'account mismatch' };
  if (typeof parsed.e !== 'number' || parsed.e < nowMs)
    return { valid: false, sessionId: null, reason: 'expired' };
  return {
    valid: true,
    sessionId: typeof parsed.s === 'string' ? parsed.s : null,
    reason: 'ok',
  };
}
