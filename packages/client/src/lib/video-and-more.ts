/**
 * Video slice 35 (parity §32): And-More depth engine. Pure, junk-tolerant
 * decisions for multi-view, theatre mode, per-profile defaults, release
 * calendar, HDR analysis, smart-download and phone-remote pairing.
 * Profile defaults are data evaluated here — no profile special cases.
 */

const clamp = (v: number, lo: number, hi: number) =>
  Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo;

export interface MultiViewCell {
  index: number;
  source: string;
  row: number;
  col: number;
  audioFocus: boolean;
  muted: boolean;
}

export function multiViewLayout(sources: string[], focusIndex = 0) {
  const clean = (Array.isArray(sources) ? sources : [])
    .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
    .slice(0, 4);
  if (clean.length < 2)
    return {
      ok: false as const,
      reason: 'multi-view needs 2-4 streams',
      cells: [] as MultiViewCell[],
      columns: 0,
      rows: 0,
    };
  const columns = clean.length === 2 ? 2 : 2;
  const rows = clean.length === 2 ? 1 : 2;
  const focus = clamp(Math.trunc(focusIndex) || 0, 0, clean.length - 1);
  const cells: MultiViewCell[] = clean.map((source, index) => ({
    index,
    source,
    row: Math.floor(index / columns),
    col: index % columns,
    audioFocus: index === focus,
    muted: index !== focus,
  }));
  return { ok: true as const, reason: '', cells, columns, rows };
}

export function theatrePlan(viewportWidth: number, queueLength: number) {
  const width = clamp(viewportWidth, 320, 7680);
  const rail = width >= 1100 && queueLength > 0;
  const railWidth = rail ? 300 : 0;
  return {
    dimChrome: true,
    rail,
    railWidth,
    videoMaxWidth: Math.round(width - railWidth - 48),
    reason: rail ? '' : queueLength <= 0 ? 'queue empty' : 'viewport too narrow for queue rail',
  };
}

export interface VideoProfileDefaults {
  name: string;
  ratingsCap?: string | undefined;
  allowSout?: boolean | undefined;
  allowConvert?: boolean | undefined;
  maxVolume?: number | undefined;
  autoplay?: boolean | undefined;
}

const RATING_ORDER = ['G', 'PG', 'PG-13', 'R', 'NC-17'];

export function evaluateProfileDefaults(
  profile: VideoProfileDefaults,
  action: {
    kind: 'play' | 'sout' | 'convert';
    rating?: string | undefined;
    volume?: number | undefined;
  },
) {
  const refusals: string[] = [];
  if (action.kind === 'sout' && profile.allowSout === false)
    refusals.push('stream output disabled for this profile');
  if (action.kind === 'convert' && profile.allowConvert === false)
    refusals.push('convert disabled for this profile');
  if (profile.ratingsCap && action.rating) {
    const cap = RATING_ORDER.indexOf(profile.ratingsCap.toUpperCase());
    const rating = RATING_ORDER.indexOf(action.rating.toUpperCase());
    if (cap >= 0 && rating > cap)
      refusals.push(`rating ${action.rating} exceeds cap ${profile.ratingsCap}`);
    if (cap >= 0 && rating < 0)
      refusals.push(`unknown rating ${action.rating} blocked by cap ${profile.ratingsCap}`);
  }
  const maxVolume = clamp(profile.maxVolume ?? 1, 0, 1);
  return {
    allowed: refusals.length === 0,
    refusals,
    effectiveVolume: clamp(action.volume ?? maxVolume, 0, maxVolume),
    autoplay: profile.autoplay ?? true,
  };
}

export interface TrackedEpisode {
  show: string;
  season: number;
  episode: number;
  airDate: string;
}

