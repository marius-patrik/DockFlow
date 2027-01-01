/**
 * Music acquisition depth (slice 45, .agents/requirements/music-acquisition.md):
 * paste-link classification, rights attestation gate, safety guards
 * (size/quota, archive traversal + zip-bomb, no-exec probe), dedupe
 * decision, import-target choice, job state machine with
 * retry/cancel/resume, album-set per-track matching, YouTube
 * auto-match scoring and free-provider licence eligibility. Pure and
 * junk-tolerant; downloading itself stays user-initiated server work
 * behind the attestation gate — nothing here fetches or executes.
 * Free-provider download eligibility is fail-closed and matches the
 * remote-sources rule: a CC/public-domain licence or the source's own
 * downloadable flag permits it, anything else (unstated, all rights
 * reserved, stream-only) needs the user's rights attestation.
 */
import { foldCatalogueText } from '@dockflow/lib/fold-catalogue-text';
import { AUDIO_FILE_PATTERN } from '@dockflow/lib/music-formats';
import { ccLicenceBadge } from './cc-licence-badge';

// ------------------------------------------------------------ classify

export type AcquisitionKind =
  'magnet' | 'youtube' | 'youtube-playlist' | 'free-provider' | 'direct-http' | 'unknown';

export interface ClassifiedLink {
  kind: AcquisitionKind;
  url: string;
  /** magnet info-hash (lowercase hex/base32), when magnet. */
  infoHash: string | null;
  displayName: string | null;
  videoId: string | null;
  playlistId: string | null;
  provider: 'jamendo' | 'internet-archive' | 'audius' | null;
  /** Why it cannot be acquired, when unknown/unsafe. */
  reason: string | null;
}

// Derived from the audio format catalogue (#1730).
const AUDIO_EXT = AUDIO_FILE_PATTERN;

export function classifyAcquisitionLink(raw: string): ClassifiedLink {
  const url = typeof raw === 'string' ? raw.trim() : '';
  const base: ClassifiedLink = {
    kind: 'unknown',
    url,
    infoHash: null,
    displayName: null,
    videoId: null,
    playlistId: null,
    provider: null,
    reason: null,
  };
  if (!url) return { ...base, reason: 'empty link' };
  if (/^magnet:\?/i.test(url)) {
    const params = new URLSearchParams(url.slice(url.indexOf('?') + 1));
    const xt = params.get('xt') ?? '';
    const hash = xt.replace(/^urn:btih:/i, '').toLowerCase();
    if (!/^[a-f0-9]{40}$|^[a-z2-7]{32}$/.test(hash)) {
      return { ...base, reason: 'magnet link without a valid btih info-hash' };
    }
    return { ...base, kind: 'magnet', infoHash: hash, displayName: params.get('dn') };
  }
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { ...base, reason: 'not a URL or magnet link' };
  }
  if (!/^https?:$/.test(parsed.protocol)) {
    return { ...base, reason: `unsupported scheme ${parsed.protocol}` };
  }
  const host = parsed.hostname.replace(/^www\.|^m\./, '');
  if (host === 'youtube.com' || host === 'youtu.be' || host === 'music.youtube.com') {
    const videoId =
      host === 'youtu.be'
        ? parsed.pathname.slice(1) || null
        : (parsed.searchParams.get('v') ??
          (parsed.pathname.startsWith('/shorts/')
            ? (parsed.pathname.split('/')[2] ?? null)
            : null));
    const playlistId = parsed.searchParams.get('list');
    if (playlistId && !videoId) return { ...base, kind: 'youtube-playlist', playlistId };
    if (videoId) return { ...base, kind: 'youtube', videoId, playlistId };
    return { ...base, reason: 'YouTube link without a video or playlist id' };
  }
  const provider = host.endsWith('jamendo.com')
    ? 'jamendo'
    : host.endsWith('archive.org')
      ? 'internet-archive'
      : host.endsWith('audius.co')
        ? 'audius'
        : null;
  if (provider) return { ...base, kind: 'free-provider', provider };
  if (AUDIO_EXT.test(parsed.pathname)) return { ...base, kind: 'direct-http' };
  return { ...base, reason: 'link is not audio, a known free provider, YouTube or magnet' };
}

