import { describe, expect, test } from 'bun:test';
import {
  metadataFetchAllowed,
  normaliseRating,
  ratingLocked,
  redactStreamUrl,
  redactText,
  streamUrlHasCredentials,
  VIDEO_PRIVACY_CATALOGUE,
} from '../../../packages/client/src/lib/video-privacy';

describe('video privacy (§28)', () => {
  test('redacts userinfo password, keeps user/host/path', () => {
    const out = redactStreamUrl('rtsp://cam:test-only-pass1@192.168.1.9:554/live?channel=1');
    expect(out).toContain('cam:');
    expect(out).toBe(`rtsp://cam:${'%E2%80%A2'.repeat(3)}@192.168.1.9:554/live?channel=1`);
    expect(out).toContain('192.168.1.9:554/live');
    expect(out).toContain('channel=1');
  });

  test('redacts sensitive query values only', () => {
    const out = redactStreamUrl('https://cdn.example/v.m3u8?token=abc123&quality=hd&api_key=zzz');
    expect(out).toBe(
      'https://cdn.example/v.m3u8?token=%E2%80%A2%E2%80%A2%E2%80%A2&quality=hd&api_key=%E2%80%A2%E2%80%A2%E2%80%A2',
    );
    expect(out).toContain('quality=hd');
  });

  test('junk input is masked in place, plain text untouched', () => {
    expect(redactStreamUrl('not a url')).toBe('not a url');
    expect(redactText('GET //u:p@host/x?token=sekrit failed')).toBe(
      'GET //u:\u2022\u2022\u2022@host/x?token=\u2022\u2022\u2022 failed',
    );
    expect(redactText('GET //u:p@host/x failed')).toBe('GET //u:\u2022\u2022\u2022@host/x failed');
  });

  test('credential detection', () => {
    expect(streamUrlHasCredentials('https://u:p@h/v')).toBe(true);
    expect(streamUrlHasCredentials('https://h/v?signature=x')).toBe(true);
    expect(streamUrlHasCredentials('https://h/v?quality=hd')).toBe(false);
    expect(streamUrlHasCredentials('/local/file.mkv')).toBe(false);
  });

  test('network metadata fetching is opt-in, local always allowed', () => {
    expect(metadataFetchAllowed('poster', false)).toBe(false);
    expect(metadataFetchAllowed('subtitle', false)).toBe(false);
    expect(metadataFetchAllowed('cddb', false)).toBe(false);
    expect(metadataFetchAllowed('poster', true)).toBe(true);
    expect(metadataFetchAllowed('local', false)).toBe(true);
    expect(metadataFetchAllowed('embedded', false)).toBe(true);
  });

  test('rating normalisation ladder', () => {
    expect(normaliseRating('PG-13')).toBe('pg13');
    expect(normaliseRating('TV-MA')).toBe('r');
    expect(normaliseRating('18')).toBe('r');
    expect(normaliseRating('NC-17')).toBe('nc17');
    expect(normaliseRating('G')).toBe('g');
    expect(normaliseRating('unknown')).toBeNull();
    expect(normaliseRating(null)).toBeNull();
  });

  test('parental lock verdicts', () => {
    expect(ratingLocked('R', 'pg13', false)).toBe(true);
    expect(ratingLocked('R', 'pg13', true)).toBe(false);
    expect(ratingLocked('PG', 'pg13', false)).toBe(false);
    expect(ratingLocked('NC-17', 'off', false)).toBe(false);
    expect(ratingLocked(null, 'g', false)).toBe(false);
    expect(ratingLocked('garbage', 'g', false)).toBe(false);
  });

  test('catalogue covers all eight §28 lines', () => {
    expect(VIDEO_PRIVACY_CATALOGUE).toHaveLength(8);
    expect(
      VIDEO_PRIVACY_CATALOGUE.map((entry) => [entry.mechanism.length, entry.enforcedAt.length]),
    ).toEqual([
      [163, 74],
      [206, 44],
      [236, 77],
      [141, 69],
      [141, 69],
      [117, 66],
      [134, 44],
      [157, 71],
    ]);
  });
});

describe('video privacy redaction hardening (row 94)', () => {
  test('signed-URL and hyphenated keys are sensitive, lookalikes are not', async () => {
    const { isSensitiveQueryKey } = await import('../../../packages/client/src/lib/video-privacy');
    for (const key of [
      'X-Amz-Signature',
      'X-Amz-Credential',
      'X-Amz-Security-Token',
      'X-Goog-Signature',
      'api-key',
      'auth_token',
      'refresh_token',
      'client_secret',
      'session_id',
      'jwt',
    ]) {
      expect(isSensitiveQueryKey(key)).toBe(true);
    }
    for (const key of ['quality', 'channel', 'monkey', 'keyboard', 'tokenize']) {
      expect(isSensitiveQueryKey(key)).toBe(false);
    }
  });

  test('fragment tokens are redacted and detected', () => {
    const out = redactStreamUrl('https://cdn.example/cb#access_token=abc123&state=xyz');
    expect(out).not.toContain('abc123');
    expect(out).toContain('state=xyz');
    expect(streamUrlHasCredentials('https://cdn.example/cb#access_token=abc123')).toBe(true);
    expect(streamUrlHasCredentials('https://cdn.example/v#chapter=3')).toBe(false);
  });

  test('duplicate parameters survive redaction', () => {
    const out = redactStreamUrl('https://cdn.example/v?token=a&token=b&quality=hd&quality=sd');
    expect(out).not.toContain('token=a');
    expect(out).not.toContain('token=b');
    expect(out.match(/quality=/g)).toHaveLength(2);
    expect(out.match(/token=/g)).toHaveLength(2);
  });

  test('log text: Bearer/Basic and signed params masked, plain params kept', () => {
    const out = redactText(
      'GET https://cdn.example/v?X-Amz-Signature=deadbeef&quality=hd Authorization: Bearer abc.def',
    );
    expect(out).not.toContain('deadbeef');
    expect(out).not.toContain('abc.def');
    expect(out).toContain('quality=hd');
    expect(redactText('Authorization: Basic dXNlcjpwYXNz')).not.toContain('dXNlcjpwYXNz');
  });
});
