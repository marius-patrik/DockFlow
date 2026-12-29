/** Parity §28 verification harness (slice 34). Pure engine: fixture corpus
 * catalogue, round-trip/visual/colour/type diffs, named-verification ledger,
 * regression manifest and deterministic performance fixtures. Generated
 * fixtures state provenance; Illustrator-authored corpus acquisition is a
 * named partial, never faked. */
import { canonicalSerialize, contentHash, roundTripDiff } from './format-fidelity';

export interface FixtureEntry {
  id: string;
  section: number;
  format: string;
  provenance: 'generated' | 'illustrator-authored';
  covers: string;
}
const SECTIONS = [
  'lifecycle',
  'artboards',
  'drawing',
  'shapes',
  'selection',
  'path-ops',
  'appearance',
  'colour',
  'stroke',
  'type',
  'brushes',
  'symbols',
  'layers',
  'transforms',
  'placed',
  'masks',
  'effects',
  'perspective',
  'variables',
  'automation',
  'print',
  'web',
  'workspace',
  'accessibility',
  'i18n',
  'formats',
];
export const FIXTURE_CORPUS: FixtureEntry[] = SECTIONS.flatMap((name, i) =>
  ['ai', 'eps', 'svg', 'pdf'].map((format) => ({
    id: `${name}.${format}`,
    section: i + 1,
    format,
    provenance: 'generated' as const,
    covers: name,
  })),
);
export function corpusCoverage(corpus: FixtureEntry[] = FIXTURE_CORPUS) {
  const sections = new Set(corpus.map((f) => f.section));
  const formats = new Set(corpus.map((f) => f.format));
  return {
    fixtures: corpus.length,
    sections: sections.size,
    formats: [...formats].sort(),
    illustratorAuthored: corpus.filter((f) => f.provenance === 'illustrator-authored').length,
    complete: sections.size >= 26 && formats.size >= 4,
  };
}
export function roundTripHarness(before: unknown, after: unknown) {
  const diff = roundTripDiff(before, after);
  return {
    ...diff,
    hashBefore: contentHash(canonicalSerialize(before ?? null)),
    hashAfter: contentHash(canonicalSerialize(after ?? null)),
    byteStable: canonicalSerialize(before ?? null) === canonicalSerialize(after ?? null),
  };
}
const clampByte = (n: unknown) => Math.max(0, Math.min(255, Math.round(Number(n) || 0)));
export function visualDiff(a: number[], b: number[], tolerance = 0) {
  const len = Math.min(a.length, b.length);
  let differing = 0;
  let maxDelta = 0;
  let sum = 0;
  for (let i = 0; i < len; i++) {
    const d = Math.abs(clampByte(a[i]) - clampByte(b[i]));
    if (d > tolerance) differing++;
    maxDelta = Math.max(maxDelta, d);
    sum += d;
  }
  const pixels = Math.floor(len / 4);
  return {
    pixels,
    differingChannels: differing,
    maxDelta,
    meanDelta: len ? sum / len : 0,
    identical: differing === 0 && a.length === b.length,
    sizeMismatch: a.length !== b.length,
  };
}
export function plateDiff(a: Record<string, number[]>, b: Record<string, number[]>, tolerance = 0) {
  const plates = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
  const perPlate = plates.map((plate) => ({
    plate,
    ...visualDiff(
      (a[plate] ?? []).flatMap((v) => [v, v, v, 255]),
      (b[plate] ?? []).flatMap((v) => [v, v, v, 255]),
      tolerance,
    ),
  }));
  return { plates: perPlate, identical: perPlate.every((p) => p.identical) };
}
export interface GlyphPos {
  char: string;
  x: number;
  y: number;
}
export function typeDiff(a: GlyphPos[], b: GlyphPos[], tolerance = 0.01) {
  const len = Math.min(a.length, b.length);
  let maxDelta = 0;
  let mismatched = Math.abs(a.length - b.length);
  for (let i = 0; i < len; i++) {
    const glyphA = a[i];
    const glyphB = b[i];
    if (!glyphA || !glyphB) continue;
    const d = Math.hypot(glyphA.x - glyphB.x, glyphA.y - glyphB.y);
    maxDelta = Math.max(maxDelta, d);
    if (d > tolerance || glyphA.char !== glyphB.char) mismatched++;
  }
  return { glyphs: len, mismatched, maxDelta, identical: mismatched === 0 };
}
export interface LedgerEntry {
  box: string;
  method: string;
  date: string;
}
export function validateLedger(entries: LedgerEntry[]) {
  const invalid = entries.filter(
    (e) => !e.box?.trim() || !e.method?.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(e.date ?? ''),
  );
  return { entries: entries.length, invalid: invalid.length, ok: invalid.length === 0 };
}
export const REGRESSION_SUITE = [
  'illustrator-smoke',
  'unit:illustrator-*',
  'i18n-parity',
  'headless:vector-panel',
  'round-trip:svg',
  'visual:render-diff',
  'colour:plates',
  'type:glyphs',
];
export function performanceFixture(objects = 10_000) {
  const count = Math.max(0, Math.min(100_000, Math.floor(objects) || 0));
  const items = Array.from({ length: count }, (_, i) => ({
    id: `obj-${i}`,
    kind: i % 7 === 0 ? 'mesh' : i % 5 === 0 ? 'gradient' : 'path',
    x: (i * 37) % 2000,
    y: (i * 91) % 2000,
  }));
  return {
    objects: count,
    meshes: items.filter((i) => i.kind === 'mesh').length,
    gradients: items.filter((i) => i.kind === 'gradient').length,
    hash: contentHash(canonicalSerialize(items)),
    budgets: { dragFrameMs: 16, selectionMs: 50, panelOpenMs: 100 },
  };
}
export function budgetVerdict(measured: Record<string, number>) {
  const budgets = performanceFixture(0).budgets;
  const checks = Object.entries(budgets).map(([key, budget]) => ({
    key,
    budget,
    measured: measured[key] ?? null,
    pass: measured[key] !== undefined && measured[key] <= budget,
  }));
  return { checks, pass: checks.every((c) => c.pass) };
}