// ------------------------------------------------------- attestation

export interface RightsAttestation {
  /** User confirms they may download/import this content. */
  attested: boolean;
  basis: 'own-work' | 'free-licence' | 'purchased' | 'public-domain' | null;
}

export function acquisitionGate(
  link: ClassifiedLink,
  attestation: RightsAttestation,
  freeLicence?: { licence: string | null; sourceDownloadable?: boolean } | null,
): { allowed: boolean; reason: string } {
  if (link.kind === 'unknown') return { allowed: false, reason: link.reason ?? 'unknown link' };
  let licenceReason: string | null = null;
  if (link.kind === 'free-provider' && link.provider) {
    // A free-provider host alone proves nothing about this track's
    // rights: only a licence that clearly permits download (or the
    // source's own downloadable flag) waives attestation.
    const decision = freeProviderLicence({
      provider: link.provider,
      licence: freeLicence?.licence ?? null,
      sourceDownloadable: freeLicence?.sourceDownloadable ?? false,
    });
    if (decision.downloadable) return { allowed: true, reason: decision.reason };
    licenceReason = decision.reason;
  }
  if (!attestation.attested || !attestation.basis) {
    return {
      allowed: false,
      reason: licenceReason
        ? `${licenceReason}; rights attestation required: confirm own work, free licence, purchase or public domain`
        : 'rights attestation required: confirm own work, free licence, purchase or public domain',
    };
  }
  return { allowed: true, reason: `attested: ${attestation.basis}` };
}

// ------------------------------------------------------------ safety

export interface SafetyLimits {
  maxBytes: number;
  maxFiles: number;
  maxCompressionRatio: number;
}
export const DEFAULT_SAFETY: SafetyLimits = {
  maxBytes: 2 * 1024 ** 3,
  maxFiles: 500,
  maxCompressionRatio: 100,
};

export interface ArchiveEntry {
  path: string;
  compressedBytes: number;
  uncompressedBytes: number;
}

export function archiveSafety(
  entries: ArchiveEntry[],
  limits: SafetyLimits = DEFAULT_SAFETY,
): { ok: boolean; violations: string[]; totalBytes: number; audioFiles: string[] } {
  const violations: string[] = [];
  let total = 0;
  const audioFiles: string[] = [];
  if (entries.length > limits.maxFiles) violations.push(`too many files: ${entries.length}`);
  for (const entry of entries) {
    const path = entry.path.replace(/\\/g, '/');
    if (path.startsWith('/') || path.split('/').includes('..')) {
      violations.push(`path traversal: ${entry.path}`);
    }
    if (/\.(exe|dll|sh|bat|cmd|ps1|js|jar|scr|com)$/i.test(path)) {
      violations.push(`executable in archive (no-exec probe): ${entry.path}`);
    }
    total += Math.max(0, entry.uncompressedBytes);
    if (
      entry.compressedBytes > 0 &&
      entry.uncompressedBytes / entry.compressedBytes > limits.maxCompressionRatio
    ) {
      violations.push(`zip-bomb ratio: ${entry.path}`);
    }
    if (AUDIO_EXT.test(path)) audioFiles.push(path);
  }
  if (total > limits.maxBytes) violations.push(`over size cap: ${total} > ${limits.maxBytes}`);
  return { ok: violations.length === 0, violations, totalBytes: total, audioFiles };
}

export function quotaCheck(
  incomingBytes: number,
  usedBytes: number,
  quotaBytes: number,
): { ok: boolean; remainingBytes: number; reason: string } {
  const remaining = quotaBytes - usedBytes;
  return incomingBytes <= remaining
    ? { ok: true, remainingBytes: remaining - incomingBytes, reason: 'within quota' }
    : { ok: false, remainingBytes: remaining, reason: 'would exceed storage quota' };
}

// ------------------------------------------------------------- dedupe

export type DedupeChoice = 'skip' | 'replace' | 'add-copy';
export interface ExistingCopy {
  trackId: string;
  contentHash: string | null;
  fingerprint: string | null;
  bitrateKbps: number | null;
}

