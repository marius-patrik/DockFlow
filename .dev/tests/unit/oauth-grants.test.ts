import { describe, expect, test } from 'bun:test';
import { parseOauthScopes } from '../../../packages/server/src/oauth/parse-oauth-scopes';
import { validateRedirectUri } from '../../../packages/server/src/oauth/validate-redirect-uri';
import { pkceChallenge, verifyPkce } from '../../../packages/server/src/oauth/verify-pkce';

/**
 * OAuth grants for MCP/API access (database.md §22): the pure
 * fail-closed validators behind authorize/token — PKCE S256,
 * redirect-URI policy, and scope parsing.
 */
describe('pkce', () => {
  const verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';

  test('S256 challenge matches RFC 7636 appendix B', () => {
    expect(pkceChallenge(verifier)).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
    expect(verifyPkce(verifier, 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM')).toBe(true);
  });

  test('wrong verifier and malformed verifiers refuse', () => {
    const challenge = pkceChallenge(verifier);
    expect(verifyPkce(`${verifier.slice(0, -1)}x`, challenge)).toBe(false);
    expect(verifyPkce('short', challenge)).toBe(false);
    expect(verifyPkce(`${verifier}!`, challenge)).toBe(false);
  });
});

describe('redirect uri policy', () => {
  test('https and loopback http pass verbatim', () => {
    expect(validateRedirectUri('https://client.example/callback')).toBe(
      'https://client.example/callback',
    );
    expect(validateRedirectUri('http://127.0.0.1:8765/callback')).toBe(
      'http://127.0.0.1:8765/callback',
    );
    expect(validateRedirectUri('http://localhost:3000/cb')).toBe('http://localhost:3000/cb');
  });

  test('plain http off-loopback, fragments and credentials refuse by name', () => {
    expect(() => validateRedirectUri('http://client.example/cb')).toThrow('https');
    expect(() => validateRedirectUri('https://client.example/cb#frag')).toThrow('fragment');
    expect(() => validateRedirectUri('https://user:pass@client.example/cb')).toThrow('credentials');
    expect(() => validateRedirectUri('not a url')).toThrow('not a valid URL');
  });
});

describe('oauth scopes', () => {
  test('absent scope is least-privilege read; listed scopes canonicalise', () => {
    expect(parseOauthScopes(null)).toEqual(['read']);
    expect(parseOauthScopes('')).toEqual(['read']);
    expect(parseOauthScopes('delete read')).toEqual(['read', 'delete']);
    expect(parseOauthScopes('read write delete')).toEqual(['read', 'write', 'delete']);
  });

  test('unknown scope fails closed', () => {
    expect(() => parseOauthScopes('read admin')).toThrow('Unknown MCP token scope: admin');
  });
});

import { isOauthPublicPath } from '../../../packages/server/src/cors';
import { corsGate } from '../../../packages/server/src/cors-gate';
import { withCorsHeaders } from '../../../packages/server/src/with-cors-headers';

describe('oauth cors exemption (§22)', () => {
  const evil = { origin: 'https://evil.example' };

  test('register/token/revoke pass the gate from any origin; authorize does not', () => {
    for (const path of ['/api/oauth/register', '/api/oauth/token', '/api/oauth/revoke']) {
      expect(isOauthPublicPath(path)).toBe(true);
      const request = new Request(`http://127.0.0.1:3000${path}`, {
        method: 'POST',
        headers: evil,
      });
      expect(corsGate(request, [])).toBeNull();
    }
    expect(isOauthPublicPath('/api/oauth/authorize')).toBe(false);
    const consent = new Request('http://127.0.0.1:3000/api/oauth/authorize', {
      method: 'POST',
      headers: evil,
    });
    expect(corsGate(consent, [])?.status).toBe(403);
  });

  test('public-path responses carry wildcard CORS without credentials', () => {
    const request = new Request('http://127.0.0.1:3000/api/oauth/token', {
      method: 'POST',
      headers: evil,
    });
    const response = withCorsHeaders(request, Response.json({ ok: true }), []);
    expect(response.headers.get('access-control-allow-origin')).toBe('*');
    expect(response.headers.get('access-control-allow-credentials')).toBeNull();
  });

  test('preflight on a public path answers wildcard', () => {
    const request = new Request('http://127.0.0.1:3000/api/oauth/token', {
      method: 'OPTIONS',
      headers: { ...evil, 'access-control-request-method': 'POST' },
    });
    const gate = corsGate(request, []);
    expect(gate?.status).toBe(204);
    expect(gate?.headers.get('access-control-allow-origin')).toBe('*');
  });
});
