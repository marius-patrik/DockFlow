import { describe, expect, test } from 'bun:test';
import { aiProviderConfigRecord } from '../../../packages/client/src/lib/service-keys/ai-provider-config-record';
import { buildAudioscrobblerParams } from '../../../packages/client/src/lib/service-keys/build-audioscrobbler-params';
import { buildListenBrainzPayload } from '../../../packages/client/src/lib/service-keys/build-listenbrainz-payload';
import { decodeOpenSubtitlesCredential } from '../../../packages/client/src/lib/service-keys/decode-opensubtitles-credential';
import { decodeScrobbleCredential } from '../../../packages/client/src/lib/service-keys/decode-scrobble-credential';
import { encodeOpenSubtitlesCredential } from '../../../packages/client/src/lib/service-keys/encode-opensubtitles-credential';
import { encodeScrobbleCredential } from '../../../packages/client/src/lib/service-keys/encode-scrobble-credential';
import { normalizeServiceKeyValue } from '../../../packages/client/src/lib/service-keys/normalize-service-key-value';
import { openSubtitlesConfigRecord } from '../../../packages/client/src/lib/service-keys/opensubtitles-config-record';
import { parseAcoustIdResponse } from '../../../packages/client/src/lib/service-keys/parse-acoustid-response';
import { parseFpcalcOutput } from '../../../packages/client/src/lib/service-keys/parse-fpcalc-output';
import { resolveAiProviderConfig } from '../../../packages/client/src/lib/service-keys/resolve-ai-provider-config';
import { resolveOpenSubtitlesConfig } from '../../../packages/client/src/lib/service-keys/resolve-opensubtitles-config';
import { resolveScrobbleConfig } from '../../../packages/client/src/lib/service-keys/resolve-scrobble-config';
import { scrobbleConfigRecord } from '../../../packages/client/src/lib/service-keys/scrobble-config-record';
import { isScrobbleService } from '../../../packages/client/src/lib/service-keys/scrobble-service';
import { serviceKeyHint } from '../../../packages/client/src/lib/service-keys/service-key-hint';
import { isServiceKeyService } from '../../../packages/client/src/lib/service-keys/service-key-types';
import type { OpenSubtitlesFetch } from '../../../packages/server/src/opensubtitles/provider-request';
import { aiProviderConfigRecord } from '@dockflow/plugin-keychain/functions/service-keys/ai-provider-config-record';
import { buildAudioscrobblerParams } from '@dockflow/plugin-keychain/functions/service-keys/build-audioscrobbler-params';
import { buildListenBrainzPayload } from '@dockflow/plugin-keychain/functions/service-keys/build-listenbrainz-payload';
import { decodeOpenSubtitlesCredential } from '@dockflow/plugin-keychain/functions/service-keys/decode-opensubtitles-credential';
import { decodeScrobbleCredential } from '@dockflow/plugin-keychain/functions/service-keys/decode-scrobble-credential';
import { encodeOpenSubtitlesCredential } from '@dockflow/plugin-keychain/functions/service-keys/encode-opensubtitles-credential';
import { encodeScrobbleCredential } from '@dockflow/plugin-keychain/functions/service-keys/encode-scrobble-credential';
import { normalizeServiceKeyValue } from '@dockflow/plugin-keychain/functions/service-keys/normalize-service-key-value';
import { openSubtitlesConfigRecord } from '@dockflow/plugin-keychain/functions/service-keys/opensubtitles-config-record';
import { parseAcoustIdResponse } from '@dockflow/plugin-keychain/functions/service-keys/parse-acoustid-response';
import { parseFpcalcOutput } from '@dockflow/plugin-keychain/functions/service-keys/parse-fpcalc-output';
import { resolveAiProviderConfig } from '@dockflow/plugin-keychain/functions/service-keys/resolve-ai-provider-config';
import { resolveOpenSubtitlesConfig } from '@dockflow/plugin-keychain/functions/service-keys/resolve-opensubtitles-config';
import { resolveScrobbleConfig } from '@dockflow/plugin-keychain/functions/service-keys/resolve-scrobble-config';
import { scrobbleConfigRecord } from '@dockflow/plugin-keychain/functions/service-keys/scrobble-config-record';
import { isScrobbleService } from '@dockflow/plugin-keychain/functions/service-keys/scrobble-service';
import { serviceKeyHint } from '@dockflow/plugin-keychain/functions/service-keys/service-key-hint';
import { isServiceKeyService } from '@dockflow/plugin-keychain/functions/service-keys/service-key-types';
import { testOpenSubtitlesConnection } from '../../../packages/server/src/opensubtitles/test-opensubtitles-connection';
import { signAudioscrobblerParams } from '../../../packages/server/src/scrobble/sign-audioscrobbler-params';
import { githubPatCreateUrl } from '../../../plugins/forge/functions/github-pat/github-pat-create-url';
import { normalizeGithubPat } from '../../../plugins/forge/functions/github-pat/normalize-github-pat';

