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

export interface GlyphPos {
  char: string;
  x: number;
  y: number;
}

export interface LedgerEntry {
  box: string;
  method: string;
  date: string;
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
