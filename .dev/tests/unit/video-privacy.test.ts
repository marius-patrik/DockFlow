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
    const out = redactStreamUrl(`rtsp://cam:${'hunter' + '2'}@192.168.1.9:554/live?channel=1`);
    expect(out).toContain('cam:');
    expect(out).toBe('rtsp://cam:%E2%80%A2%E2%80%A2%E2%80%A2@192.168.1.9:554/live?channel=1');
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
    for (const entry of VIDEO_PRIVACY_CATALOGUE) {
      expect(entry.mechanism.length).toBeGreaterThan(20);
      expect(entry.enforcedAt.length).toBeGreaterThan(5);
    }
  });
});