export function dedupeDecision(
  incoming: { contentHash: string | null; fingerprint: string | null; bitrateKbps: number | null },
  existing: ExistingCopy[],
  choice: DedupeChoice = 'skip',
): { action: DedupeChoice | 'import-new'; matchedTrackId: string | null; reason: string } {
  const byHash = incoming.contentHash
    ? existing.find((copy) => copy.contentHash === incoming.contentHash)
    : undefined;
  const byPrint =
    !byHash && incoming.fingerprint
      ? existing.find((copy) => copy.fingerprint === incoming.fingerprint)
      : undefined;
  const match = byHash ?? byPrint;
  if (!match) return { action: 'import-new', matchedTrackId: null, reason: 'no existing copy' };
  const how = byHash ? 'identical content hash' : 'same audio fingerprint';
  if (choice === 'replace') {
    const better = (incoming.bitrateKbps ?? 0) > (match.bitrateKbps ?? 0);
    return {
      action: 'replace',
      matchedTrackId: match.trackId,
      reason: `${how}; replacing${better ? ' with higher bitrate' : ''}`,
    };
  }
  return {
    action: choice,
    matchedTrackId: match.trackId,
    reason: choice === 'skip' ? `${how}; skipped` : `${how}; kept as another copy`,
  };
}

// ------------------------------------------------------ import target

export type ImportTarget = 'server' | 'client-folder';
export function resolveImportTarget(input: {
  requested: ImportTarget;
  clientDeviceOnline: boolean;
}): { target: ImportTarget; queued: boolean; reason: string } {
  if (input.requested === 'client-folder' && !input.clientDeviceOnline) {
    return {
      target: 'client-folder',
      queued: true,
      reason: 'client device offline; download held in quarantine until it reconnects',
    };
  }
  return { target: input.requested, queued: false, reason: 'target available' };
}

// --------------------------------------------------------- job machine

export type JobState =
  | 'queued'
  | 'downloading'
  | 'quarantine'
  | 'probing'
  | 'matching'
  | 'enriching'
  | 'importing'
  | 'done'
  | 'failed'
  | 'cancelled'
  | 'paused';

export interface AcquisitionJob {
  id: string;
  kind: AcquisitionKind;
  state: JobState;
  progress: number;
  attempts: number;
  error: string | null;
  seeding: boolean;
}

const FLOW: JobState[] = [
  'queued',
  'downloading',
  'quarantine',
  'probing',
  'matching',
  'enriching',
  'importing',
  'done',
];

export function createJob(id: string, kind: AcquisitionKind): AcquisitionJob {
  // Seeding off by default (parity rule); never enabled implicitly.
  return { id, kind, state: 'queued', progress: 0, attempts: 0, error: null, seeding: false };
}

export function advanceJob(
  job: AcquisitionJob,
  event: 'next' | 'fail' | 'cancel' | 'retry' | 'pause' | 'resume',
  error?: string,
): AcquisitionJob {
  if (event === 'cancel' && job.state !== 'done') {
    return { ...job, state: 'cancelled', seeding: false };
  }
  if (event === 'fail') {
    return { ...job, state: 'failed', error: error ?? 'unknown error', seeding: false };
  }
  if (event === 'retry' && (job.state === 'failed' || job.state === 'cancelled')) {
    return { ...job, state: 'queued', progress: 0, attempts: job.attempts + 1, error: null };
  }
  if (event === 'pause' && job.state === 'downloading') return { ...job, state: 'paused' };
  if (event === 'resume' && job.state === 'paused') return { ...job, state: 'downloading' };
  if (event === 'next') {
    const index = FLOW.indexOf(job.state);
    if (index < 0 || index === FLOW.length - 1) return job;
    const state = FLOW[index + 1] as JobState;
    return { ...job, state, progress: state === 'done' ? 1 : job.progress, seeding: false };
  }
  return job;
}

