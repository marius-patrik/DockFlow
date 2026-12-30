/**
 * Pure owner-device relay logic for music library residency (PLAN 36,
 * .agents/notes/requirements/music.md "Owner-device relay: other
 * devices stream from the owning client while it is online (consent,
 * caps)"): eligibility planning with owner consent and bandwidth /
 * concurrency / period caps, plus the relay session state machine
 * (request, approve/deny, stream, owner-offline suspend/resume, end,
 * consent expiry, cap termination) with byte accounting. Transport
 * (the actual byte relay between devices) stays in the server route;
 * this module decides whether a relay may run, at what bitrate, and
 * refuses invalid requests/transitions by name. Shared by the panel,
 * the server procedures (auto-MCP) and tests.
 */

export type RelayConsent = 'granted' | 'denied' | 'prompt';

export const DEFAULT_RELAY_MAX_CONCURRENT = 2;
export const MAX_RELAY_CONCURRENT = 16;
export const MIN_RELAY_BITRATE_KBPS = 32;
export const MAX_RELAY_BITRATE_KBPS = 10_000;
/** Consent older than this must be re-confirmed before relaying. */
export const RELAY_CONSENT_TTL_MS = 30 * 24 * 60 * 60 * 1000;
/** Owner last seen longer ago than this counts as stale, not online. */
export const RELAY_OWNER_STALE_MS = 90_000;

export interface RelayOwnerDevice {
  deviceId: string;
  online: boolean;
  /** Epoch ms the owner device was last seen; null when unknown. */
  lastSeenAtMs?: number | null | undefined;
  consent: RelayConsent;
  /** Epoch ms consent was granted; stale grants need re-confirmation. */
  consentGrantedAtMs?: number | null | undefined;
  /** Owner is on a metered connection (warning, not a refusal). */
  metered?: boolean | undefined;
  /** Owner device is in battery-saver mode (warning, not a refusal). */
  batterySaver?: boolean | undefined;
}

export interface RelayCaps {
  maxConcurrentStreams?: number | undefined;
  /** Relay streams the owner is already serving. */
  activeStreams?: number | undefined;
  /** Per-stream bitrate ceiling; null/undefined = source bitrate. */
  maxBitrateKbps?: number | null | undefined;
  /** Owner-set byte budget for the current period; null = unlimited. */
  periodCapBytes?: number | null | undefined;
  /** Bytes already relayed this period. */
  periodUsedBytes?: number | undefined;
  /** Per-session byte ceiling; null/undefined = no session ceiling. */
  sessionCapBytes?: number | null | undefined;
}

export interface RelayPlanInput {
  owner: RelayOwnerDevice;
  requestingDeviceId: string;
  track: {
    sizeBytes: number;
    bitrateKbps?: number | null | undefined;
    durationSec?: number | null | undefined;
  };
  caps?: RelayCaps | undefined;
  /** Epoch ms "now" for staleness/consent-age checks; defaults to 0 = skip. */
  nowMs?: number | undefined;
}

export interface RelayPlan {
  eligible: boolean;
  /**
   * Named refusal (`same-device`, `owner-offline`, `owner-stale`,
   * `consent-denied`, `consent-needed`, `consent-expired`,
   * `concurrent-cap-reached`, `period-cap-exhausted`, `invalid-track`);
   * null when eligible.
   */
  refusal: string | null;
  /** Bitrate the relay would stream at after caps; 0 when refused. */
  effectiveBitrateKbps: number;
  /** True when the cap forces the owner/server to transcode down. */
  transcodeNeeded: boolean;
  /** Bytes one full play would relay at the effective bitrate. */
  estimatedBytes: number;
  /** Period budget left after this play; null when unlimited. */
  remainingPeriodBytes: number | null;
  /** Non-blocking warnings (`metered-connection`, `battery-saver`,
   * `period-cap-nearly-exhausted`, `session-cap-below-track`). */
  warnings: string[];
  /** Ordered steps a transport executes for an eligible relay. */
  steps: string[];
}

function clampConcurrent(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) return DEFAULT_RELAY_MAX_CONCURRENT;
  return Math.min(MAX_RELAY_CONCURRENT, Math.max(1, Math.floor(value)));
}

function nonNegative(value: number | undefined | null): number {
  return value !== undefined && value !== null && Number.isFinite(value) && value > 0
    ? Math.floor(value)
    : 0;
}

