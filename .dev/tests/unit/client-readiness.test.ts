import { describe, expect, test } from 'bun:test';
import {
  type ClientReadinessEvidence,
  clientReadinessVerdict,
} from '../../scripts/client-readiness';

const ready: ClientReadinessEvidence = {
  healthOk: true,
  rootStatus: 200,
  version: '0.1.4772',
  expectedVersion: '0.1.4772',
  signedIn: true,
  panelsChecked: 24,
  panelsTotal: 24,
  consoleErrors: 0,
  latencyMedianMs: 42,
};

describe('client readiness gate', () => {
  test('hands the client over when every criterion has evidence', () => {
    const verdict = clientReadinessVerdict(ready);
    expect(verdict.ready).toBe(true);
    expect(verdict.blockers).toEqual([]);
    expect(verdict.summary).toContain('0.1.4772');
    expect(verdict.summary).toContain('24/24');
    expect(verdict.summary).toContain('latency 42ms');
  });

  test('names each missing criterion as a blocker', () => {
    const verdict = clientReadinessVerdict({
      ...ready,
      healthOk: false,
      rootStatus: 502,
      version: '0.1.4642',
      signedIn: false,
      panelsChecked: 3,
      consoleErrors: 2,
      latencyMedianMs: 180,
    });
    expect(verdict.ready).toBe(false);
    expect(verdict.blockers).toHaveLength(6);
    expect(verdict.summary).toContain('not current dev');
    expect(verdict.summary).toContain('panels checked 3/24');
  });

  test('unmeasured version and latency block the handoff', () => {
    const verdict = clientReadinessVerdict({
      ...ready,
      version: null,
      latencyMedianMs: null,
    });
    expect(verdict.ready).toBe(false);
    expect(verdict.blockers).toEqual([
      'served client version unmeasured',
      'interaction latency unmeasured',
    ]);
  });
});