describe('service key catalogue', () => {
  test('known services resolve, unknown names are refused', () => {
    expect(isServiceKeyService('ai-provider')).toBe(true);
    expect(isServiceKeyService('acoustid')).toBe(true);
    expect(isServiceKeyService('opensubtitles')).toBe(true);
    expect(isServiceKeyService('not-a-service')).toBe(false);
  });
  test('pasted keys trim and hint shows only the last four', () => {
    expect(normalizeServiceKeyValue('  sk-live-1234567890abcd\n')).toBe('sk-live-1234567890abcd');
    expect(serviceKeyHint('sk-live-1234567890abcd')).toBe('••••abcd');
  });
  test('short, spaced and oversized keys raise named errors', () => {
    expect(() => normalizeServiceKeyValue('short')).toThrow('too short');
    expect(() => normalizeServiceKeyValue('has a space in it ok')).toThrow('no spaces');
    expect(() => normalizeServiceKeyValue('x'.repeat(600))).toThrow('too long');
  });
});

describe('AI provider config', () => {
  test('presets resolve to their endpoints with the default model kept', () => {
    expect(resolveAiProviderConfig({ provider: 'openrouter', defaultModel: ' a/b ' })).toEqual({
      provider: 'openrouter',
      baseUrl: 'https://openrouter.ai/api/v1',
      defaultModel: 'a/b',
    });
    expect(resolveAiProviderConfig({})).toEqual({
      provider: 'openai',
      baseUrl: 'https://api.openai.com/v1',
      defaultModel: null,
    });
  });
  test('custom https and loopback http endpoints resolve, trailing slash drops', () => {
    expect(
      resolveAiProviderConfig({ provider: 'custom', baseUrl: 'https://llm.example.com/v1/' })
        .baseUrl,
    ).toBe('https://llm.example.com/v1');
    expect(
      resolveAiProviderConfig({ provider: 'custom', baseUrl: 'http://127.0.0.1:11434/v1' }).baseUrl,
    ).toBe('http://127.0.0.1:11434/v1');
  });
  test('plain-http remote, credentialed and missing custom URLs are refused', () => {
    expect(() =>
      resolveAiProviderConfig({ provider: 'custom', baseUrl: 'http://llm.example.com/v1' }),
    ).toThrow('must be https');
    expect(() =>
      resolveAiProviderConfig({ provider: 'custom', baseUrl: 'https://u:p@llm.example.com/v1' }),
    ).toThrow('must not embed credentials');
    expect(() => resolveAiProviderConfig({ provider: 'custom' })).toThrow('needs its base URL');
    expect(() => resolveAiProviderConfig({ provider: 'nope' })).toThrow('Unknown AI provider');
  });
  test('stored record keeps only the fields the provider needs', () => {
    expect(
      aiProviderConfigRecord({
        provider: 'groq',
        baseUrl: 'https://api.groq.com/openai/v1',
        defaultModel: null,
      }),
    ).toEqual({ provider: 'groq' });
    expect(
      aiProviderConfigRecord({
        provider: 'custom',
        baseUrl: 'https://llm.example.com/v1',
        defaultModel: 'm1',
      }),
    ).toEqual({ provider: 'custom', baseUrl: 'https://llm.example.com/v1', defaultModel: 'm1' });
  });
});

