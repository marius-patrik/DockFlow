import { describe, expect, test } from 'bun:test';
import { buildAutomationEvent } from '../../../packages/client/src/lib/build-automation-event';
import { parseSmartPlaylistRequest } from '../../../packages/client/src/lib/parse-smart-playlist-request';
import { summariseNowPlaying } from '../../../packages/client/src/lib/summarise-now-playing';
import { validateWebhookUrl } from '../../../packages/client/src/lib/validate-webhook-url';
import { classifyTool } from '../../../packages/server/src/mcp/classify-tool';

describe('parseSmartPlaylistRequest', () => {
  test('english focus request with limit', () => {
    const parsed = parseSmartPlaylistRequest('25 calm focus tracks, lossless');
    expect(parsed.rules.limit).toBe(25);
    expect(parsed.rules.rules).toContainEqual({ field: 'energy', operator: 'atMost', value: 0.4 });
    expect(parsed.rules.rules).toContainEqual({ field: 'lossless', operator: 'is', value: true });
    expect(parsed.explanations.length).toBe(5);
  });

  test('forgotten favourites in Slovak', () => {
    const parsed = parseSmartPlaylistRequest('obľúbené skladby, nehrané za posledných 90 dní');
    expect(parsed.rules.rules).toContainEqual({ field: 'favourite', operator: 'is', value: true });
    expect(parsed.rules.rules).toContainEqual({
      field: 'lastPlayedDays',
      operator: 'notWithinDays',
      value: 90,
    });
  });

  test('genre, decade, bpm range and artist', () => {
    const parsed = parseSmartPlaylistRequest('1990s rock by "Metallica", bpm between 100 and 140');
    expect(parsed.rules.rules).toContainEqual({
      field: 'genre',
      operator: 'contains',
      value: 'rock',
    });
    expect(parsed.rules.rules).toContainEqual({ field: 'year', operator: 'atLeast', value: 1990 });
    expect(parsed.rules.rules).toContainEqual({ field: 'year', operator: 'atMost', value: 1999 });
    expect(parsed.rules.rules).toContainEqual({
      field: 'artist',
      operator: 'contains',
      value: 'Metallica',
    });
    expect(parsed.rules.rules).toContainEqual({ field: 'bpm', operator: 'atLeast', value: 100 });
    expect(parsed.rules.rules).toContainEqual({ field: 'bpm', operator: 'atMost', value: 140 });
  });

  test('most played, never played, rating and duration', () => {
    const top = parseSmartPlaylistRequest('top 20 most played');
    expect(top.rules.limit).toBe(20);
    expect(top.rules.limitBy).toBe('mostPlayed');
    const fresh = parseSmartPlaylistRequest('never played, rating at least 4, under 4 minutes');
    expect(fresh.rules.rules).toContainEqual({
      field: 'lastPlayedDays',
      operator: 'never',
      value: 0,
    });
    expect(fresh.rules.rules).toContainEqual({ field: 'rating', operator: 'atLeast', value: 4 });
    expect(fresh.rules.rules).toContainEqual({
      field: 'durationMinutes',
      operator: 'lessThan',
      value: 4,
    });
  });

  test('unrecognised text still returns a valid request', () => {
    const parsed = parseSmartPlaylistRequest('something nice please');
    expect(parsed.rules.rules).toEqual([]);
    expect(parsed.name).toBe('Something nice please');
  });
});

describe('webhook validation and events', () => {
  test('allows https and LAN http, refuses credentials and metadata', () => {
    expect(validateWebhookUrl('https://example.com/hook').ok).toBe(true);
    expect(validateWebhookUrl('http://192.168.1.10:8123/api/webhook/x').ok).toBe(true);
    expect(validateWebhookUrl('https://user:pass@example.com/hook').ok).toBe(false);
    expect(validateWebhookUrl('http://169.254.169.254/latest/meta-data').ok).toBe(false);
    expect(validateWebhookUrl('ftp://example.com/hook').ok).toBe(false);
    expect(validateWebhookUrl('not a url').ok).toBe(false);
  });

  test('event envelope is versioned by type and timestamped', () => {
    const event = buildAutomationEvent('track.change', { title: 'X' }, 'evt-1', new Date(0));
    expect(event).toEqual({
      id: 'evt-1',
      type: 'track.change',
      createdAt: '1970-01-01T00:00:00.000Z',
      data: { title: 'X' },
    });
  });
});

describe('summariseNowPlaying', () => {
  test('queue current item plus freshest device', () => {
    const summary = summariseNowPlaying(
      {
        items: [{ trackId: 7, title: 'Co Ty Oči??', artist: 'Yzomandias' }],
        currentIndex: 0,
        contextLabel: 'Queue',
        shuffle: true,
        repeat: 'all',
      },
      [
        {
          deviceId: 'dev-1',
          name: 'Mac',
          online: true,
          lastSeenMs: 100,
          state: { playing: true, positionSec: 42, durationSec: 180, volume: 0.5 },
        },
      ],
    );
    expect(summary.current?.title).toBe('Co Ty Oči??');
    expect(summary.playing).toBe(true);
    expect(summary.positionSec).toBe(42);
    expect(summary.devicesOnline).toBe(1);
  });

  test('empty state is explicit', () => {
    const summary = summariseNowPlaying(null, []);
    expect(summary.current).toBeNull();
    expect(summary.playing).toBe(false);
    expect(summary.device).toBeNull();
  });
});

describe('MCP confirmation gating for music', () => {
  test('destructive music ops are gated, reads and writes are not', () => {
    expect(classifyTool('music.deletePlaylist', 'mutation')).toBe('gated');
    expect(classifyTool('music.removeFromLibrary', 'mutation')).toBe('gated');
    expect(classifyTool('music.updateTrackMetadata', 'mutation')).toBe('gated');
    expect(classifyTool('music.setPlaylistTracks', 'mutation')).toBe('gated');
    expect(classifyTool('music.createAutomationHook', 'mutation')).toBe('gated');
    expect(classifyTool('music.nowPlaying', 'query')).toBe('read');
    expect(classifyTool('music.playTracks', 'mutation')).toBe('write');
    expect(classifyTool('music.createPlaylist', 'mutation')).toBe('write');
  });
});