/** First blocking refusal for a relay request, in priority order. */
function relayRefusal(input: RelayPlanInput, caps: RelayCaps, nowMs: number): string | null {
  if (!Number.isFinite(input.track.sizeBytes) || input.track.sizeBytes <= 0) {
    return 'invalid-track';
  }
  if (input.requestingDeviceId !== '' && input.requestingDeviceId === input.owner.deviceId) {
    return 'same-device';
  }
  if (!input.owner.online) return 'owner-offline';
  const lastSeen = input.owner.lastSeenAtMs;
  if (nowMs > 0 && lastSeen !== undefined && lastSeen !== null) {
    if (nowMs - lastSeen > RELAY_OWNER_STALE_MS) return 'owner-stale';
  }
  if (input.owner.consent === 'denied') return 'consent-denied';
  if (input.owner.consent !== 'granted') return 'consent-needed';
  const grantedAt = input.owner.consentGrantedAtMs;
  if (nowMs > 0 && grantedAt !== undefined && grantedAt !== null) {
    if (nowMs - grantedAt > RELAY_CONSENT_TTL_MS) return 'consent-expired';
  }
  if (nonNegative(caps.activeStreams) >= clampConcurrent(caps.maxConcurrentStreams)) {
    return 'concurrent-cap-reached';
  }
  return null;
}

export function planRelayStream(input: RelayPlanInput): RelayPlan {
  const caps = input.caps ?? {};
  const nowMs = input.nowMs ?? 0;
  const refuse = (refusal: string): RelayPlan => ({
    eligible: false,
    refusal,
    effectiveBitrateKbps: 0,
    transcodeNeeded: false,
    estimatedBytes: 0,
    remainingPeriodBytes:
      caps.periodCapBytes === undefined || caps.periodCapBytes === null
        ? null
        : Math.max(0, nonNegative(caps.periodCapBytes) - nonNegative(caps.periodUsedBytes)),
    warnings: [],
    steps: [],
  });
  const refusal = relayRefusal(input, caps, nowMs);
  if (refusal !== null) return refuse(refusal);

  const sizeBytes = Math.floor(input.track.sizeBytes);
  const sourceBitrate = nonNegative(input.track.bitrateKbps);
  const capBitrate =
    caps.maxBitrateKbps === undefined || caps.maxBitrateKbps === null
      ? 0
      : Math.min(
          MAX_RELAY_BITRATE_KBPS,
          Math.max(MIN_RELAY_BITRATE_KBPS, Math.floor(caps.maxBitrateKbps)),
        );
  const effectiveBitrateKbps =
    sourceBitrate > 0 && capBitrate > 0
      ? Math.min(sourceBitrate, capBitrate)
      : sourceBitrate > 0
        ? sourceBitrate
        : capBitrate;
  const transcodeNeeded = sourceBitrate > 0 && capBitrate > 0 && capBitrate < sourceBitrate;
  const durationSec = nonNegative(input.track.durationSec);
  const estimatedBytes =
    transcodeNeeded && durationSec > 0
      ? Math.min(sizeBytes, Math.ceil((effectiveBitrateKbps * 1000 * durationSec) / 8))
      : sizeBytes;

  const periodCap =
    caps.periodCapBytes === undefined || caps.periodCapBytes === null
      ? null
      : nonNegative(caps.periodCapBytes);
  const periodRemaining =
    periodCap === null ? null : Math.max(0, periodCap - nonNegative(caps.periodUsedBytes));
  if (periodRemaining !== null && periodRemaining <= 0) {
    return refuse('period-cap-exhausted');
  }

  const warnings: string[] = [];
  if (input.owner.metered) warnings.push('metered-connection');
  if (input.owner.batterySaver) warnings.push('battery-saver');
  if (periodRemaining !== null && periodRemaining < estimatedBytes) {
    warnings.push('period-cap-nearly-exhausted');
  }
  const sessionCap =
    caps.sessionCapBytes === undefined || caps.sessionCapBytes === null
      ? null
      : nonNegative(caps.sessionCapBytes);
  if (sessionCap !== null && sessionCap > 0 && sessionCap < estimatedBytes) {
    warnings.push('session-cap-below-track');
  }

  return {
    eligible: true,
    refusal: null,
    effectiveBitrateKbps,
    transcodeNeeded,
    estimatedBytes,
    remainingPeriodBytes:
      periodRemaining === null ? null : Math.max(0, periodRemaining - estimatedBytes),
    warnings,
    steps: [
      'verify-owner-consent',
      'reserve-concurrent-slot',
      ...(transcodeNeeded ? ['transcode-to-cap-bitrate'] : []),
      'open-relay-stream',
      'account-relayed-bytes',
      'release-slot-on-end',
    ],
  };
}