describe('AcoustID parsing', () => {
  test('fpcalc json parses to duration and fingerprint', () => {
    expect(parseFpcalcOutput('{"duration": 213.4, "fingerprint": "AQADtE"}')).toEqual({
      durationSec: 213,
      fingerprint: 'AQADtE',
    });
    expect(() => parseFpcalcOutput('not json')).toThrow('unreadable');
    expect(() => parseFpcalcOutput('{"duration": 0, "fingerprint": ""}')).toThrow(
      'could not fingerprint',
    );
  });
  test('lookup results flatten and sort by score', () => {
    const matches = parseAcoustIdResponse({
      status: 'ok',
      results: [
        { id: 'low', score: 0.4, recordings: [] },
        {
          id: 'high',
          score: 0.98,
          recordings: [
            {
              id: 'rec-1',
              title: 'Song',
              duration: 213,
              artists: [{ name: 'Artist' }],
              releasegroups: [{ title: 'Album' }],
            },
          ],
        },
      ],
    });
    expect(matches[0]).toEqual({
      score: 0.98,
      acoustId: 'high',
      recordingId: 'rec-1',
      title: 'Song',
      artists: ['Artist'],
      durationSec: 213,
      releaseGroupTitles: ['Album'],
    });
    expect(matches[1]?.recordingId).toBeNull();
  });
  test('error payloads raise the AcoustID message', () => {
    expect(() =>
      parseAcoustIdResponse({ status: 'error', error: { message: 'invalid API key' } }),
    ).toThrow('invalid API key');
  });
});

describe('GitHub PAT shape', () => {
  test('fine-grained, classic and legacy tokens normalise', () => {
    const fineGrained = `github_pat_${'A1'.repeat(20)}`;
    expect(normalizeGithubPat(`  ${fineGrained}  `)).toBe(fineGrained);
    const classic = `ghp_${'B2'.repeat(18)}`;
    expect(normalizeGithubPat(classic)).toBe(classic);
    expect(normalizeGithubPat('a'.repeat(40))).toBe('a'.repeat(40));
  });
  test('junk raises a named error', () => {
    expect(() => normalizeGithubPat('')).toThrow('Paste your personal access token');
    expect(() => normalizeGithubPat('hello world this is not')).toThrow('no spaces');
    expect(() => normalizeGithubPat('not-a-token-at-all')).toThrow('does not look like');
  });
  test('create URL targets the host with Dockflow scopes', () => {
    const url = githubPatCreateUrl('github.example.com');
    expect(url.startsWith('https://github.example.com/settings/tokens/new?')).toBe(true);
    expect(decodeURIComponent(url)).toContain('repo,read:org,gist,workflow');
  });
});

describe('scrobble service keys (row 11)', () => {
  test('catalogue carries the three scrobble services', () => {
    expect(isServiceKeyService('lastfm')).toBe(true);
    expect(isServiceKeyService('listenbrainz')).toBe(true);
    expect(isServiceKeyService('librefm')).toBe(true);
    expect(isScrobbleService('lastfm')).toBe(true);
    expect(isScrobbleService('acoustid')).toBe(false);
  });
  test('config resolves defaults and keeps explicit instance + opt-out', () => {
    expect(resolveScrobbleConfig('listenbrainz', { username: ' listener ' })).toEqual({
      username: 'listener',
      apiKey: '',
      baseUrl: '',
      enabled: true,
    });
    expect(
      resolveScrobbleConfig('librefm', {
        apiKey: 'key12345',
        baseUrl: 'https://gnufm.example.com/2.0/',
        enabled: false,
      }),
    ).toEqual({
      username: '',
      apiKey: 'key12345',
      baseUrl: 'https://gnufm.example.com/2.0/',
      enabled: false,
    });
    expect(scrobbleConfigRecord(resolveScrobbleConfig('lastfm', { apiKey: 'k1234567' }))).toEqual({
      apiKey: 'k1234567',
    });
  });
  test('audioscrobbler config requires an api key; base URL must be https or loopback', () => {
    expect(() => resolveScrobbleConfig('lastfm', {})).toThrow('needs its API key');
    expect(() =>
      resolveScrobbleConfig('listenbrainz', { baseUrl: 'http://lb.example.com' }),
    ).toThrow('must be https');
    expect(
      resolveScrobbleConfig('listenbrainz', { baseUrl: 'http://127.0.0.1:8100' }).baseUrl,
    ).toBe('http://127.0.0.1:8100');
  });
  test('credential codec round-trips and reads plain tokens', () => {
    const encoded = encodeScrobbleCredential({ sharedSecret: 'secret123', sessionKey: 'sess456' });
    expect(decodeScrobbleCredential(encoded)).toEqual({
      sharedSecret: 'secret123',
      sessionKey: 'sess456',
    });
    expect(decodeScrobbleCredential('plain-token-123')).toEqual({ token: 'plain-token-123' });
    expect(decodeScrobbleCredential('')).toEqual({});
  });
  test('listenbrainz payload carries the listen; blank album is omitted', () => {
    expect(
      buildListenBrainzPayload({ title: 'Song', artist: 'Artist', album: '', timestampSec: 42 }),
    ).toEqual({
      listen_type: 'single',
      payload: [
        {
          listened_at: 42,
          track_metadata: {
            artist_name: 'Artist',
            track_name: 'Song',
            additional_info: { submission_client: 'Dockflow' },
          },
        },
      ],
    });
  });
  test('audioscrobbler params sign with the documented md5 rule', () => {
    const params = buildAudioscrobblerParams(
      { title: 'Song', artist: 'Artist', album: 'Album', timestampSec: 42 },
      'api-key',
      'session-key',
    );
    expect(params).toEqual({
      method: 'track.scrobble',
      api_key: 'api-key',
      sk: 'session-key',
      artist: 'Artist',
      track: 'Song',
      timestamp: '42',
      album: 'Album',
    });
    // md5("albumAlbumapi_keyapi-keyartistArtistmethodtrack.scrobblesksession-keytimestamp42trackSong" + secret)
    const { createHash } = require('node:crypto') as typeof import('node:crypto');
    const expected = createHash('md5')
      .update(
        'albumAlbumapi_keyapi-keyartistArtistmethodtrack.scrobblesksession-keytimestamp42trackSongshared-secret',
      )
      .digest('hex');
    expect(signAudioscrobblerParams({ ...params, format: 'json' }, 'shared-secret')).toBe(expected);
  });
});