export function jobHistorySummary(jobs: AcquisitionJob[]): Record<JobState, number> {
  const summary = Object.fromEntries(
    [...FLOW, 'failed', 'cancelled', 'paused'].map((state) => [state, 0]),
  ) as Record<JobState, number>;
  for (const job of jobs) summary[job.state] += 1;
  return summary;
}

// ------------------------------------------------------- album matching

export interface AlbumTrackWanted {
  title: string;
  trackNumber: number | null;
  durationSec: number | null;
}
export interface AlbumFileFound {
  path: string;
  title: string | null;
  trackNumber: number | null;
  durationSec: number | null;
}

export function matchAlbumSet(
  wanted: AlbumTrackWanted[],
  files: AlbumFileFound[],
): { matches: { wanted: string; file: string | null; score: number }[]; unmatchedFiles: string[] } {
  const used = new Set<string>();
  const matches = wanted.map((track) => {
    let best: AlbumFileFound | null = null;
    let bestScore = 0;
    for (const file of files) {
      if (used.has(file.path)) continue;
      let score = 0;
      const fileTitle = foldCatalogueText(file.title ?? file.path.replace(/\.[^.]+$/, ''));
      if (fileTitle.includes(foldCatalogueText(track.title))) score += 0.6;
      if (track.trackNumber !== null && file.trackNumber === track.trackNumber) score += 0.25;
      if (
        track.durationSec !== null &&
        file.durationSec !== null &&
        Math.abs(track.durationSec - file.durationSec) <= 2
      )
        score += 0.15;
      if (score > bestScore) {
        bestScore = score;
        best = file;
      }
    }
    if (best && bestScore >= 0.5) used.add(best.path);
    return {
      wanted: track.title,
      file: best && bestScore >= 0.5 ? best.path : null,
      score: bestScore,
    };
  });
  return { matches, unmatchedFiles: files.filter((f) => !used.has(f.path)).map((f) => f.path) };
}

// ----------------------------------------------------- YouTube matching

export interface YoutubeCandidate {
  videoId: string;
  title: string;
  channel: string;
  durationSec: number | null;
  official: boolean;
}

export function scoreYoutubeCandidates(
  track: { artist: string; title: string; durationSec: number | null },
  candidates: YoutubeCandidate[],
): { candidate: YoutubeCandidate; score: number; confidence: 'high' | 'confirm' | 'low' }[] {
  const artist = foldCatalogueText(track.artist);
  const title = foldCatalogueText(track.title);
  return candidates
    .map((candidate) => {
      const text = foldCatalogueText(`${candidate.channel} ${candidate.title}`);
      let score = 0;
      if (text.includes(artist)) score += 0.35;
      if (text.includes(title)) score += 0.4;
      if (candidate.official) score += 0.15;
      if (
        track.durationSec !== null &&
        candidate.durationSec !== null &&
        Math.abs(track.durationSec - candidate.durationSec) <= 3
      )
        score += 0.1;
      if (
        /\b(live|cover|remix|sped up|slowed|karaoke|instrumental)\b/.test(text) &&
        !/\b(live|cover|remix)\b/.test(title)
      )
        score -= 0.25;
      score = Math.max(0, Math.min(1, score));
      return {
        candidate,
        score,
        confidence:
          score >= 0.85
            ? ('high' as const)
            : score >= 0.55
              ? ('confirm' as const)
              : ('low' as const),
      };
    })
    .sort((a, b) => b.score - a.score);
}

