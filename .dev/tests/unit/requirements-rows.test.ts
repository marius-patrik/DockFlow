import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { collectParityCounts, totalParityCounts } from '../../scripts/parity-count';
import {
  assignMissingIds,
  loadRequirements,
  parseRequirementsFile,
  REQUIREMENTS_INDEX,
  renderRequirementsIndex,
  requirementsTotals,
  validateRequirements,
} from '../../scripts/requirements-rows';

const root = path.resolve(import.meta.dir, '../../..');
const FILE = '.agents/requirements/demo.md';

function codes(source: string, file = FILE): string[] {
  return validateRequirements([parseRequirementsFile(file, source)]).map((d) => d.code);
}

describe('requirements row schema (issue #1814)', () => {
  test('every block kind is enumerated and classified, prose included', () => {
    const parsed = parseRequirementsFile(
      FILE,
      [
        '---',
        'title: Demo',
        'status: implemented',
        'updated: 2026-12-31',
        '# req:demo-0001',
        '---',
        '',
        '# Demo <!-- req:demo-0002 -->',
        '',
        'Prose outside any row still counts. <!-- req:demo-0003 -->',
        'Second wrapped line.',
        '',
        '- [x] done thing <!-- req:demo-0004 -->',
        '- [ ] open thing <!-- req:demo-0005 -->',
        '  wrapped continuation',
        '- plain bullet <!-- req:demo-0006 -->',
        '1. numbered <!-- req:demo-0007 -->',
        '',
        '> quoted note <!-- req:demo-0008 -->',
        '',
        '<!-- req:demo-0009 -->',
        '',
        '| a | b |',
        '| - | - |',
        '',
        '<!-- req:demo-0010 -->',
        '',
        '```ts',
        'const x = 1;',
        '```',
        '',
        '<!-- req:demo-0011 -->',
        '',
        '---',
        '',
      ].join('\n'),
    );
    expect(parsed.diagnostics).toEqual([]);
    expect(validateRequirements([parsed])).toEqual([]);
    expect(parsed.rows.map((r) => [r.id, r.kind, r.state])).toEqual([
      ['demo-0001', 'frontmatter', 'none'],
      ['demo-0002', 'heading', 'none'],
      ['demo-0003', 'prose', 'none'],
      ['demo-0004', 'checkbox', 'done'],
      ['demo-0005', 'checkbox', 'open'],
      ['demo-0006', 'bullet', 'none'],
      ['demo-0007', 'numbered', 'none'],
      ['demo-0008', 'quote', 'none'],
      ['demo-0009', 'table', 'none'],
      ['demo-0010', 'code', 'none'],
      ['demo-0011', 'rule', 'none'],
    ]);
    expect(parsed.rows[4]?.text).toContain('wrapped continuation');
    expect(parsed.rows[4]?.section).toBe('demo-0002');
    expect(parsed.classifiedLines).toBe(parsed.nonBlankLines);
  });

  test('table body lines are enumerable table rows with stable ids and state', () => {
    const parsed = parseRequirementsFile(
      FILE,
      [
        '# Demo <!-- req:demo-0001 -->',
        '',
        '<!-- req:demo-0002 -->',
        '',
        '| Entry | Status |',
        '| --- | --- |',
        '| `alpha` | linked | <!-- req:demo-0003 -->',
        '| `beta` | unmapped | <!-- req:demo-0004 -->',
        '',
      ].join('\n'),
    );
    expect(parsed.diagnostics).toEqual([]);
    expect(validateRequirements([parsed])).toEqual([]);
    expect(parsed.rows.map((r) => [r.id, r.kind, r.state, r.line])).toEqual([
      ['demo-0001', 'heading', 'none', 1],
      ['demo-0002', 'table', 'none', 5],
      ['demo-0003', 'table-row', 'none', 7],
      ['demo-0004', 'table-row', 'none', 8],
    ]);
    expect(parsed.rows[2]?.section).toBe('demo-0001');
    expect(parsed.rows[2]?.text).toBe('| `alpha` | linked |');
    expect(parsed.classifiedLines).toBe(parsed.nonBlankLines);
    // A table row without an id is a named missing-id, and --assign
    // allocates inline at the end of its line, idempotently.
    const bare = '# Demo <!-- req:demo-0001 -->\n\n| A |\n| --- |\n| `x` |\n';
    expect(codes(bare)).toEqual(['missing-id', 'missing-id']);
    const { changed, assigned } = assignMissingIds(new Map([[FILE, bare]]));
    const migrated = changed.get(FILE) ?? '';
    expect(assigned).toBe(2);
    expect(migrated).toContain('| `x` | <!-- req:demo-0003 -->');
    expect(validateRequirements([parseRequirementsFile(FILE, migrated)])).toEqual([]);
    expect(assignMissingIds(new Map([[FILE, migrated]])).assigned).toBe(0);
  });

  test('link bullets are bullets, not malformed checkboxes', () => {
    const parsed = parseRequirementsFile(
      FILE,
      '# Demo <!-- req:demo-0001 -->\n\n- [Shell](shell.md) <!-- req:demo-0002 -->\n',
    );
    expect(parsed.rows.map((r) => r.kind)).toEqual(['heading', 'bullet']);
    expect(validateRequirements([parsed])).toEqual([]);
  });

  test('planted violations are named: missing, duplicate, malformed, state, frontmatter', () => {
    expect(codes('# Demo\n\n- [ ] no id yet\n')).toEqual(['missing-id', 'missing-id']);
    expect(codes('# Demo <!-- req:demo-0001 -->\n\n- [ ] a <!-- req:demo-0001 -->\n')).toEqual([
      'duplicate-id',
    ]);
    expect(codes('# Demo <!-- req:Demo_1 -->\n')).toEqual(['malformed-id', 'missing-id']);
    expect(
      codes('# Demo <!-- req:demo-0001 -->\n\n- [X] capital <!-- req:demo-0002 -->\n'),
    ).toEqual(['invalid-state']);
    expect(codes('---\ntitle: Demo\n---\n\n# Demo <!-- req:demo-0001 -->\n')).toContain(
      'frontmatter-schema',
    );
    expect(codes('# Demo <!-- req:demo-0001 -->\n\n```ts\nunclosed\n')).toContain('unclosed-code');
    expect(codes('<!-- req:demo-0009 -->\n')).toEqual(['orphan-carrier', 'unclassified-lines']);
  });

  test('unclassified lines fail the coverage gate', () => {
    const parsed = parseRequirementsFile(FILE, '# Demo <!-- req:demo-0001 -->\n');
    const tampered = { ...parsed, nonBlankLines: parsed.nonBlankLines + 1 };
    expect(validateRequirements([tampered]).map((d) => d.code)).toEqual(['unclassified-lines']);
  });

  test('assign is mechanical: text and state preserved, existing ids kept, idempotent', () => {
    const original = [
      '# Demo',
      '',
      'Prose paragraph.',
      '',
      '- [x] already done <!-- req:demo-0007 -->',
      '- [ ] still open',
      '',
      '```ts',
      'const x = 1;',
      '```',
      '',
    ].join('\n');
    const { changed, assigned } = assignMissingIds(new Map([[FILE, original]]));
    const migrated = changed.get(FILE) ?? '';
    expect(assigned).toBe(4);
    // Existing id untouched; new ids allocated after it, never reusing it.
    expect(migrated).toContain('- [x] already done <!-- req:demo-0007 -->');
    expect(migrated).toContain('# Demo <!-- req:demo-0008 -->');
    expect(migrated).toContain('- [ ] still open <!-- req:demo-0010 -->');
    // Stripping every carrier reproduces the original byte for byte
    // (carrier lines for code blocks collapse with their blank line).
    const stripped = migrated
      .replace(/ <!-- req:[a-z0-9-]+ -->/g, '')
      .replace(/^<!-- req:[a-z0-9-]+ -->\n\n/gm, '');
    expect(stripped).toBe(original.replace(/ <!-- req:[a-z0-9-]+ -->/g, ''));
    expect(validateRequirements([parseRequirementsFile(FILE, migrated)])).toEqual([]);
    // Second run assigns nothing and changes nothing.
    const again = assignMissingIds(new Map([[FILE, migrated]]));
    expect(again.assigned).toBe(0);
    expect(again.changed.size).toBe(0);
  });

  test('generated doc-index block is a projection, not requirements rows', () => {
    const parsed = parseRequirementsFile(
      FILE,
      [
        '# Demo <!-- req:demo-0001 -->',
        '',
        '<!-- generated-index:start -->',
        '',
        '### family (1)',
        '',
        '- [demo.md](demo.md) — Demo',
        '',
        '<!-- generated-index:end -->',
        '',
        '- [ ] real row <!-- req:demo-0002 -->',
        '',
      ].join('\n'),
    );
    expect(parsed.diagnostics).toEqual([]);
    expect(validateRequirements([parsed])).toEqual([]);
    expect(parsed.rows.map((r) => r.id)).toEqual(['demo-0001', 'demo-0002']);
    expect(parsed.classifiedLines).toBe(parsed.nonBlankLines);
  });

  test('generated index is derived from the rows and detects drift', () => {
    const parsed = [
      parseRequirementsFile(
        FILE,
        '# Demo <!-- req:demo-0001 -->\n\n- [ ] a <!-- req:demo-0002 -->\n',
      ),
    ];
    const rendered = renderRequirementsIndex(parsed);
    const index = JSON.parse(rendered) as {
      rowFields: string[];
      totals: { rows: number; checkbox: { open: number } };
      files: { rows: unknown[][] }[];
    };
    expect(index.rowFields).toEqual(['id', 'kind', 'state', 'line', 'section', 'level']);
    expect(index.totals.rows).toBe(2);
    expect(index.totals.checkbox.open).toBe(1);
    expect(index.files[0]?.rows[1]).toEqual([
      'demo-0002',
      'checkbox',
      'open',
      3,
      'demo-0001',
      null,
    ]);
    expect(rendered).not.toBe(rendered.replace('demo-0002', 'demo-9999'));
  });
});

