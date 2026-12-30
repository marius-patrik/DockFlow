import { describe, expect, test } from 'bun:test';
import {
  accessibilityCatalogue,
  accessibilityGate,
  announcementFor,
  applyAltText,
  checkAccessibility,
  collectAltTextTargets,
  contrastRatio,
  designateTableHeader,
  generateAltDescription,
  headingTree,
  isValidLanguageTag,
  normalizeA11yMetadata,
  normalizeA11ySettings,
  parseWebVtt,
  readingOrder,
  structureTree,
  validateCaptions,
} from '../../../packages/client/src/lib/document/accessibility';

const text = (value: string, marks?: unknown[]) => ({
  type: 'text',
  text: value,
  ...(marks ? { marks } : {}),
});
const para = (...content: unknown[]) => ({ type: 'paragraph', content });
const heading = (level: number, value: string) => ({
  type: 'heading',
  attrs: { level },
  content: [text(value)],
});
const cell = (value: string, header = false, attrs?: Record<string, unknown>) => ({
  type: header ? 'tableHeader' : 'tableCell',
  ...(attrs ? { attrs } : {}),
  content: [para(text(value))],
});
const row = (...cells: unknown[]) => ({ type: 'tableRow', content: cells });

const goodDoc = {
  type: 'doc',
  content: [
    heading(1, 'Report'),
    heading(2, 'Results'),
    para(
      text('Body text with a '),
      text('detailed results page', [
        { type: 'link', attrs: { href: 'https://example.com/results' } },
      ]),
    ),
    {
      type: 'image',
      attrs: {
        src: 'chart.png',
        pictureFormat: { altText: 'Bar chart of quarterly sales', decorative: false },
      },
    },
    {
      type: 'table',
      content: [row(cell('Quarter', true), cell('Sales', true)), row(cell('Q1'), cell('10'))],
    },
  ],
};

const badDoc = {
  type: 'doc',
  content: [
    heading(1, 'Report'),
    heading(3, ''),
    para(text('click here', [{ type: 'link', attrs: { href: 'https://example.com' } }])),
    para(text('faint', [{ type: 'textStyle', attrs: { color: '#bbbbbb' } }])),
    para(text('too    many spaces')),
    { type: 'image', attrs: { src: 'IMG_2041.png' } },
    {
      type: 'documentChart',
      attrs: {
        chart: { title: 'Sales', series: [{ name: 'Q1' }], altText: 'IMG_2041.png' },
        arrange: { wrap: 'square', zOrder: 2 },
      },
    },
    {
      type: 'table',
      content: [row(cell('A', false, { colspan: 2 }), cell('')), row(cell(''), cell(''))],
    },
    { type: 'documentVideo', attrs: { src: 'clip.mp4' } },
  ],
};

