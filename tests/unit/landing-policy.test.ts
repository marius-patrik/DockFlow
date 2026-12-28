import { describe, expect, test } from 'bun:test';
import {
  admissionDecision,
  landingDecision,
  MEGA_MIN_READY,
  SERIAL_MAX_READY,
} from '../../scripts/landing-policy';

describe('landing policy (ADR-0036 trigger table)', () => {
  test('serial at/below threshold, admission open', () => {
    for (const n of [0, 1, SERIAL_MAX_READY]) {
      const d = landingDecision(n);
      expect(d.mode).toBe('serial');
      expect(d.batches).toBe(0);
      expect(d.admissionOpen).toBe(true);
    }
  });
  test('batch above serial threshold, admission open', () => {
    for (const n of [SERIAL_MAX_READY + 1, MEGA_MIN_READY - 1]) {
      const d = landingDecision(n);
      expect(d.mode).toBe('batch');
      expect(d.batches).toBeGreaterThan(0);
      expect(d.command).toBe('bun run land');
      expect(d.admissionOpen).toBe(true);
    }
  });
  test('mega at/above threshold freezes production admission', () => {
    for (const n of [MEGA_MIN_READY, 51, 93]) {
      const d = landingDecision(n);
      expect(d.mode).toBe('mega');
      expect(d.batches).toBe(8);
      expect(d.command).toBe('bun run land --batches 8');
      expect(d.admissionOpen).toBe(false);
    }
  });
  test('admission: production frozen in mega, integration always allowed', () => {
    expect(admissionDecision({ readyPrs: 51, slug: 'p0-new-feature' }).allowed).toBe(false);
    expect(admissionDecision({ readyPrs: 51, slug: 'land-batch-x' }).allowed).toBe(true);
    expect(admissionDecision({ readyPrs: 51, slug: 'merge-queue-fix' }).allowed).toBe(true);
    expect(admissionDecision({ readyPrs: 3, slug: 'p0-new-feature' }).allowed).toBe(true);
  });
});
