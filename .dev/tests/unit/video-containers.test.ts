import { describe, expect, test } from 'bun:test';
import { animatedImagePlan } from '../../../packages/client/src/lib/animated-image-plan';
import { classifyContainer } from '../../../packages/client/src/lib/classify-container';
import { containerPlan } from '../../../packages/client/src/lib/container-plan';
import { containersCatalogue } from '../../../packages/client/src/lib/containers-catalogue';
import { extensionOf } from '../../../packages/client/src/lib/extension-of';
import { imageSequencePlan } from '../../../packages/client/src/lib/image-sequence-plan';
import { VIDEO_CONTAINERS } from '../../../packages/client/src/lib/video-containers';

describe('video containers (slice 37, §2)', () => {
  test('catalogue covers every §2 family and extension', () => {
    const { total, playable, partial, statusOnly, extensions } = containersCatalogue();
    expect(total).toBe(23);
    expect(playable + partial + statusOnly).toBe(total);
    expect(statusOnly).toBe(3);
    for (const ext of [
      'mp4',
      'm4v',
      'mov',
      'mkv',
      'mka',
      'mks',
      'webm',
      'avi',
      'ts',
      'm2ts',
      'mts',
      'mpg',
      'vob',
      'flv',
      'f4v',
      'swf',
      'wmv',
      'asf',
      'wtv',
      'dvr-ms',
      'ogg',
      'ogv',
      'ogx',
      'ogm',
      'rm',
      'rmvb',
      '3gp',
      '3g2',
      'gxf',
      'mxf',
      'dv',
      'h264',
      'hevc',
      'av1',
      'gif',
      'webp',
      'apng',
      'png',
      'jpg',
      'tiff',
      'mp3',
      'flac',
      'm3u',
      'm3u8',
      'pls',
      'xspf',
      'asx',
      'wpl',
      'cue',
      'mpd',
      'ismv',
      'torrent',
      'zip',
      'rar',
      '7z',
      'iso',
    ])
      expect(extensions).toContain(ext);
    const ids = VIDEO_CONTAINERS.map((container) => container.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test('extension classification, query strings and case', () => {
    expect(extensionOf('https://x.test/A.MKV?token=1')).toBe('mkv');
    expect(classifyContainer({ name: 'movie.webm' }).entry?.id).toBe('webm');
    expect(classifyContainer({ name: 'list.m3u' }).entry?.id).toBe('playlist');
    expect(classifyContainer({ name: 'live.m3u8' }).entry?.id).toBe('hls');
    expect(classifyContainer({ name: 'manifest.mpd' }).entry?.id).toBe('dash');
    expect(classifyContainer({ name: 'no-extension' }).matchedBy).toBe('unknown');
  });

  test('ffprobe sniffing wins over extension', () => {
    const misnamed = classifyContainer({ name: 'movie.mp4', probeFormat: 'matroska,webm' });
    expect(misnamed.entry?.id).toBe('matroska');
    expect(misnamed.sniffWins).toBe(true);
    expect(misnamed.matchedBy).toBe('probe');
    const unknown = classifyContainer({ name: 'movie.bin', probeFormat: 'mpegts' });
    expect(unknown.entry?.id).toBe('mpeg-ts');
    expect(unknown.sniffWins).toBe(false);
  });

  test('probe ambiguities disambiguate by extension only where documented', () => {
    expect(classifyContainer({ name: 'clip.webm', probeFormat: 'matroska,webm' }).entry?.id).toBe(
      'webm',
    );
    expect(classifyContainer({ name: 'clip.mkv', probeFormat: 'matroska,webm' }).entry?.id).toBe(
      'matroska',
    );
    const family = 'mov,mp4,m4a,3gp,3g2,mj2';
    expect(classifyContainer({ name: 'clip.mp4', probeFormat: family }).entry?.id).toBe('iso-bmff');
    expect(classifyContainer({ name: 'clip.3gp', probeFormat: family }).entry?.id).toBe(
      'broadcast',
    );
  });

  test('status-only families state status and workaround', () => {
    for (const name of ['movie.swf', 'stream.ismv', 'movie.torrent'])
      expect(containerPlan({ name }).action).toBe('status');
    const magnet = classifyContainer({ name: 'magnet:?xt=urn:btih:abc' });
    expect(magnet.entry?.id).toBe('torrent');
    expect(magnet.matchedBy).toBe('scheme');
    expect(containerPlan({ name: 'magnet:?xt=urn:btih:abc' }).reason).toContain('download');
  });

  test('plan actions per kind', () => {
    expect(containerPlan({ name: 'a.mp4', clientDirect: true }).action).toBe('direct');
    expect(containerPlan({ name: 'a.mkv' }).action).toBe('remux');
    expect(containerPlan({ name: 'a.flac' }).action).toBe('audio-only');
    expect(containerPlan({ name: 'a.mkv', hasVideo: false, hasAudio: true }).action).toBe(
      'audio-only',
    );
    expect(containerPlan({ name: 'a.m3u' }).action).toBe('playlist');
    expect(containerPlan({ name: 'a.m3u8' }).action).toBe('adaptive');
    expect(containerPlan({ name: 'a.zip' }).action).toBe('extract');
    expect(containerPlan({ name: 'a.iso' }).action).toBe('disc');
    expect(containerPlan({ name: 'a.gif' }).action).toBe('transcode');
    expect(containerPlan({ name: 'a.bin' }).action).toBe('probe');
  });

  test('repairs and warnings: moov-at-end, broken AVI index, raw, encrypted', () => {
    const moov = containerPlan({ name: 'a.mp4', clientDirect: true, moovAtEnd: true });
    expect(moov.action).toBe('remux');
    expect(moov.repairs.join(' ')).toContain('faststart');
    expect(containerPlan({ name: 'a.avi', indexBroken: true }).repairs.join(' ')).toContain(
      'index',
    );
    expect(containerPlan({ name: 'a.h264' }).warnings.join(' ')).toContain('frame rate');
    expect(containerPlan({ name: 'a.mkv', encrypted: true }).warnings.join(' ')).toContain(
      'password',
    );
    expect(containerPlan({ name: 'a.mp4', fragmented: true }).warnings.join(' ')).toContain(
      'Fragmented',
    );
  });

  test('image sequence plan: pattern, gaps, duplicates, fps clamp', () => {
    const plan = imageSequencePlan(
      ['frame_0003.png', 'frame_0001.png', 'frame_0002.png', 'frame_0002.png', 'frame_0005.png'],
      10,
    );
    expect(plan.ok).toBe(true);
    expect(plan.pattern).toBe('frame_%04d.png');
    expect(plan.startNumber).toBe(1);
    expect(plan.frameCount).toBe(4);
    expect(plan.gaps).toEqual([4]);
    expect(plan.duplicates).toEqual([2]);
    expect(plan.durationSec).toBe(0.4);
    expect(imageSequencePlan(['a1.png', 'a2.png'], 999).fps).toBe(120);
    expect(imageSequencePlan(['a1.png']).ok).toBe(false);
    expect(imageSequencePlan(['a1.png', 'b2.png']).ok).toBe(false);
    expect(imageSequencePlan(['a1.png', 'a2.jpg']).ok).toBe(false);
  });

  test('animated image plan loops and frame-steps', () => {
    expect(animatedImagePlan('cat.gif')).toMatchObject({
      animated: true,
      format: 'gif',
      loopsForever: true,
      frameStep: true,
    });
    expect(animatedImagePlan('cat.webp', 3).loopsForever).toBe(false);
    expect(animatedImagePlan('movie.mp4').animated).toBe(false);
  });
});