describe('document accessibility (§17)', () => {
  test('clean document passes with a perfect score', () => {
    const report = checkAccessibility(goodDoc, { title: 'Report', language: 'en-GB' });
    expect(report.issues).toEqual([]);
    expect(report.summary).toEqual({ errors: 0, warnings: 0, tips: 0, score: 100 });
  });

  test('checker flags every rule family with guidance', () => {
    const report = checkAccessibility(badDoc, {});
    const rules = new Set(report.issues.map((issue) => issue.rule));
    for (const rule of [
      'missing-title',
      'missing-language',
      'heading-order',
      'empty-heading',
      'link-text',
      'colour-contrast',
      'repeated-blanks',
      'missing-alt-text',
      'alt-text-filename',
      'floating-object',
      'reading-order',
      'missing-table-header',
      'merged-cells',
      'blank-table-row-column',
      'missing-captions',
    ]) {
      expect(rules.has(rule)).toBe(true);
    }
    expect(report.summary.errors).toBeGreaterThan(0);
    expect(report.summary.score).toBeLessThan(100);
    expect(report.issues.map((issue) => issue.guidance.length)).toEqual([
      70, 90, 80, 90, 73, 72, 53, 73, 77, 69, 71, 79, 81, 83, 83, 78, 83,
    ]);
    for (const issue of report.issues) {
      expect(issue.title.length).toBeGreaterThan(0);
    }
    // Errors sort before warnings before tips.
    const ranks = report.issues.map((issue) =>
      issue.severity === 'error' ? 0 : issue.severity === 'warning' ? 1 : 2,
    );
    expect([...ranks].sort((a, b) => a - b)).toEqual(ranks);
  });

  test('alt targets cover every object kind and apply writes back', () => {
    const doc = {
      type: 'doc',
      content: [
        { type: 'image', attrs: { src: 'a.png' } },
        { type: 'documentShape', attrs: { shape: { shapeId: 'rect', text: '' } } },
        { type: 'documentChart', attrs: { chart: { title: 'T', series: [] } } },
        { type: 'documentSmartArt', attrs: { smartArt: { layoutId: 'list' } } },
        { type: 'documentDrawing', attrs: { drawing: { strokes: [] } } },
        { type: 'table', content: [row(cell('A', true))] },
        { type: 'equation', attrs: { source: 'x^2' } },
        { type: 'documentVideo', attrs: { src: 'v.mp4', captions: 'WEBVTT' } },
        { type: 'documentModel3d', attrs: { src: 'm.glb' } },
      ],
    };
    const targets = collectAltTextTargets(doc);
    expect(targets.map((target) => target.kind)).toEqual([
      'picture',
      'shape',
      'chart',
      'smartart',
      'drawing',
      'table',
      'equation',
      'video',
      'model3d',
    ]);
    const updated = applyAltText(doc, targets[0]!.path, {
      title: 'Sales',
      description: 'Sales rose in Q1',
      decorative: false,
    }) as typeof doc;
    expect(collectAltTextTargets(updated)[0]!.alt.description).toBe('Sales rose in Q1');
    // Original doc is untouched.
    expect(collectAltTextTargets(doc)[0]!.alt.description).toBe('');
    const chartUpdated = applyAltText(doc, targets[2]!.path, {
      description: 'Chart of sales',
      decorative: true,
    }) as typeof doc;
    expect(collectAltTextTargets(chartUpdated)[2]!.alt.decorative).toBe(true);
    // Decorative objects are skipped by checker + reading order.
    const report = checkAccessibility(chartUpdated, { title: 'T', language: 'en' });
    expect(
      report.issues.some(
        (issue) => issue.rule === 'missing-alt-text' && issue.targetLabel.startsWith('Chart'),
      ),
    ).toBe(false);
  });

  test('generated descriptions use caption, chart data, shape text, file name', () => {
    expect(
      generateAltDescription({ kind: 'picture', context: { caption: 'Figure 1: The team' } }),
    ).toEqual({ description: 'The team', confidence: 'high', basis: 'caption' });
    expect(
      generateAltDescription({
        kind: 'chart',
        context: { chartTitle: 'Sales', seriesNames: ['Q1', 'Q2'] },
      }).description,
    ).toContain('Q1, Q2');
    expect(
      generateAltDescription({ kind: 'shape', context: { shapeText: 'Warning' } }).description,
    ).toBe('Warning');
    expect(
      generateAltDescription({ kind: 'picture', context: { fileName: 'team-photo.png' } })
        .description,
    ).toBe('Team photo');
    expect(generateAltDescription({ kind: 'picture', context: {} }).confidence).toBe('low');
  });

  test('heading tree nests and reading order announces alt text', () => {
    const tree = headingTree(goodDoc);
    expect(tree).toHaveLength(1);
    expect(tree[0]!.children[0]!.text).toBe('Results');
    const order = readingOrder(goodDoc);
    expect(order[0]!.label).toBe('Heading 1: Report');
    expect(order.some((entry) => entry.label.includes('Bar chart of quarterly sales'))).toBe(true);
    expect(order.some((entry) => entry.kind === 'table' && entry.label.includes('2 rows'))).toBe(
      true,
    );
  });

  test('table header designation and structure manifest', () => {
    const doc = {
      type: 'doc',
      content: [
        heading(1, 'Data'),
        { type: 'table', content: [row(cell('A'), cell('B')), row(cell('1'), cell('2'))] },
      ],
    };
    const fixed = designateTableHeader(doc, [1]) as typeof doc;
    const report = checkAccessibility(fixed, { title: 'Data', language: 'cs' });
    expect(report.issues.some((issue) => issue.rule === 'missing-table-header')).toBe(false);
    const structure = structureTree(goodDoc, { title: 'Report', language: 'en' });
    expect(structure.tag).toBe('Document');
    expect(structure.lang).toBe('en');
    const tags = (structure.children ?? []).map((child) => child.tag);
    expect(tags).toContain('H1');
    expect(tags).toContain('Figure');
    expect(tags).toContain('Table');
    const table = (structure.children ?? []).find((child) => child.tag === 'Table');
    expect(table!.children![0]!.children![0]!.tag).toBe('TH');
  });

  test('contrast ratio matches WCAG reference values', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBe(21);
    expect(contrastRatio('#ffffff', '#ffffff')).toBe(1);
    expect(contrastRatio('#767676', '#ffffff')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio('red', '#ffffff')).toBe(21);
  });

  test('WebVTT captions parse and validate', () => {
    const vtt = 'WEBVTT\n\n00:00.000 --> 00:02.500\nHello\n\n00:02.500 --> 00:04.000\nWorld\n';
    expect(parseWebVtt(vtt)).toHaveLength(2);
    const result = validateCaptions(vtt, 8);
    expect(result.valid).toBe(true);
    expect(result.coveragePercent).toBe(50);
    expect(validateCaptions('not captions').valid).toBe(false);
    expect(validateCaptions('WEBVTT\n\n00:05.000 --> 00:04.000\nBackwards\n').valid).toBe(false);
  });

  test('metadata, settings, announcements, gate and catalogue normalise junk', () => {
    expect(normalizeA11yMetadata({ title: '  T  ', language: 'sk', author: 3 })).toEqual({
      title: 'T',
      language: 'sk',
      author: '',
    });
    expect(isValidLanguageTag('en-GB')).toBe(true);
    expect(isValidLanguageTag('english please')).toBe(false);
    expect(normalizeA11ySettings(null).announcements).toBe(true);
    expect(announcementFor({ kind: 'selection', text: 'Hello' })).toBe('Selected: Hello');
    expect(announcementFor({ kind: 'check-complete', errors: 1, warnings: 2, tips: 3 })).toContain(
      '1 errors',
    );
    const report = checkAccessibility(badDoc, {});
    expect(accessibilityGate(report, { checkOnSave: true }, 'save').remind).toBe(true);
    expect(accessibilityGate(report, { checkOnSave: false }, 'save').remind).toBe(false);
    expect(accessibilityGate(report, { checkOnExport: true }, 'save').remind).toBe(false);
    expect(accessibilityCatalogue().rules.map((rule) => rule.id)).toEqual([
      'missing-alt-text',
      'alt-text-filename',
      'alt-text-long',
      'alt-text-redundant',
      'missing-table-header',
      'merged-cells',
      'blank-table-row-column',
      'heading-order',
      'empty-heading',
      'no-headings',
      'missing-title',
      'missing-language',
      'link-text',
      'colour-contrast',
      'repeated-blanks',
      'floating-object',
      'reading-order',
      'missing-captions',
    ]);
  });
});