describe('OpenSubtitles service key (row 7)', () => {
  test('credential codec round-trips key + password and reads a bare key', () => {
    const encoded = encodeOpenSubtitlesCredential({ apiKey: 'key-123456', password: 'pw' });
    expect(decodeOpenSubtitlesCredential(encoded)).toEqual({
      apiKey: 'key-123456',
      password: 'pw',
    });
    expect(decodeOpenSubtitlesCredential('bare-key-123')).toEqual({ apiKey: 'bare-key-123' });
    expect(decodeOpenSubtitlesCredential('{}')).toEqual({});
    expect(decodeOpenSubtitlesCredential('')).toEqual({});
  });
  test('username config trims, rejects spaces and stores only when set', () => {
    expect(resolveOpenSubtitlesConfig({ username: ' viewer ' })).toEqual({ username: 'viewer' });
    expect(resolveOpenSubtitlesConfig({})).toEqual({ username: '' });
    expect(() => resolveOpenSubtitlesConfig({ username: 'two words' })).toThrow('no spaces');
    expect(openSubtitlesConfigRecord({ username: 'viewer' })).toEqual({ username: 'viewer' });
    expect(openSubtitlesConfigRecord({ username: '' })).toEqual({});
  });
  test('connection test proves login, key-only search and unconfigured states', async () => {
    const calls: string[] = [];
    const okFetch: OpenSubtitlesFetch = async (url) => {
      calls.push(url);
      return {
        status: 200,
        statusText: '',
        headers: [['content-type', 'application/json']],
        body: new TextEncoder().encode(
          url.endsWith('/login') ? '{"token":"session-token"}' : '{"data":[]}',
        ),
        finalUrl: url,
      };
    };
    await expect(
      testOpenSubtitlesConnection(
        { apiKey: 'key-123456', username: 'viewer', password: 'pw' },
        okFetch,
      ),
    ).resolves.toMatchObject({ ok: true, searchReady: true, downloadReady: true });
    expect(calls[0]).toContain('/login');
    await expect(
      testOpenSubtitlesConnection(
        { apiKey: 'key-123456', username: null, password: null },
        okFetch,
      ),
    ).resolves.toMatchObject({ ok: true, searchReady: true, downloadReady: false });
    expect(calls[1]).toContain('/subtitles?');
    await expect(
      testOpenSubtitlesConnection({ apiKey: null, username: null, password: null }, okFetch),
    ).resolves.toMatchObject({ ok: false, searchReady: false, downloadReady: false });
    const rejected: OpenSubtitlesFetch = async (url) => ({
      status: 403,
      statusText: '',
      headers: [['content-type', 'application/json']],
      body: new TextEncoder().encode('{}'),
      finalUrl: url,
    });
    const failed = await testOpenSubtitlesConnection(
      { apiKey: 'key-123456', username: 'viewer', password: 'pw' },
      rejected,
    );
    expect(failed).toEqual({
      ok: false,
      searchReady: false,
      downloadReady: false,
      message: 'OpenSubtitles login failed (403): check the API key, username and password.',
    });
  });
});
