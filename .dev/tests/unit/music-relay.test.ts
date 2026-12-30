import { describe, expect, test } from 'bun:test';
import {
  createRelaySession,
  planRelayStream,
  RELAY_CONSENT_TTL_MS,
  RELAY_OWNER_STALE_MS,
  type RelayPlanInput,
  relayProgress,
  transitionRelaySession,
} from '../../../packages/client/src/lib/music-relay';

const NOW = 1_800_000_000_000;

function input(overrides: Partial<RelayPlanInput> = {}): RelayPlanInput {
  return {
    owner: {
      deviceId: 'laptop',
      online: true,
      lastSeenAtMs: NOW - 1_000,
      consent: 'granted',
      consentGrantedAtMs: NOW - 60_000,
    },
    requestingDeviceId: 'phone',
    track: { sizeBytes: 10_000_000, bitrateKbps: 320, durationSec: 250 },
    nowMs: NOW,
    ...overrides,
  };
}

describe('music owner-device relay (PLAN 36)', () => {
  test('plan: granted consent + owner online is eligible at source bitrate', () => {
    const plan = planRelayStream(input());
    expect(plan.eligible).toBe(true);
    expect(plan.refusal).toBeNull();
    expect(plan.effectiveBitrateKbps).toBe(320);
    expect(plan.transcodeNeeded).toBe(false);
    expect(plan.estimatedBytes).toBe(10_000_000);
    expect(plan.remainingPeriodBytes).toBeNull();
    expect(plan.warnings).toEqual([]);
    expect(plan.steps).toEqual([
      'verify-owner-consent',
      'reserve-concurrent-slot',
      'open-relay-stream',
      'account-relayed-bytes',
      'release-slot-on-end',
    ]);
  });

  test('plan: bitrate cap transcodes down and shrinks the byte estimate', () => {
    const plan = planRelayStream(input({ caps: { maxBitrateKbps: 128 } }));
    expect(plan.eligible).toBe(true);
    expect(plan.effectiveBitrateKbps).toBe(128);
    expect(plan.transcodeNeeded).toBe(true);
    // 128 kbps * 250 s / 8 = 4,000,000 bytes, below the 10 MB source.
    expect(plan.estimatedBytes).toBe(4_000_000);
    expect(plan.steps).toContain('transcode-to-cap-bitrate');
  });

  test('plan: refusals are named and ordered (same-device, offline, stale)', () => {
    expect(planRelayStream(input({ requestingDeviceId: 'laptop' })).refusal).toBe('same-device');
    expect(
      planRelayStream(input({ owner: { deviceId: 'laptop', online: false, consent: 'granted' } }))
        .refusal,
    ).toBe('owner-offline');
    expect(
      planRelayStream(
        input({
          owner: {
            deviceId: 'laptop',
            online: true,
            consent: 'granted',
            lastSeenAtMs: NOW - RELAY_OWNER_STALE_MS - 1,
          },
        }),
      ).refusal,
    ).toBe('owner-stale');
    expect(planRelayStream(input({ track: { sizeBytes: 0 } })).refusal).toBe('invalid-track');
  });

  test('plan: consent denied / not yet asked / expired each refuse by name', () => {
    const owner = (consent: 'granted' | 'denied' | 'prompt', grantedAt?: number) => ({
      deviceId: 'laptop',
      online: true,
      consent,
      consentGrantedAtMs: grantedAt ?? null,
    });
    expect(planRelayStream(input({ owner: owner('denied') })).refusal).toBe('consent-denied');
    expect(planRelayStream(input({ owner: owner('prompt') })).refusal).toBe('consent-needed');
    expect(
      planRelayStream(input({ owner: owner('granted', NOW - RELAY_CONSENT_TTL_MS - 1) })).refusal,
    ).toBe('consent-expired');
    expect(
      planRelayStream(input({ owner: owner('granted', NOW - RELAY_CONSENT_TTL_MS + 1) })).eligible,
    ).toBe(true);
  });

  test('plan: concurrency and period caps refuse; near-cap warns instead', () => {
    expect(
      planRelayStream(input({ caps: { maxConcurrentStreams: 2, activeStreams: 2 } })).refusal,
    ).toBe('concurrent-cap-reached');
    expect(
      planRelayStream(input({ caps: { periodCapBytes: 5_000_000, periodUsedBytes: 5_000_000 } }))
        .refusal,
    ).toBe('period-cap-exhausted');
    const near = planRelayStream(
      input({ caps: { periodCapBytes: 12_000_000, periodUsedBytes: 5_000_000 } }),
    );
    expect(near.eligible).toBe(true);
    expect(near.warnings).toContain('period-cap-nearly-exhausted');
    expect(near.remainingPeriodBytes).toBe(0);
  });

  test('plan: metered / battery-saver / session-cap are warnings, not refusals', () => {
    const plan = planRelayStream(
      input({
        owner: {
          deviceId: 'laptop',
          online: true,
          consent: 'granted',
          metered: true,
          batterySaver: true,
        },
        caps: { sessionCapBytes: 1_000_000 },
      }),
    );
    expect(plan.eligible).toBe(true);
    expect(plan.warnings).toEqual([
      'metered-connection',
      'battery-saver',
      'session-cap-below-track',
    ]);
  });

  test('session: request -> approve -> stream -> suspend -> resume -> end', () => {
    let session = createRelaySession(planRelayStream(input()));
    expect(session.state).toBe('requested');
    session = transitionRelaySession(session, { type: 'approve' }).session;
    session = transitionRelaySession(session, { type: 'start' }).session;
    session = transitionRelaySession(session, { type: 'bytes', relayedBytes: 2_500_000 }).session;
    expect(relayProgress(session).percent).toBe(25);
    session = transitionRelaySession(session, { type: 'owner-offline' }).session;
    expect(session.state).toBe('suspended');
    session = transitionRelaySession(session, { type: 'owner-online' }).session;
    expect(session.state).toBe('streaming');
    session = transitionRelaySession(session, { type: 'end' }).session;
    expect(session.state).toBe('ended');
    expect(session.relayedBytes).toBe(2_500_000);
    expect(transitionRelaySession(session, { type: 'start' }).refusal).toBe('session-terminal');
  });

  test('session: invalid transitions and backwards bytes refuse, session unchanged', () => {
    const requested = createRelaySession(planRelayStream(input()));
    expect(transitionRelaySession(requested, { type: 'start' }).refusal).toBe('not-approved');
    expect(transitionRelaySession(requested, { type: 'owner-online' }).refusal).toBe(
      'not-suspended',
    );
    const denied = transitionRelaySession(requested, { type: 'deny' }).session;
    expect(denied.state).toBe('denied');
    expect(denied.endReason).toBe('consent-denied');

    let session = transitionRelaySession(requested, { type: 'approve' }).session;
    session = transitionRelaySession(session, { type: 'start' }).session;
    session = transitionRelaySession(session, { type: 'bytes', relayedBytes: 100 }).session;
    const backwards = transitionRelaySession(session, { type: 'bytes', relayedBytes: 50 });
    expect(backwards.refusal).toBe('bytes-not-monotonic');
    expect(backwards.session.relayedBytes).toBe(100);
  });

  test('session: a refused plan can never be approved', () => {
    const refused = createRelaySession(
      planRelayStream(input({ owner: { deviceId: 'laptop', online: true, consent: 'prompt' } })),
    );
    const attempt = transitionRelaySession(refused, { type: 'approve' });
    expect(attempt.refusal).toBe('consent-needed');
    expect(attempt.session.state).toBe('requested');
  });

  test('session: cap-exceeded ends with reason; progress reports cap state', () => {
    let session = createRelaySession(planRelayStream(input()));
    session = transitionRelaySession(session, { type: 'approve' }).session;
    session = transitionRelaySession(session, { type: 'start' }).session;
    session = transitionRelaySession(session, { type: 'bytes', relayedBytes: 3_000_000 }).session;
    const progress = relayProgress(session, 3_000_000);
    expect(progress.capReached).toBe(true);
    expect(progress.remainingSessionBytes).toBe(0);
    session = transitionRelaySession(session, { type: 'cap-exceeded' }).session;
    expect(session.state).toBe('ended');
    expect(session.endReason).toBe('cap-exceeded');
  });

  test('session: consent expiry terminates a live session by name', () => {
    let session = createRelaySession(planRelayStream(input()));
    session = transitionRelaySession(session, { type: 'approve' }).session;
    session = transitionRelaySession(session, { type: 'expire' }).session;
    expect(session.state).toBe('expired');
    expect(session.endReason).toBe('consent-expired');
  });
});
