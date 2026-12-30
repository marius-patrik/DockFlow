import { sign } from 'node:crypto';
import { base64url } from './auth-base64url';

/**
 * Apple does not issue a static client secret: it is an ES256 JWT signed
 * with the .p8 key from the Apple Developer portal. Generate it at startup
 * from APPLE_TEAM_ID / APPLE_KEY_ID / APPLE_PRIVATE_KEY, or accept a
 * pre-generated APPLE_CLIENT_SECRET.
 */
export function appleClientSecret(): string | undefined {
  if (process.env.APPLE_CLIENT_SECRET) return process.env.APPLE_CLIENT_SECRET;
  const teamId = process.env.APPLE_TEAM_ID;
  const keyId = process.env.APPLE_KEY_ID;
  const privateKey = process.env.APPLE_PRIVATE_KEY?.replace(/\\n/g, '\n');
  const clientId = process.env.APPLE_CLIENT_ID;
  if (!teamId || !keyId || !privateKey || !clientId) return undefined;

  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: 'ES256', kid: keyId }));
  const payload = base64url(
    JSON.stringify({
      iss: teamId,
      iat: now,
      exp: now + 60 * 60 * 24 * 180,
      aud: 'https://appleid.apple.com',
      sub: clientId,
    }),
  );
  const signature = sign('sha256', Buffer.from(`${header}.${payload}`), {
    key: privateKey,
    dsaEncoding: 'ieee-p1363',
  });
  return `${header}.${payload}.${base64url(signature)}`;
}
