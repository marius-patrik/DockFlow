import { describe, expect, test } from 'bun:test';
import cs from '../../../packages/client/src/i18n/cs';
import en from '../../../packages/client/src/i18n/en';
import sk from '../../../packages/client/src/i18n/sk';
import type {
  UpstreamFetchOptions,
  UpstreamFetchResult,
} from '../../../packages/server/src/fetch-upstream';
import { downloadOpenSubtitles } from '../../../packages/server/src/opensubtitles/download-opensubtitles';
import {
  OpenSubtitlesAccountRequiredError,
  type OpenSubtitlesFetch,
  OpenSubtitlesNotConfiguredError,
  OpenSubtitlesProviderError,
} from '../../../packages/server/src/opensubtitles/provider-request';
import { searchOpenSubtitles } from '../../../packages/server/src/opensubtitles/search-opensubtitles';

/**
 * PLAN 64: the Video subtitle path consumes the account's own
 * Keychain OpenSubtitles key. These tests drive the real
 * search/download API with a mocked provider boundary
 * (`fetchUpstream` shape) — no real key, no network.
 */

interface RecordedCall {
  url: string;
  options: UpstreamFetchOptions;
}

function mockProvider(
  handler: (url: string, options: UpstreamFetchOptions) => { status: number; body: string },
): { calls: RecordedCall[]; fetchFn: OpenSubtitlesFetch } {
  const calls: RecordedCall[] = [];
  const fetchFn: OpenSubtitlesFetch = async (url, options = {}) => {
    calls.push({ url, options });
    const { status, body } = handler(url, options);
    const result: UpstreamFetchResult = {
      status,
      statusText: '',
      headers: [['content-type', 'application/json']],
      body: new TextEncoder().encode(body),
      finalUrl: url,
    };
    return result;
  };
  return { calls, fetchFn };
}

function header(call: RecordedCall, name: string): string | undefined {
  return call.options.headers?.find(([key]) => key.toLowerCase() === name)?.[1];
}

const full = { apiKey: 'test-key-123456', username: 'viewer', password: 'test-pass' };