export type RelaySessionState =
  'requested' | 'approved' | 'streaming' | 'suspended' | 'denied' | 'ended' | 'expired';

export interface RelaySession {
  state: RelaySessionState;
  plan: RelayPlan;
  /** Bytes relayed so far this session (monotonic). */
  relayedBytes: number;
  /** Why the session ended/expired/was denied; null while live. */
  endReason: string | null;
}

export function createRelaySession(plan: RelayPlan): RelaySession {
  return { state: 'requested', plan, relayedBytes: 0, endReason: null };
}

export type RelaySessionEvent =
  | { type: 'approve' }
  | { type: 'deny' }
  | { type: 'start' }
  | { type: 'bytes'; relayedBytes: number }
  | { type: 'owner-offline' }
  | { type: 'owner-online' }
  | { type: 'end' }
  | { type: 'expire' }
  | { type: 'cap-exceeded' };

export interface RelayTransition {
  session: RelaySession;
  /** Named refusal; the session is returned unchanged when set. */
  refusal: string | null;
}

const TERMINAL: ReadonlySet<RelaySessionState> = new Set(['denied', 'ended', 'expired']);

/**
 * One session step. Inputs are never mutated; invalid transitions
 * (starting before approval, resuming a session that never suspended,
 * anything on a terminal session, byte counts going backwards) refuse
 * by name instead of silently no-opping. A refused plan can never be
 * approved or started.
 */
export function transitionRelaySession(
  session: RelaySession,
  event: RelaySessionEvent,
): RelayTransition {
  const refuse = (refusal: string): RelayTransition => ({ session, refusal });
  const go = (next: Partial<RelaySession>): RelayTransition => ({
    session: { ...session, ...next },
    refusal: null,
  });
  if (TERMINAL.has(session.state)) return refuse('session-terminal');
  switch (event.type) {
    case 'approve':
      if (session.state !== 'requested') return refuse('not-requested');
      if (!session.plan.eligible) return refuse(session.plan.refusal ?? 'plan-refused');
      return go({ state: 'approved' });
    case 'deny':
      if (session.state !== 'requested') return refuse('not-requested');
      return go({ state: 'denied', endReason: 'consent-denied' });
    case 'start':
      if (session.state !== 'approved') return refuse('not-approved');
      return go({ state: 'streaming' });
    case 'bytes': {
      if (session.state !== 'streaming') return refuse('not-streaming');
      if (!Number.isFinite(event.relayedBytes) || event.relayedBytes < session.relayedBytes) {
        return refuse('bytes-not-monotonic');
      }
      return go({ relayedBytes: Math.floor(event.relayedBytes) });
    }
    case 'owner-offline':
      if (session.state !== 'streaming' && session.state !== 'approved') {
        return refuse('not-active');
      }
      return go({ state: 'suspended' });
    case 'owner-online':
      if (session.state !== 'suspended') return refuse('not-suspended');
      return go({ state: 'streaming' });
    case 'end':
      return go({ state: 'ended', endReason: 'ended' });
    case 'expire':
      return go({ state: 'expired', endReason: 'consent-expired' });
    case 'cap-exceeded':
      if (session.state !== 'streaming' && session.state !== 'suspended') {
        return refuse('not-active');
      }
      return go({ state: 'ended', endReason: 'cap-exceeded' });
  }
}

export interface RelayProgress {
  relayedBytes: number;
  estimatedBytes: number;
  /** 0..100, one decimal, capped at 100. */
  percent: number;
  /** Session-cap budget left; null when no session cap applies. */
  remainingSessionBytes: number | null;
  /** True once relayed bytes reach the session cap. */
  capReached: boolean;
}

/** Byte accounting against the plan estimate and the session cap. */
export function relayProgress(
  session: RelaySession,
  sessionCapBytes?: number | null,
): RelayProgress {
  const estimatedBytes = session.plan.estimatedBytes;
  const cap =
    sessionCapBytes === undefined || sessionCapBytes === null ? null : nonNegative(sessionCapBytes);
  return {
    relayedBytes: session.relayedBytes,
    estimatedBytes,
    percent:
      estimatedBytes > 0
        ? Math.min(100, Math.round((session.relayedBytes / estimatedBytes) * 1000) / 10)
        : 0,
    remainingSessionBytes: cap === null ? null : Math.max(0, cap - session.relayedBytes),
    capReached: cap !== null && cap > 0 && session.relayedBytes >= cap,
  };
}
