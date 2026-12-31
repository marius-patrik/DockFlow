import { describe, expect, test } from 'bun:test';
import { evaluateProfileDefaults } from '../../../packages/client/src/lib/evaluate-profile-defaults';
import { hdrAnalysis } from '../../../packages/client/src/lib/hdr-analysis';
import { multiViewLayout } from '../../../packages/client/src/lib/multi-view-layout';
import { phoneRemotePairing } from '../../../packages/client/src/lib/phone-remote-pairing';
import { releaseCalendar } from '../../../packages/client/src/lib/release-calendar';
import { smartDownloadPlan } from '../../../packages/client/src/lib/smart-download-plan';
import { theatrePlan } from '../../../packages/client/src/lib/theatre-plan';
import { validateRemoteCommand } from '../../../packages/client/src/lib/validate-remote-command';

describe('video and-more (§32)', () => {
  test('multi-view grid + audio focus', () => {
    const g = multiViewLayout(['a', 'b', 'c'], 1);
    expect(g.ok).toBe(true);
    if (g.ok) {
      expect(g.cells).toHaveLength(3);
      expect(g.cells[1]?.audioFocus).toBe(true);
      expect(g.cells[0]?.muted).toBe(true);
      expect(g.cells[2]?.row).toBe(1);
    }
    expect(multiViewLayout(['only']).ok).toBe(false);
    expect(multiViewLayout(['a', 'b', 'c', 'd', 'e']).cells).toHaveLength(4);
  });
  test('theatre rail only when wide + queue', () => {
    expect(theatrePlan(1600, 3).rail).toBe(true);
    expect(theatrePlan(800, 3).rail).toBe(false);
    expect(theatrePlan(1600, 0).reason).toContain('empty');
  });
  test('profile defaults refusals', () => {
    const kids = { name: 'kids', ratingsCap: 'PG', allowSout: false, maxVolume: 0.6 };
    expect(evaluateProfileDefaults(kids, { kind: 'play', rating: 'R' }).allowed).toBe(false);
    expect(evaluateProfileDefaults(kids, { kind: 'sout' }).allowed).toBe(false);
    expect(
      evaluateProfileDefaults(kids, { kind: 'play', rating: 'G', volume: 1 }).effectiveVolume,
    ).toBe(0.6);
  });
  test('release calendar buckets', () => {
    const now = Date.parse('2026-12-27T12:00:00Z');
    const cal = releaseCalendar(
      [
        { show: 'A', season: 1, episode: 1, airDate: '2026-12-20' },
        { show: 'A', season: 1, episode: 2, airDate: '2026-12-27' },
        { show: 'B', season: 2, episode: 1, airDate: '2027-01-03' },
        { show: 'bad', season: 1, episode: 1, airDate: 'nope' },
      ],
      now,
    );
    expect(cal.overdue).toHaveLength(1);
    expect(cal.today).toHaveLength(1);
    expect(cal.upcoming).toHaveLength(1);
    expect(cal.nextByShow).toHaveLength(2);
  });
  test('hdr + smart download + remote', () => {
    expect(hdrAnalysis({ maxCll: 4000, transfer: 'pq' }).format).toBe('HDR10');
    expect(hdrAnalysis({}).format).toBe('SDR/unknown');
    const plan = smartDownloadPlan({
      durationSec: 3600,
      sourceHeight: 2160,
      sourceBitrateKbps: 20000,
      sourceCodec: 'hevc',
      device: { maxHeight: 1080, maxBitrateKbps: 8000, codecs: ['h264'] },
    });
    expect(plan.action).toBe('transcode');
    expect(plan.height).toBe(1080);
    const pair = phoneRemotePairing(1000, 'x');
    expect(pair.code).toHaveLength(6);
    expect(validateRemoteCommand('play', pair.expiresAt, 2000).ok).toBe(true);
    expect(validateRemoteCommand('rm', pair.expiresAt, 2000).ok).toBe(false);
    expect(validateRemoteCommand('play', pair.expiresAt, pair.expiresAt + 1).ok).toBe(false);
  });
});