export function releaseCalendar(episodes: TrackedEpisode[], now = Date.now()) {
  const day = 86_400_000;
  const today = Math.floor(now / day) * day;
  const valid = (Array.isArray(episodes) ? episodes : [])
    .filter((e) => e && typeof e.show === 'string' && Number.isFinite(Date.parse(e.airDate)))
    .map((e) => ({ ...e, at: Date.parse(e.airDate) }))
    .sort((a, b) => a.at - b.at || a.show.localeCompare(b.show));
  const bucket = (list: typeof valid) =>
    list.map(({ show, season, episode, airDate }) => ({ show, season, episode, airDate }));
  const nextByShow = new Map<string, (typeof valid)[number]>();
  for (const e of valid) if (e.at >= today && !nextByShow.has(e.show)) nextByShow.set(e.show, e);
  return {
    overdue: bucket(valid.filter((e) => e.at < today)),
    today: bucket(valid.filter((e) => e.at >= today && e.at < today + day)),
    upcoming: bucket(valid.filter((e) => e.at >= today + day)),
    nextByShow: bucket([...nextByShow.values()]),
  };
}

export function hdrAnalysis(input: {
  maxCll?: number | undefined;
  maxFall?: number | undefined;
  minLuminance?: number | undefined;
  transfer?: string | undefined;
  dolbyVision?: boolean | undefined;
}) {
  const maxCll = clamp(input.maxCll ?? 0, 0, 10000);
  const maxFall = clamp(input.maxFall ?? 0, 0, 10000);
  const transfer = (input.transfer ?? '').toLowerCase();
  const format = input.dolbyVision
    ? 'Dolby Vision'
    : transfer.includes('hlg')
      ? 'HLG'
      : transfer.includes('pq') || transfer.includes('smpte2084') || maxCll > 0
        ? 'HDR10'
        : 'SDR/unknown';
  return {
    format,
    maxCll,
    maxFall,
    minLuminance: clamp(input.minLuminance ?? 0, 0, 1),
    toneMapTargetNits:
      format === 'SDR/unknown' ? 100 : maxCll > 4000 ? 1000 : maxCll > 1000 ? 600 : 400,
    note:
      format === 'SDR/unknown'
        ? 'no HDR metadata present'
        : maxFall > maxCll && maxCll > 0
          ? 'MaxFALL exceeds MaxCLL (metadata suspect)'
          : '',
  };
}

export function smartDownloadPlan(input: {
  durationSec: number;
  sourceHeight: number;
  sourceBitrateKbps?: number | undefined;
  device: { maxHeight: number; maxBitrateKbps: number; codecs?: string[] | undefined };
  sourceCodec?: string | undefined;
}) {
  const height = Math.min(
    clamp(input.sourceHeight, 144, 4320),
    clamp(input.device.maxHeight, 144, 4320),
  );
  const bitrate = Math.min(
    clamp(input.sourceBitrateKbps ?? 8000, 200, 100000),
    clamp(input.device.maxBitrateKbps, 200, 100000),
  );
  const codecOk =
    !input.sourceCodec ||
    !input.device.codecs?.length ||
    input.device.codecs.map((c) => c.toLowerCase()).includes(input.sourceCodec.toLowerCase());
  const copy = height >= input.sourceHeight && bitrate >= (input.sourceBitrateKbps ?? 0) && codecOk;
  return {
    action: copy ? ('copy' as const) : ('transcode' as const),
    height,
    bitrateKbps: bitrate,
    estimatedBytes: Math.round((clamp(input.durationSec, 0, 86400) * bitrate * 1000) / 8),
    reason: copy
      ? 'source already fits device profile'
      : !codecOk
        ? 'codec not supported by device'
        : 'source exceeds device profile',
  };
}

export const REMOTE_COMMANDS = [
  'play',
  'pause',
  'seek',
  'next',
  'previous',
  'volume',
  'mute',
  'fullscreen',
  'queue-add',
] as const;

export function phoneRemotePairing(now = Date.now(), seed = '') {
  let hash = 2166136261;
  for (const ch of `${seed}:${now}`) {
    hash ^= ch.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 16777619);
  }
  const code = String(Math.abs(hash) % 1_000_000).padStart(6, '0');
  return {
    code,
    expiresAt: now + 5 * 60_000,
    commands: [...REMOTE_COMMANDS],
    transport: 'pending' as const,
  };
}

export function validateRemoteCommand(command: string, expiresAt: number, now = Date.now()) {
  if (now > expiresAt) return { ok: false, reason: 'pairing code expired' };
  if (!(REMOTE_COMMANDS as readonly string[]).includes(command))
    return { ok: false, reason: `command not allowed: ${command}` };
  return { ok: true, reason: '' };
}
