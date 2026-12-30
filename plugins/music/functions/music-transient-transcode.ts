/**
 * Exotic codec on a client-resident file via transient server transcode
 * (PLAN row 36, .agents/requirements/music.md "Library residency").
 *
 * Pure decision + session engine shared by the panel, the server
 * procedure (auto-MCP) and tests. Bytes are uploaded transiently only
 * with consent, transcoded on the server, streamed back, and the
 * transient source is discarded unless the user keeps the transcode
 * as a server copy ("keep-transcode offered"). Byte transport, the
 * ffmpeg run and the panel consent/keep UI are the wiring that
 * consumes this plan; nothing here fakes them.
 */
import { adaptiveProfile } from './adaptive-profile';
import { classifyAudioFormat } from './classify-audio-format';
import type { TranscodeProfile } from './music-formats';
import { transcodePlan } from './transcode-plan';

/** Formats Safari plays natively although the catalogue routes them to
 *  server transcode for other browsers, and vice versa. */
const SAFARI_NATIVE = new Set(['alac', 'aiff']);
const SAFARI_UNSUPPORTED = new Set(['vorbis', 'opus', 'webm']);

export const TRANSIENT_UPLOAD_CAP_BYTES = 2_000_000_000;

export type TransientConsent = 'granted' | 'denied' | 'prompt';
export type KeepTranscodeChoice = 'offer' | 'keep' | 'discard';

export type TransientTranscodeAction =
  'play-local-native' | 'play-server-copy' | 'transient-transcode' | 'needs-consent' | 'refused';

export interface TransientTranscodePlan {
  action: TransientTranscodeAction;
  /** Catalogue format id, or null when the file cannot be classified. */
  formatId: string | null;
  formatLabel: string | null;
  lossless: boolean | null;
  /** Chosen transcode profile; null unless action is transient-transcode/needs-consent. */
  profile: TranscodeProfile | null;
  ffmpegArgs: string[];
  steps: string[];
  reasons: string[];
  warnings: string[];
  /** Bytes the client would upload transiently (0 when no upload). */
  uploadBytes: number;
  /** Estimated transcoded size, when duration is known. */
  estimatedTranscodeBytes: number | null;
  /** The keep-transcode offer is always made after a transient play. */
  keepTranscodeOffered: boolean;
  /** What happens to the transient source + transcode after playback. */
  retention: 'none' | 'discard-after-play' | 'keep-as-server-copy';
  /** Server bytes retained if kept (the transcode, never the source). */
  retainedBytes: number | null;
}

export interface TransientTranscodeInput {
  format?: string | null | undefined;
  fileName?: string | null | undefined;
  codec?: string | null | undefined;
  sizeBytes: number;
  durationMs?: number | null | undefined;
  bitrateKbps?: number | null | undefined;
  /** The playing browser is Safari (native ALAC/AIFF, no Vorbis/Opus). */
  isSafari?: boolean | undefined;
  serverReachable: boolean;
  /** Consent to upload this file's bytes transiently for transcoding. */
  consent: TransientConsent;
  keepTranscode?: KeepTranscodeChoice | undefined;
  /** A server copy already exists: play/transcode that, never upload. */
  hasServerCopy?: boolean | undefined;
  /** Another copy (remote/relay/…) can play without any upload. */
  hasOtherPlayableCopy?: boolean | undefined;
  maxUploadBytes?: number | undefined;
  /** Server quota headroom for a kept transcode; null = unlimited/unknown. */
  quotaHeadroomBytes?: number | null | undefined;
  preferredProfileId?: string | undefined;
  effectiveType?: string | null | undefined;
  saveData?: boolean | null | undefined;
  downlinkMbps?: number | null | undefined;
}

const OPUS_LADDER = [320, 256, 192, 128, 96];

/** Lossless exotic -> Opus 256 (the server stream default); lossy exotic
 *  never gains bitrate, so cap at the largest ladder step <= source. */
function defaultProfileId(lossless: boolean, bitrateKbps: number | null | undefined): string {
  if (lossless || !bitrateKbps || bitrateKbps <= 0) return 'opus-256';
  const step = OPUS_LADDER.find((kbps) => kbps <= bitrateKbps) ?? 96;
  return `opus-${step}`;
}

