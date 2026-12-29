/**
 * Music acquisition depth (slice 45, .agents/notes/plans/music-acquisition.md):
 * paste-link classification, rights attestation gate, safety guards
 * (size/quota, archive traversal + zip-bomb, no-exec probe), dedupe
 * decision, import-target choice, job state machine with
 * retry/cancel/resume, album-set per-track matching, YouTube
 * auto-match scoring and free-provider licence display. Pure and
 * junk-tolerant; downloading itself stays user-initiated server work
 * behind the attestation gate — nothing here fetches or executes.
 */
import { foldCatalogueText } from './music-catalogue-depth';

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

const AUDIO_EXT = /\.(mp3|flac|m4a|aac|ogg|opus|wav|aiff?|wma|ape|dsf|dff|webm)(\?|#|$)/i;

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
): { allowed: boolean; reason: string } {
  if (link.kind === 'unknown') return { allowed: false, reason: link.reason ?? 'unknown link' };
  if (link.kind === 'free-provider') {
    return { allowed: true, reason: 'free provider licence applies; display it with the track' };
  }
  if (!attestation.attested || !attestation.basis) {
    return {
      allowed: false,
      reason:
        'rights attestation required: confirm own work, free licence, purchase or public domain',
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

export function freeProviderLicence(input: {
  provider: 'jamendo' | 'internet-archive' | 'audius';
  licence: string | null;
}): { provider: string; licence: string; display: string; downloadable: boolean } {
  const licence = input.licence?.trim() || 'licence not stated by provider';
  return {
    provider: input.provider,
    licence,
    display: `${input.provider} · ${licence}`,
    downloadable: Boolean(input.licence?.trim()),
  };
}
