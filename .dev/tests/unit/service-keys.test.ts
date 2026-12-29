import { describe, expect, test } from 'bun:test';
import { githubPatCreateUrl } from '../../../packages/client/src/lib/github-pat/github-pat-create-url';
import { normalizeGithubPat } from '../../../packages/client/src/lib/github-pat/normalize-github-pat';
import { aiProviderConfigRecord } from '../../../packages/client/src/lib/service-keys/ai-provider-config-record';
import { normalizeServiceKeyValue } from '../../../packages/client/src/lib/service-keys/normalize-service-key-value';
import { parseAcoustIdResponse } from '../../../packages/client/src/lib/service-keys/parse-acoustid-response';
import { parseFpcalcOutput } from '../../../packages/client/src/lib/service-keys/parse-fpcalc-output';
import { resolveAiProviderConfig } from '../../../packages/client/src/lib/service-keys/resolve-ai-provider-config';
import { serviceKeyHint } from '../../../packages/client/src/lib/service-keys/service-key-hint';
import { isServiceKeyService } from '../../../packages/client/src/lib/service-keys/service-key-types';

describe('service key catalogue', () => {
  test('known services resolve, unknown names are refused', () => {
    expect(isServiceKeyService('ai-provider')).toBe(true);
    expect(isServiceKeyService('acoustid')).toBe(true);
    expect(isServiceKeyService('opensubtitles')).toBe(false);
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