function playsNativelyHere(
  formatId: string,
  route: string,
  isSafari: boolean | undefined,
): boolean {
  if (isSafari !== true) return route === 'native';
  return SAFARI_NATIVE.has(formatId) || (route === 'native' && !SAFARI_UNSUPPORTED.has(formatId));
}

function resolveRetention(
  input: TransientTranscodeInput,
  estimatedBytes: number | null,
  warnings: string[],
): { retention: TransientTranscodePlan['retention']; retainedBytes: number | null } {
  if ((input.keepTranscode ?? 'offer') !== 'keep')
    return { retention: 'discard-after-play', retainedBytes: null };
  if (
    input.quotaHeadroomBytes != null &&
    estimatedBytes != null &&
    estimatedBytes > input.quotaHeadroomBytes
  ) {
    warnings.push(
      'Kept transcode would exceed the server quota headroom; it will be discarded after play instead',
    );
    return { retention: 'discard-after-play', retainedBytes: null };
  }
  return { retention: 'keep-as-server-copy', retainedBytes: estimatedBytes };
}

export function planTransientTranscode(input: TransientTranscodeInput): TransientTranscodePlan {
  if (!Number.isFinite(input.sizeBytes) || input.sizeBytes <= 0)
    throw new RangeError('sizeBytes must be > 0');
  const cap = input.maxUploadBytes ?? TRANSIENT_UPLOAD_CAP_BYTES;
  if (!Number.isFinite(cap) || cap <= 0) throw new RangeError('maxUploadBytes must be > 0');

  const format = classifyAudioFormat(input);
  const base = {
    formatId: format?.id ?? null,
    formatLabel: format?.label ?? null,
    lossless: format?.lossless ?? null,
    profile: null,
    ffmpegArgs: [] as string[],
    uploadBytes: 0,
    estimatedTranscodeBytes: null,
    keepTranscodeOffered: false,
    retention: 'none' as const,
    retainedBytes: null,
  };
  const refused = (reasons: string[], warnings: string[] = []): TransientTranscodePlan => ({
    ...base,
    action: 'refused',
    steps: input.hasOtherPlayableCopy ? ['play-other-copy'] : [],
    reasons,
    warnings,
  });

  if (!format)
    return refused(['Unrecognised audio format; probe the file before offering playback']);
  if (format.route === 'render' || format.route === 'status')
    return refused([
      `${format.label} needs a renderer/decoder decision, not a transcode: ${format.note}`,
    ]);

  const nativeHere = playsNativelyHere(format.id, format.route, input.isSafari);
  if (nativeHere)
    return {
      ...base,
      action: 'play-local-native',
      steps: ['play-client-file'],
      reasons: [`${format.label} plays natively in this browser; bytes stay on the device`],
      warnings: [],
    };
  if (input.hasServerCopy)
    return {
      ...base,
      action: 'play-server-copy',
      steps: ['stream-server-copy'],
      reasons: ['A server copy exists; transcode that instead of uploading the client file'],
      warnings: [],
    };
  if (!input.serverReachable)
    return refused([`Server unreachable and ${format.label} cannot play locally in this browser`]);
  if (input.consent === 'denied')
    return refused(['Transient upload consent denied; the file stays on this device']);
  if (input.sizeBytes > cap)
    return refused([
      `File is ${input.sizeBytes} bytes, over the ${cap}-byte transient upload cap; copy it to the server library instead`,
    ]);

  const network = adaptiveProfile({
    effectiveType: input.effectiveType,
    saveData: input.saveData,
    downlinkMbps: input.downlinkMbps,
    preferred: input.preferredProfileId ?? defaultProfileId(format.lossless, input.bitrateKbps),
  });
  // adaptiveProfile falls back to 'original' for an unknown preference;
  // a transient transcode must actually change codec, never copy.
  const profileId = network.profileId === 'original' ? 'opus-256' : network.profileId;
  const plan = transcodePlan(profileId, {
    durationMs: input.durationMs,
    bitrateKbps: input.bitrateKbps,
    lossless: format.lossless,
  });
  if (!plan) return refused([`Unknown transcode profile ${profileId}`]);

  const warnings: string[] = [];
  if (plan.warning) warnings.push(plan.warning);
  if (network.reason !== 'Connection can carry the preferred quality.')
    warnings.push(network.reason);
  const { retention, retainedBytes } = resolveRetention(input, plan.estimatedBytes, warnings);

  const shared = {
    ...base,
    profile: plan.profile,
    ffmpegArgs: plan.ffmpegArgs,
    uploadBytes: input.sizeBytes,
    estimatedTranscodeBytes: plan.estimatedBytes,
    keepTranscodeOffered: true,
    retention,
    retainedBytes,
    warnings,
  };
  if (input.consent === 'prompt')
    return {
      ...shared,
      action: 'needs-consent',
      steps: ['ask-transient-upload-consent'],
      reasons: [
        `${format.label} needs a transient upload of ${input.sizeBytes} bytes to transcode on the server; the source is discarded after play unless the transcode is kept`,
      ],
    };
  return {
    ...shared,
    action: 'transient-transcode',
    steps: [
      'hash-source',
      'upload-transient',
      'probe-and-transcode',
      'stream-transcode',
      ...(retention === 'keep-as-server-copy'
        ? ['register-server-copy', 'discard-transient-source']
        : ['offer-keep-transcode', 'discard-transient-source-and-transcode']),
    ],
    reasons: [
      `${format.label} transcoded transiently to ${plan.profile.label}; source discarded after play${retention === 'keep-as-server-copy' ? ', transcode kept as the server copy' : ' unless the transcode is kept'}`,
    ],
  };
}