describe('OpenSubtitles provider wiring (PLAN 64)', () => {
  test('search sends the account key and ranks hash/language matches first', async () => {
    const { calls, fetchFn } = mockProvider(() => ({
      status: 200,
      body: JSON.stringify({
        data: [
          {
            attributes: {
              language: 'en',
              release: 'Movie.2024.1080p',
              download_count: 99999,
              ratings: 10,
              files: [{ file_id: 11 }],
            },
          },
          {
            attributes: {
              language: 'cs',
              release: 'Movie.2024',
              download_count: 3,
              ratings: 5,
              moviehash_match: true,
              files: [{ file_id: 22 }],
            },
          },
          { attributes: { language: 'cs', release: 'no file', files: [] } },
        ],
      }),
    }));
    const results = await searchOpenSubtitles(
      full,
      { query: 'Movie', hash: '0123456789abcdef', languages: ['CS', 'en-US'], preferSdh: false },
      fetchFn,
    );
    expect(results.map((result) => result.fileId)).toEqual([22, 11]);
    expect(results[0]).toEqual({
      fileId: 22,
      language: 'cs',
      release: 'Movie.2024',
      downloads: 3,
      rating: 5,
      hearingImpaired: false,
      foreignPartsOnly: false,
      hashMatch: true,
    });
    expect(calls).toHaveLength(1);
    const call = calls[0] as RecordedCall;
    const url = new URL(call.url);
    expect(url.origin + url.pathname).toBe('https://api.opensubtitles.com/api/v1/subtitles');
    expect(url.searchParams.get('query')).toBe('Movie');
    expect(url.searchParams.get('moviehash')).toBe('0123456789abcdef');
    expect(url.searchParams.get('languages')).toBe('cs,en');
    expect(header(call, 'api-key')).toBe('test-key-123456');
    expect(call.options.maxBytes).toBeGreaterThan(0);
  });

  test('search without a saved key fails closed before any provider call', async () => {
    const { calls, fetchFn } = mockProvider(() => ({ status: 200, body: '{}' }));
    const attempt = searchOpenSubtitles(
      { apiKey: null, username: null, password: null },
      { query: 'Movie', hash: null, languages: [], preferSdh: false },
      fetchFn,
    );
    await expect(attempt).rejects.toBeInstanceOf(OpenSubtitlesNotConfiguredError);
    await expect(attempt).rejects.toThrow('add your own OpenSubtitles API key in Keychain');
    expect(calls).toEqual([]);
  });

  test('search names rate-limit and rejected-key answers honestly', async () => {
    const rateLimited = mockProvider(() => ({ status: 429, body: '{}' }));
    const limited = searchOpenSubtitles(
      full,
      { query: 'Movie', hash: null, languages: [], preferSdh: false },
      rateLimited.fetchFn,
    );
    await expect(limited).rejects.toBeInstanceOf(OpenSubtitlesProviderError);
    await expect(limited).rejects.toThrow('rate-limited (429)');
    const rejected = mockProvider(() => ({ status: 401, body: '{}' }));
    await expect(
      searchOpenSubtitles(
        full,
        { query: 'Movie', hash: null, languages: [], preferSdh: false },
        rejected.fetchFn,
      ),
    ).rejects.toThrow('rejected (401)');
  });

  test('download logs in with the account, then fetches the signed link key-free', async () => {
    const srt = '1\n00:00:01,000 --> 00:00:02,000\nAhoj\n';
    const { calls, fetchFn } = mockProvider((url) => {
      if (url.endsWith('/login'))
        return { status: 200, body: JSON.stringify({ token: 'session-token' }) };
      if (url.endsWith('/download'))
        return {
          status: 200,
          body: JSON.stringify({
            link: 'https://dl.opensubtitles.example/movie.srt',
            file_name: 'movie.srt',
          }),
        };
      return { status: 200, body: srt };
    });
    const downloaded = await downloadOpenSubtitles(full, 22, fetchFn);
    expect(new TextDecoder().decode(downloaded.bytes)).toBe(srt);
    expect(downloaded.fileName).toBe('movie.srt');
    expect(calls.map((call) => call.url)).toEqual([
      'https://api.opensubtitles.com/api/v1/login',
      'https://api.opensubtitles.com/api/v1/download',
      'https://dl.opensubtitles.example/movie.srt',
    ]);
    const [login, download, file] = calls as [RecordedCall, RecordedCall, RecordedCall];
    expect(header(login, 'api-key')).toBe('test-key-123456');
    expect(JSON.parse(new TextDecoder().decode(login.options.body as Uint8Array))).toEqual({
      username: 'viewer',
      password: 'test-pass',
    });
    expect(header(download, 'api-key')).toBe('test-key-123456');
    expect(header(download, 'authorization')).toBe('Bearer session-token');
    expect(JSON.parse(new TextDecoder().decode(download.options.body as Uint8Array))).toEqual({
      file_id: 22,
    });
    // The signed file link carries no credentials to the file host.
    expect(file.options.headers).toBeUndefined();
    expect(file.options.maxBytes).toBe(8 * 1024 * 1024);
  });

  test('download fails closed on each missing piece, naming it', async () => {
    const noKey = mockProvider(() => ({ status: 200, body: '{}' }));
    await expect(
      downloadOpenSubtitles(
        { apiKey: null, username: 'viewer', password: 'test-pass' },
        22,
        noKey.fetchFn,
      ),
    ).rejects.toBeInstanceOf(OpenSubtitlesNotConfiguredError);
    expect(noKey.calls).toEqual([]);

    const keyOnly = mockProvider(() => ({ status: 200, body: '{}' }));
    await expect(
      downloadOpenSubtitles(
        { apiKey: 'test-key-123456', username: null, password: null },
        22,
        keyOnly.fetchFn,
      ),
    ).rejects.toBeInstanceOf(OpenSubtitlesAccountRequiredError);
    expect(keyOnly.calls).toEqual([]);
  });

  test('download stops when login returns no session token', async () => {
    const { calls, fetchFn } = mockProvider(() => ({ status: 200, body: '{}' }));
    await expect(downloadOpenSubtitles(full, 22, fetchFn)).rejects.toThrow('no session token');
    expect(calls.map((call) => call.url)).toEqual(['https://api.opensubtitles.com/api/v1/login']);
  });

  test('download refuses a non-https file link', async () => {
    const { calls, fetchFn } = mockProvider((url) =>
      url.endsWith('/login')
        ? { status: 200, body: JSON.stringify({ token: 'session-token' }) }
        : { status: 200, body: JSON.stringify({ link: 'http://example.invalid/movie.srt' }) },
    );
    await expect(downloadOpenSubtitles(full, 22, fetchFn)).rejects.toThrow('no download link');
    expect(calls).toHaveLength(2);
  });
});

describe('subtitle provider copy resolves in EN/CS/SK (PLAN 64)', () => {
  const keys = [
    'providerChecking',
    'providerSourceUser',
    'providerReadyDownload',
    'providerReadySearch',
    'providerNotConfigured',
    'providerApiKey',
    'providerUsername',
    'providerPassword',
    'providerSave',
    'providerClear',
    'providerSaved',
    'providerCleared',
    'providerHint',
  ] as const;
  const privacy = (locale: unknown) =>
    (locale as { video: { privacy: Record<string, unknown> } }).video.privacy;

  test('every provider string the Video surface asks for exists in all three locales', () => {
    for (const locale of [en, cs, sk])
      for (const key of keys) {
        const value = privacy(locale)[key];
        expect(typeof value).toBe('string');
        expect((value as string).length).toBeGreaterThan(0);
      }
  });

  test('the not-configured state is translated, not the English fallback', () => {
    expect(privacy(cs).providerNotConfigured).toContain('není nastaven');
    expect(privacy(sk).providerNotConfigured).toContain('nie je nastavený');
    expect(privacy(en).providerNotConfigured).toContain('not configured');
  });
});
