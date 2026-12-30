import { describe, expect, test } from 'bun:test';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { decodeOpenSubtitlesCredential } from '../../../packages/client/src/lib/service-keys/decode-opensubtitles-credential';
import { encodeOpenSubtitlesCredential } from '../../../packages/client/src/lib/service-keys/encode-opensubtitles-credential';
import { resolveOpenSubtitlesConfig } from '../../../packages/client/src/lib/service-keys/resolve-opensubtitles-config';
import { validateOpenSubtitlesCredentials } from '../../../packages/client/src/lib/service-keys/validate-opensubtitles-credentials';
import type { OpenSubtitlesFetch } from '../../../packages/server/src/opensubtitles/provider-request';
import { decodeOpenSubtitlesCredential } from '@dockflow/plugin-keychain/functions/service-keys/decode-opensubtitles-credential';
import { encodeOpenSubtitlesCredential } from '@dockflow/plugin-keychain/functions/service-keys/encode-opensubtitles-credential';
import { resolveOpenSubtitlesConfig } from '@dockflow/plugin-keychain/functions/service-keys/resolve-opensubtitles-config';
import { validateOpenSubtitlesCredentials } from '@dockflow/plugin-keychain/functions/service-keys/validate-opensubtitles-credentials';
import { legacyOpenSubtitlesFile } from '../../../packages/server/src/opensubtitles/read-opensubtitles-credentials';
import { removeLegacyOpenSubtitlesFile } from '../../../packages/server/src/opensubtitles/remove-legacy-opensubtitles-file';
import { resolveOpenSubtitlesCredentials } from '../../../packages/server/src/opensubtitles/resolve-opensubtitles-credentials';
import { testOpenSubtitlesConnection } from '../../../packages/server/src/opensubtitles/test-opensubtitles-connection';

