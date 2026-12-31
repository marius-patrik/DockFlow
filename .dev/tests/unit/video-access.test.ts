import { describe, expect, test } from 'bun:test';
import { accessSummary } from '../../../packages/client/src/lib/access-summary';
import { classifyAccess } from '../../../packages/client/src/lib/classify-access';
import { mapAccessError } from '../../../packages/client/src/lib/map-access-error';
import { searchAccessModules } from '../../../packages/client/src/lib/search-access-modules';
import { ACCESS_MODULES } from '../../../packages/client/src/lib/video-access';

describe('video access modules (§36)', () => {
  test('catalogue covers every named module with honest status', () => {
    const ids = ACCESS_MODULES.map((m) => m.id);
    for (const id of [
      'file',
      'http',
      'ftp',
      'sftp',
      'smb',
      'nfs',
      'webdav',
      'rtsp',
      'srt',
      'hls',
      'dash',
      'dvd',
      'bluray',
      'v4l2',
      'dshow',
      'avfoundation',
      'screen',
      'pulse',
      'alsa',
      'wasapi',
      'upnp',
      'bonjour',
      'archive',
      'iso',
    ]) {
      expect(ids).toContain(id);
    }
    const summary = accessSummary();
    expect(summary.ready + summary.partial + summary.host + summary['status-only']).toBe(
      ACCESS_MODULES.length,
    );
    expect(ACCESS_MODULES.find((m) => m.id === 'smb')?.status).toBe('host');
  });

  test('classifies schemes, extensions and adaptive manifests', () => {
    expect(classifyAccess('rtsp://cam.local/stream').module?.id).toBe('rtsp');
    expect(classifyAccess('https://x.test/live.m3u8').module?.id).toBe('hls');
    expect(classifyAccess('https://x.test/manifest.mpd').module?.id).toBe('dash');
    expect(classifyAccess('/media/movie.zip').module?.id).toBe('archive');
    expect(classifyAccess('/media/disc.iso').module?.id).toBe('iso');
    expect(classifyAccess('/media/movie.mkv').module?.id).toBe('file');
    expect(classifyAccess('smb://nas/share/film.mkv').playable).toBe(false);
    expect(classifyAccess('gopher://old.test/x').module).toBeNull();
    expect(classifyAccess('').playable).toBe(false);
  });

  test('credentials are stripped from display', () => {
    const result = classifyAccess('https://user:secret@x.test/v.mp4');
    expect(result.hasCredentials).toBe(true);
    expect(result.displayUrl).toBe('https://x.test/v.mp4');
  });

  test('signed/token parameters are stripped from displayUrl (row 62)', () => {
    const signed = classifyAccess('https://h/live.m3u8?token=abc&v=2#access_token=q');
    expect(signed.hasCredentials).toBe(true);
    expect(signed.displayUrl).toBe('https://h/live.m3u8?v=2');
    expect(signed.module?.id).toBe('hls');
    const clean = classifyAccess('https://h/v.mp4?quality=hd');
    expect(clean.hasCredentials).toBe(false);
    expect(clean.displayUrl).toBe('https://h/v.mp4?quality=hd');
  });

  test('errors map to human messages with actions', () => {
    expect(mapAccessError('HTTP 401 Unauthorized').actions).toContain('credentials');
    expect(mapAccessError('connect ETIMEDOUT').code).toBe('timeout');
    expect(mapAccessError('404 Not Found').actions).toEqual(['edit-url']);
    expect(mapAccessError('something odd').actions).toContain('retry');
  });

  test('search filters by kind and status', () => {
    expect(searchAccessModules('capture').map((m) => m.id)).toEqual([
      'v4l2',
      'dshow',
      'avfoundation',
      'screen',
      'pulse',
      'alsa',
      'wasapi',
    ]);
    expect(searchAccessModules('status-only').every((m) => m.status === 'status-only')).toBe(true);
    expect(searchAccessModules('')).toBe(ACCESS_MODULES);
  });
});
