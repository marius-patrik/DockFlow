import { describe, expect, test } from 'bun:test';
import { metadataFetchAllowed } from '../../../packages/client/src/lib/metadata-fetch-allowed';
import { normaliseRating } from '../../../packages/client/src/lib/normalise-rating';
import { ratingLocked } from '../../../packages/client/src/lib/rating-locked';
import { redactStreamUrl } from '../../../packages/client/src/lib/redact-stream-url';
import { redactText } from '../../../packages/client/src/lib/redact-text';
import { streamUrlHasCredentials } from '../../../packages/client/src/lib/stream-url-has-credentials';
import { VIDEO_PRIVACY_CATALOGUE } from '../../../packages/client/src/lib/video-privacy';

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
      [333, 77],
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
    const { isSensitiveQueryKey } = await import(
      '../../../packages/client/src/lib/is-sensitive-query-key'
    );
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
    expect(out).toBe('https://cdn.example/cb#access_token=%E2%80%A2%E2%80%A2%E2%80%A2&state=xyz');
    expect(streamUrlHasCredentials('https://cdn.example/cb#access_token=abc123')).toBe(true);
    expect(streamUrlHasCredentials('https://cdn.example/v#chapter=3')).toBe(false);
  });

  test('duplicate parameters survive redaction', () => {
    const out = redactStreamUrl('https://cdn.example/v?token=a&token=b&quality=hd&quality=sd');
    expect(out).toBe(
      'https://cdn.example/v?token=%E2%80%A2%E2%80%A2%E2%80%A2&token=%E2%80%A2%E2%80%A2%E2%80%A2&quality=hd&quality=sd',
    );
  });

  test('log text: Bearer/Basic and signed params masked, plain params kept', () => {
    const out = redactText(
      'GET https://cdn.example/v?X-Amz-Signature=deadbeef&quality=hd Authorization: Bearer abc.def',
    );
    expect(out).toBe(
      'GET https://cdn.example/v?X-Amz-Signature=•••&quality=hd Authorization: Bearer •••',
    );
    expect(redactText('Authorization: Basic dXNlcjpwYXNz')).toBe('Authorization: Basic •••');
  });
});

describe('video privacy redaction hardening (row 62)', () => {
  test('dotted, compound-key and signed-URL identifier keys are sensitive', async () => {
    const { isSensitiveQueryKey } = await import('../../../packages/client/src/lib/video-privacy');
    for (const key of [
      'api.key',
      'secretKey',
      'streamKey',
      'signing_key',
      'AWSAccessKeyId',
      'GoogleAccessId',
      'Key-Pair-Id',
      'Policy',
    ]) {
      expect(isSensitiveQueryKey(key)).toBe(true);
    }
    for (const key of ['quality', 'monkey', 'keyboard', 'expires', 'channel']) {
      expect(isSensitiveQueryKey(key)).toBe(false);
    }
  });

  test('compound-key and signed-URL identifier values are masked, plain params kept', () => {
    const mask = '%E2%80%A2'.repeat(3);
    expect(
      redactStreamUrl(
        'https://cdn.example/v?secretKey=s1&streamKey=s2&api.key=s3&monkey=banana&quality=hd',
      ),
    ).toBe(
      `https://cdn.example/v?secretKey=${mask}&streamKey=${mask}&api.key=${mask}&monkey=banana&quality=hd`,
    );
    expect(
      redactStreamUrl('https://s3.example/v?AWSAccessKeyId=AKID&Signature=sig&Expires=123'),
    ).toBe(`https://s3.example/v?AWSAccessKeyId=${mask}&Signature=${mask}&Expires=123`);
    expect(streamUrlHasCredentials('https://cdn.example/v?secretKey=s1')).toBe(true);
    expect(streamUrlHasCredentials('https://cdn.example/v?monkey=banana')).toBe(false);
  });

  test('semicolon-joined segments cannot hide a credential', () => {
    const out = redactStreamUrl('https://cdn.example/v?a=1;token=sekret&quality=hd');
    expect(out).toBe('https://cdn.example/v?a=1%3Btoken%3D%E2%80%A2%E2%80%A2%E2%80%A2&quality=hd');
    expect(streamUrlHasCredentials('https://cdn.example/v?a=1;token=sekret')).toBe(true);
    expect(streamUrlHasCredentials('https://cdn.example/cb#a=1;access_token=sekret')).toBe(true);
    expect(streamUrlHasCredentials('https://cdn.example/v?a=1;quality=hd')).toBe(false);
    expect(redactText('GET /v?a=1;token=sekret failed')).toBe(
      'GET /v?a=1;token=\u2022\u2022\u2022 failed',
    );
  });

  test('log text: headers, JSON and form credentials masked, plain fields kept', () => {
    const mask = '\u2022\u2022\u2022';
    expect(redactText('x-api-key: sekret next')).toBe(`x-api-key: ${mask} next`);
    expect(redactText('Authorization: Token sekret')).toBe(`Authorization: ${mask}`);
    expect(redactText('Cookie: session=sekret; theme=dark')).toBe(
      `Cookie: session=${mask}; theme=${mask}`,
    );
    expect(redactText('{"access_token":"sekret","quality":"hd","otp":123456}')).toBe(
      `{"access_token":"${mask}","quality":"hd","otp":${mask}}`,
    );
    expect(redactText('POST /login password=sekret&user=pat')).toBe(
      `POST /login password=${mask}&user=pat`,
    );
    expect(redactText('token: sekret channel: 1 quality: hd')).toBe(
      `token: ${mask} channel: 1 quality: hd`,
    );
    expect(redactText('GET https://cdn.example/v?redirect=/cb?token=sekret&quality=hd')).toBe(
      `GET https://cdn.example/v?redirect=/cb?token=${mask}&quality=hd`,
    );
  });
});