describe('OpenSubtitles per-user Keychain key (PLAN 49)', () => {
  test('validator normalises a full credential and accepts key-only', () => {
    expect(
      validateOpenSubtitlesCredentials({
        apiKey: '  test-key-123456  ',
        username: ' viewer ',
        password: 'test-pass',
      }),
    ).toEqual({ apiKey: 'test-key-123456', username: 'viewer', password: 'test-pass' });
    expect(validateOpenSubtitlesCredentials({ apiKey: 'test-key-123456' })).toEqual({
      apiKey: 'test-key-123456',
      username: null,
      password: null,
    });
    expect(validateOpenSubtitlesCredentials({})).toEqual({
      apiKey: null,
      username: null,
      password: null,
    });
  });

  test('validator refuses unusable fields with named reasons', () => {
    expect(() => validateOpenSubtitlesCredentials({ apiKey: 'has spaces in it' })).toThrow(
      'no spaces',
    );
    expect(() => validateOpenSubtitlesCredentials({ apiKey: 'short' })).toThrow('too short');
    expect(() =>
      validateOpenSubtitlesCredentials({ apiKey: 'test-key-123456', password: 'test-pass' }),
    ).toThrow('username beside the password');
    expect(() =>
      validateOpenSubtitlesCredentials({ username: 'two words', password: 'test-pass' }),
    ).toThrow('no spaces');
    expect(() =>
      validateOpenSubtitlesCredentials({
        username: 'viewer',
        password: 'x'.repeat(513),
      }),
    ).toThrow('looks wrong');
  });

  test('an over-long username is refused, never silently truncated', () => {
    const longest = 'u'.repeat(200);
    expect(resolveOpenSubtitlesConfig({ username: longest })).toEqual({ username: longest });
    expect(() => resolveOpenSubtitlesConfig({ username: `${longest}u` })).toThrow('looks wrong');
    expect(() =>
      validateOpenSubtitlesCredentials({ username: `${longest}u`, password: 'test-pass' }),
    ).toThrow('looks wrong');
  });

  test('stored credential decoding: pair round-trips, bare and quoted keys read as keys', () => {
    const pair = { apiKey: 'test-key-123456', password: 'test-pass' };
    expect(decodeOpenSubtitlesCredential(encodeOpenSubtitlesCredential(pair))).toEqual(pair);
    expect(decodeOpenSubtitlesCredential('test-key-123456')).toEqual({
      apiKey: 'test-key-123456',
    });
    expect(decodeOpenSubtitlesCredential('"test-key-123456"')).toEqual({
      apiKey: 'test-key-123456',
    });
    expect(decodeOpenSubtitlesCredential('12345678')).toEqual({ apiKey: '12345678' });
    for (const malformed of ['[]', 'null', 'true', '""', '']) {
      expect(decodeOpenSubtitlesCredential(malformed)).toEqual({});
    }
  });

  test('resolution reads the account key only: OPENSUBTITLES_* env is not a credential', async () => {
    const previous = {
      apiKey: process.env.OPENSUBTITLES_API_KEY,
      username: process.env.OPENSUBTITLES_USERNAME,
      password: process.env.OPENSUBTITLES_PASSWORD,
    };
    process.env.OPENSUBTITLES_API_KEY = 'env-test-key-123456';
    process.env.OPENSUBTITLES_USERNAME = 'env-viewer';
    process.env.OPENSUBTITLES_PASSWORD = 'env-test-pass';
    try {
      const resolved = await resolveOpenSubtitlesCredentials('opensubtitles-test-no-such-user');
      expect(resolved.apiKey).toBeNull();
      expect(resolved.username).toBeNull();
      expect(resolved.password).toBeNull();
      expect(resolved.status.searchConfigured).toBe(false);
      expect(resolved.status.downloadConfigured).toBe(false);
    } finally {
      for (const [name, value] of [
        ['OPENSUBTITLES_API_KEY', previous.apiKey],
        ['OPENSUBTITLES_USERNAME', previous.username],
        ['OPENSUBTITLES_PASSWORD', previous.password],
      ] as const) {
        if (value === undefined) delete process.env[name];
        else process.env[name] = value;
      }
    }
  });

  test('legacy plaintext removal deletes the file so removal cannot resurrect it', async () => {
    const userId = 'opensubtitles-test-legacy-user';
    const file = legacyOpenSubtitlesFile(userId);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify({ apiKey: 'legacy-test-key' }), 'utf8');
    expect(await Bun.file(file).exists()).toBe(true);
    await removeLegacyOpenSubtitlesFile(userId);
    expect(await Bun.file(file).exists()).toBe(false);
    // Removing again (no file) is a clean no-op.
    await removeLegacyOpenSubtitlesFile(userId);
    expect(await Bun.file(file).exists()).toBe(false);
  });

  test('connection test reports the account state without any secret', async () => {
    const result = await testOpenSubtitlesConnection({
      apiKey: null,
      username: null,
      password: null,
    });
    expect(result.ok).toBe(false);
    expect(result.message).toBe('No OpenSubtitles API key saved for this account yet.');
  });

  test('connection test is fail-closed: 429/5xx never claim search ready (PLAN 60)', async () => {
    const respond =
      (status: number, body = '{}'): OpenSubtitlesFetch =>
      async (url) => ({
        status,
        statusText: '',
        headers: [['content-type', 'application/json']],
        body: new TextEncoder().encode(body),
        finalUrl: url,
      });
    const full = { apiKey: 'test-key-123456', username: 'viewer', password: 'test-pass' };
    const rateLimited = await testOpenSubtitlesConnection(full, respond(429));
    expect(rateLimited).toEqual({
      ok: false,
      searchReady: false,
      downloadReady: false,
      message:
        'OpenSubtitles rate-limited the login check (429): the saved key is neither proven nor rejected — try again shortly.',
    });
    const providerError = await testOpenSubtitlesConnection(full, respond(503));
    expect(providerError.searchReady).toBe(false);
    expect(providerError.message).toContain('provider error (503)');
    const rejected = await testOpenSubtitlesConnection(
      { apiKey: 'test-key-123456', username: null, password: null },
      respond(401),
    );
    expect(rejected.message).toBe(
      'OpenSubtitles rejected the API key check (401): check the saved API key.',
    );
    const unreachable = await testOpenSubtitlesConnection(full, async () => {
      throw new Error('offline');
    });
    expect(unreachable.message).toBe('Could not reach OpenSubtitles to test the saved key.');
    // A bare 200 proves nothing: login needs a session token, search
    // needs a usable data answer, unreadable bodies prove neither.
    const tokenless = await testOpenSubtitlesConnection(full, respond(200, '{}'));
    expect(tokenless).toEqual({
      ok: false,
      searchReady: false,
      downloadReady: false,
      message:
        'OpenSubtitles login check returned no session token: search and download are not proven yet — try again shortly.',
    });
    const dataless = await testOpenSubtitlesConnection(
      { apiKey: 'test-key-123456', username: null, password: null },
      respond(200, 'not json'),
    );
    expect(dataless.ok).toBe(false);
    expect(dataless.searchReady).toBe(false);
    expect(dataless.message).toContain('no usable search answer');
  });

  test('connection test proves readiness via the shared upstream boundary (PLAN 60)', async () => {
    const calls: {
      url: string;
      headers: [string, string][] | undefined;
      maxBytes: number | undefined;
    }[] = [];
    const okFetch: OpenSubtitlesFetch = async (url, options = {}) => {
      calls.push({ url, headers: options.headers, maxBytes: options.maxBytes });
      return {
        status: 200,
        statusText: '',
        headers: [['content-type', 'application/json']],
        body: new TextEncoder().encode(
          url.endsWith('/login') ? JSON.stringify({ token: 'session-token' }) : '{"data":[]}',
        ),
        finalUrl: url,
      };
    };
    const login = await testOpenSubtitlesConnection(
      { apiKey: 'test-key-123456', username: 'viewer', password: 'test-pass' },
      okFetch,
    );
    expect(login).toEqual({
      ok: true,
      searchReady: true,
      downloadReady: true,
      message: 'OpenSubtitles login succeeded: search and download are ready.',
    });
    // Same boundary as search/download: provider origin, Api-Key
    // header, capped body — so the upstream fetch can strip the key
    // on a cross-origin redirect instead of leaking it raw.
    expect(calls[0]?.url).toBe('https://api.opensubtitles.com/api/v1/login');
    expect(calls[0]?.headers).toContainEqual(['Api-Key', 'test-key-123456']);
    expect(calls[0]?.maxBytes).toBeGreaterThan(0);
    const usernameOnly = await testOpenSubtitlesConnection(
      { apiKey: 'test-key-123456', username: 'viewer', password: null },
      okFetch,
    );
    expect(usernameOnly.searchReady).toBe(true);
    expect(usernameOnly.downloadReady).toBe(false);
    expect(usernameOnly.message).toContain('Add the account password for downloads.');
    const passwordOnly = await testOpenSubtitlesConnection(
      { apiKey: 'test-key-123456', username: null, password: 'test-pass' },
      okFetch,
    );
    expect(passwordOnly.searchReady).toBe(true);
    expect(passwordOnly.downloadReady).toBe(false);
    expect(passwordOnly.message).toContain('Add the account username for downloads.');
  });
});