export function youtubeEmbedLocation(videoId: string): { kind: 'youtube-embed'; url: string } {
  return {
    kind: 'youtube-embed',
    url: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}`,
  };
}

// --------------------------------------------------- free-provider licence

export interface FreeProviderLicence {
  provider: string;
  licence: string;
  display: string;
  downloadable: boolean;
  /** Short badge for the track row ('CC BY-NC-SA 4.0', 'Public domain'), when recognised. */
  badge: string | null;
  /** Licence deed (or the licence URL itself), when known. */
  licenceUrl: string | null;
  /** Why download is or is not permitted, named for the UI/history. */
  reason: string;
  /** Conditions that travel with the copy (attribution, share-alike, …). */
  obligations: string[];
}

const LICENCE_RESTRICTION =
  /\ball rights reserved\b|\bstream(?:ing)?[-\s]only\b|\bno downloads?\b|\bdownloads? (?:is )?not (?:allowed|permitted)\b|\bnot downloadable\b|\bdo not download\b/i;

/** Long-form Creative Commons names the short CC parser does not cover. */
function longFormCcBadge(licence: string): { badge: string; url: string } | null {
  if (/\bcc0\b|creative commons (?:zero|cc0)|public domain dedication/i.test(licence)) {
    return { badge: 'CC0 1.0', url: 'https://creativecommons.org/publicdomain/zero/1.0/' };
  }
  const match = licence.match(
    /creative commons attribution(?:[-\s](noncommercial))?(?:[-\s](noderivatives|sharealike))?(?:\s+(\d(?:\.\d)?))?/i,
  );
  if (!match) return null;
  const kind = `by${match[1] ? '-nc' : ''}${match[2] ? (match[2].toLowerCase() === 'sharealike' ? '-sa' : '-nd') : ''}`;
  const version = match[3] ?? '4.0';
  return {
    badge: `CC ${kind.toUpperCase()} ${version}`,
    url: `https://creativecommons.org/licenses/${kind}/${version}/`,
  };
}

function licenceObligations(badge: string | null): string[] {
  if (!badge?.startsWith('CC BY')) return [];
  const obligations = ['attribution'];
  if (badge.includes('-NC')) obligations.push('noncommercial use only');
  if (badge.includes('-ND')) obligations.push('no derivatives');
  if (badge.includes('-SA')) obligations.push('share-alike');
  return obligations;
}

function licenceUrlOf(licence: string): string | null {
  try {
    const url = new URL(licence);
    if ((url.protocol !== 'https:' && url.protocol !== 'http:') || url.username || url.password) {
      return null;
    }
    return url.href;
  } catch {
    // Not a URL: the licence is plain text, so there is no deed link.
    return null;
  }
}

/**
 * Download eligibility for a free-provider track, fail-closed and in
 * step with `downloadEligibility` in music-remote-sources: a CC or
 * public-domain licence, or the source's own downloadable flag,
 * permits download; an unstated or restrictive licence never does,
 * however the track was found. An explicit restriction in the licence
 * text wins over both a CC mention and the source flag.
 */
export function freeProviderLicence(input: {
  provider: 'jamendo' | 'internet-archive' | 'audius';
  licence: string | null;
  sourceDownloadable?: boolean;
}): FreeProviderLicence {
  const stated = input.licence?.trim() ?? '';
  const licence = stated || 'licence not stated by provider';
  const base = { provider: input.provider, licence, display: `${input.provider} · ${licence}` };
  if (stated && LICENCE_RESTRICTION.test(stated)) {
    return {
      ...base,
      downloadable: false,
      badge: null,
      licenceUrl: licenceUrlOf(stated),
      reason: 'licence restricts download (all rights reserved / stream-only)',
      obligations: [],
    };
  }
  const cc = longFormCcBadge(stated) ?? ccLicenceBadge(stated);
  const publicDomain =
    !cc && /publicdomain|public domain|no known copyright/i.test(stated)
      ? { badge: 'Public domain', url: 'https://creativecommons.org/publicdomain/mark/1.0/' }
      : null;
  const recognised = cc ?? publicDomain;
  if (recognised) {
    return {
      ...base,
      downloadable: true,
      badge: recognised.badge,
      licenceUrl: recognised.url,
      reason: `licensed ${recognised.badge}; display the licence with the track`,
      obligations: licenceObligations(recognised.badge),
    };
  }
  if (input.sourceDownloadable) {
    return {
      ...base,
      downloadable: true,
      badge: null,
      licenceUrl: licenceUrlOf(stated),
      reason: 'source marks this track downloadable',
      obligations: [],
    };
  }
  return {
    ...base,
    downloadable: false,
    badge: null,
    licenceUrl: licenceUrlOf(stated),
    reason: stated ? 'licence does not clearly permit download' : 'licence not stated by provider',
    obligations: [],
  };
}