export type TransientSessionState =
  | 'awaiting-consent'
  | 'uploading'
  | 'transcoding'
  | 'streaming'
  | 'keep-offered'
  | 'kept'
  | 'discarded'
  | 'failed'
  | 'cancelled'
  | 'expired';

export type TransientSessionEvent =
  | 'consent-granted'
  | 'consent-denied'
  | 'upload-complete'
  | 'transcode-ready'
  | 'playback-ended'
  | 'keep-transcode'
  | 'discard-transcode'
  | 'fail'
  | 'cancel'
  | 'expire';

export interface TransientSession {
  state: TransientSessionState;
  /** True once the transient source must be purged from the server. */
  purgeTransientSource: boolean;
  /** True only in `kept`: the transcode survives as a server copy. */
  transcodeRetained: boolean;
}

const TERMINAL: ReadonlySet<TransientSessionState> = new Set([
  'kept',
  'discarded',
  'failed',
  'cancelled',
  'expired',
]);

/**
 * Session machine for one transient transcode. Invariant: every
 * terminal state except `kept` purges the transient source and the
 * transcode; `kept` purges the source and retains only the transcode.
 * Illegal transitions throw by name instead of silently no-oping.
 */
export function transitionTransientSession(
  session: TransientSession,
  event: TransientSessionEvent,
): TransientSession {
  const { state } = session;
  const next = (to: TransientSessionState): TransientSession => ({
    state: to,
    purgeTransientSource: TERMINAL.has(to) || to === 'keep-offered',
    transcodeRetained: to === 'kept',
  });
  if (event === 'fail' && !TERMINAL.has(state)) return next('failed');
  if (event === 'cancel' && !TERMINAL.has(state)) return next('cancelled');
  if (event === 'expire' && (state === 'awaiting-consent' || state === 'keep-offered'))
    return next('expired');
  switch (`${state}:${event}`) {
    case 'awaiting-consent:consent-granted':
      return next('uploading');
    case 'awaiting-consent:consent-denied':
      return next('discarded');
    case 'uploading:upload-complete':
      return next('transcoding');
    case 'transcoding:transcode-ready':
      return next('streaming');
    case 'streaming:playback-ended':
      return next('keep-offered');
    case 'streaming:keep-transcode':
    case 'keep-offered:keep-transcode':
      return next('kept');
    case 'streaming:discard-transcode':
    case 'keep-offered:discard-transcode':
      return next('discarded');
    default:
      throw new RangeError(`Illegal transient-transcode transition ${state} + ${event}`);
  }
}

export function startTransientSession(consent: TransientConsent): TransientSession {
  if (consent === 'denied')
    throw new RangeError('Cannot start a transient transcode without upload consent');
  return {
    state: consent === 'granted' ? 'uploading' : 'awaiting-consent',
    purgeTransientSource: false,
    transcodeRetained: false,
  };
}