describe('real requirements corpus', () => {
  // Parsed once: the corpus is 143 files / ~13k rows.
  let cached: ReturnType<typeof loadRequirements> | null = null;
  const realCorpus = () => (cached ??= loadRequirements(root));

  test('all files validate, every line classified, index current', () => {
    const parsed = realCorpus();
    const discovered = readdirSync(path.join(root, '.agents/requirements')).filter((f) =>
      f.endsWith('.md'),
    );
    expect(parsed.map((f) => path.basename(f.file)).sort()).toEqual(discovered.sort());
    expect(validateRequirements(parsed)).toEqual([]);
    for (const file of parsed) {
      expect(file.rows.length).toBeGreaterThan(0);
      expect(file.classifiedLines).toBe(file.nonBlankLines);
    }
    expect(parsed.flatMap((f) => f.rows).filter((r) => r.id === null)).toEqual([]);
    // Parsed-structure equality (the --check gate itself is byte-exact).
    const indexOnDisk = JSON.parse(readFileSync(path.join(root, REQUIREMENTS_INDEX), 'utf8')) as {
      totals: { rows: number };
    };
    expect(indexOnDisk).toEqual(JSON.parse(renderRequirementsIndex(parsed)));
    expect(indexOnDisk.totals.rows).toBe(requirementsTotals(parsed).rows);
  }, 60_000);

  test('zero-checkbox files are enumerated, and parity counts derive from rows', () => {
    const parsed = realCorpus();
    const totals = requirementsTotals(parsed);
    expect(totals.filesWithoutCheckboxes).toBeGreaterThan(0);
    const withoutCheckboxes = parsed.filter((f) => !f.rows.some((r) => r.kind === 'checkbox'));
    expect(withoutCheckboxes.length).toBe(totals.filesWithoutCheckboxes);
    for (const file of withoutCheckboxes) expect(file.rows.length).toBeGreaterThan(0);
    expect(totals.byKind.prose).toBeGreaterThan(0);
    const parity = totalParityCounts(collectParityCounts(root));
    expect(parity.done).toBe(totals.checkbox.done);
    expect(parity.open).toBe(totals.checkbox.open);
    expect(parity.total).toBe(totals.checkbox.total);
  }, 60_000);
});
