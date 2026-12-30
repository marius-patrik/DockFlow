/**
 * Property tests (.agents/notes/plans/autonomy.md): invariants over seeded-random
 * inputs, no new dependency. Seed is fixed; a failure prints the case so
 * it replays deterministically. (fast-check adoption is a dependency
 * decision for the owner — see autonomy plan.)
 */
import { describe, expect, test } from 'bun:test';
import { capContextItem } from '../../../packages/client/src/lib/cap-context-item';
import { capContextItems } from '../../../packages/client/src/lib/cap-context-items';
import { parseCssColor } from '../../../packages/client/src/lib/color/parse-css-color';
import { rgbaToHex } from '../../../packages/client/src/lib/color/rgba-to-hex';
import { contextBodyBytes } from '../../../packages/client/src/lib/context-body-bytes';
import {
  CONTEXT_ITEM_CAP_BYTES,
  CONTEXT_SEND_CAP_BYTES,
} from '../../../packages/client/src/lib/context-bus-core';
import { changeCase } from '../../../packages/client/src/lib/document/change-case';
import { makeContextItem } from '../../../packages/client/src/lib/make-context-item';
import { fingerprint } from '../../scripts/fingerprint';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261227);
const int = (max: number) => Math.floor(rand() * max);

describe('property: colour hex round-trip', () => {
  test('rgba -> hex -> parse preserves channels (500 cases)', () => {
    for (let i = 0; i < 500; i++) {
      const rgba = { r: int(256), g: int(256), b: int(256), a: 1 };
      const parsed = parseCssColor(rgbaToHex(rgba));
      expect(parsed, JSON.stringify(rgba)).toEqual(rgba);
    }
  });
});

describe('property: changeCase', () => {
  const alphabet = 'abcXYZ áčďéíľňóšťúýž 0123.,!?';
  const randomText = () =>
    Array.from({ length: int(60) }, () => alphabet[int(alphabet.length)]).join('');
  test('upper/lower are idempotent and mutually absorbing (500 cases)', () => {
    for (let i = 0; i < 500; i++) {
      const text = randomText();
      const upper = changeCase(text, 'upper');
      expect(changeCase(upper, 'upper')).toBe(upper);
      const lower = changeCase(text, 'lower');
      expect(changeCase(lower, 'lower')).toBe(lower);
      expect(changeCase(upper, 'lower')).toBe(lower);
    }
  });
});

describe('property: context caps hold for arbitrary bodies', () => {
  const item = (body: string) =>
    makeContextItem({
      kind: 'text',
      label: 'p',
      source: { panelId: 'test', targetType: 'text' },
      body,
    });
  test('capContextItem never exceeds cap, incl. multibyte (300 cases)', () => {
    const glyphs = ['a', 'á', '€', '😀', '\n'];
    for (let i = 0; i < 300; i++) {
      const body = Array.from({ length: int(120_000) }, () => glyphs[int(glyphs.length)]).join('');
      const capped = capContextItem(item(body));
      expect(contextBodyBytes(capped.body)).toBeLessThanOrEqual(CONTEXT_ITEM_CAP_BYTES);
      if (contextBodyBytes(body) <= CONTEXT_ITEM_CAP_BYTES) expect(capped.body).toBe(body);
    }
  }, 30_000);
  test('capContextItems total never exceeds send cap (100 cases)', () => {
    for (let i = 0; i < 100; i++) {
      const items = Array.from({ length: 1 + int(10) }, () => item('x'.repeat(int(150_000))));
      const total = capContextItems(items).reduce((s, it) => s + contextBodyBytes(it.body), 0);
      expect(total).toBeLessThanOrEqual(CONTEXT_SEND_CAP_BYTES);
    }
  });
});

describe('property: failure fingerprint invariance', () => {
  test('volatile bits never change the fingerprint (200 cases)', () => {
    for (let i = 0; i < 200; i++) {
      const base = `Error: assertion failed in module-${int(5)}`;
      const a = fingerprint(
        `${base} at 2026-12-27T1${int(10)}:00:00Z :${3000 + int(900)} ${int(900)}ms`,
      );
      const b = fingerprint(
        `${base} at 2027-01-01T0${int(10)}:00:00Z :${3000 + int(900)} ${int(900)}ms`,
      );
      expect(a).toBe(b);
    }
  });
});
