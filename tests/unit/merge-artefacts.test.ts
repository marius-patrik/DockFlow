import { describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  checkJsonText,
  checkTomlText,
  checkWhatsNewText,
  checkYamlText,
  findConflictMarkers,
  scanAdjacentDuplicateBlock,
  scanArtefactCurrency,
  scanDuplicateDeclarations,
  scanJson,
  scanMergeArtefacts,
  scanText,
  scanTodoTable,
  scanWhatsNew,
  WHATS_NEW_PATH,
} from '../../scripts/merge-artefacts';

// Conflict markers are assembled at runtime so this file itself passes
// the gate it tests.
const marker = (ch: string, label = '') => ch.repeat(7) + label;

describe('merge-artefacts', () => {
  test('conflict markers are findings with line numbers', () => {
    const text = [
      'const a = 1;',
      marker('<', ' HEAD'),
      'const b = 2;',
      marker('='),
      marker('>', ' agent/x'),
    ].join('\n');
    const findings = scanText('src/x.ts', text);
    expect(findings.map((f) => f.line)).toEqual([2, 4, 5]);
    expect(findings.every((f) => f.rule === 'conflict-marker')).toBe(true);
  });

  test('setext underlines and inline mentions pass', () => {
    expect(scanText('docs/x.md', `Title\n${'='.repeat(12)}\nsee ${marker('<')} inline\n`)).toEqual(
      [],
    );
  });

  test('fused whats-new entry (duplicate date/title) is a finding', () => {
    const text = [
      'export const WHATS_NEW: WhatsNewEntry[] = [',
      '  {',
      "    date: '2026-12-27',",
      "    title: 'One',",
      "    surface: 'Image',",
      "    date: '2026-12-27',",
      "    title: 'Two',",
      "    surface: 'Video',",
      '  },',
      '];',
    ].join('\n');
    const findings = scanWhatsNew('src/lib/help/whats-new.ts', text);
    expect(findings).toHaveLength(3);
    expect(findings[0].line).toBe(2);
  });

  test('clean whats-new entries pass, braces in titles included', () => {
    const text = [
      'export const WHATS_NEW: WhatsNewEntry[] = [',
      '  {',
      "    date: '2026-12-27',",
      "    title: 'Braces {like} this and a quote \\' inside',",
      "    surface: 'Image',",
      "    target: { kind: 'panel', panelId: 'image' },",
      '  },',
      '];',
    ].join('\n');
    expect(scanWhatsNew('src/lib/help/whats-new.ts', text)).toEqual([]);
  });

  test('single-line whats-new entry passes', () => {
    const text = [
      'export const WHATS_NEW: WhatsNewEntry[] = [',
      "  { date: '2026-12-28', title: 'One: surface: talk', surface: 'Remote', target: { kind: 'panel', panelId: 'remote' } },",
      '];',
    ].join('\n');
    expect(scanWhatsNew('src/lib/help/whats-new.ts', text)).toEqual([]);
  });

  test('bare fused title after surface is a finding', () => {
    const text = [
      'export const WHATS_NEW: WhatsNewEntry[] = [',
      '  {',
      "    date: '2026-12-28',",
      '    title:',
      "      'One',",
      "    surface: 'Image',",
      "      'Two lost its keys',",
      "    surface: 'Video',",
      '  },',
      '];',
    ].join('\n');
    const findings = scanWhatsNew('src/lib/help/whats-new.ts', text);
    expect(findings.some((f) => f.line === 7 && f.detail.includes('bare title'))).toBe(true);
  });

  test('duplicate JSON keys are findings, nested reuse passes', () => {
    const dup = scanJson('profiles/x/color.json', '{"a": 1, "b": {"a": 2}, "a": 3}');
    expect(dup.map((f) => f.rule)).toEqual(['duplicate-json-key']);
    expect(scanJson('x.json', '{"a": {"a": 1}, "b": [{"a": 2}, {"a": 3}]}')).toEqual([]);
  });

  test('invalid JSON (fused merge missing comma) is a finding', () => {
    const findings = scanJson('profiles/macos/color.json', '{\n  "a": "1"\n  "b": "2"\n}');
    expect(findings.map((f) => f.rule)).toEqual(['invalid-json']);
  });
});

// Built by repetition so this file itself carries no marker lines.
const OPEN = '<'.repeat(7);
const BASE = '|'.repeat(7);
const SEP = '='.repeat(7);
const CLOSE = '>'.repeat(7);

describe('findConflictMarkers', () => {
  test('flags every marker kind with its line', () => {
    const text = [
      'ok',
      `${OPEN} HEAD`,
      'ours',
      BASE,
      'base',
      SEP,
      'theirs',
      `${CLOSE} branch`,
    ].join('\n');
    const findings = findConflictMarkers('a.ts', text);
    expect(findings.map((f) => f.line)).toEqual([2, 4, 6, 8]);
    expect(findings.every((f) => f.rule === 'conflict-marker')).toBe(true);
  });

  test('ignores indented, inline, and wrong-length markers', () => {
    const text = [
      `  ${OPEN} indented example`,
      `text ${OPEN} inline`,
      '<'.repeat(6),
      '<'.repeat(8),
      '='.repeat(6),
      '='.repeat(8),
      `${SEP} not alone`,
    ].join('\n');
    expect(findConflictMarkers('a.md', text)).toEqual([]);
  });
});

describe('checkJsonText', () => {
  test('accepts valid nested JSON', () => {
    expect(checkJsonText('a.json', '{"a":[1,{"b":"x\\"y"},null,true],"c":-1.5e3}')).toEqual([]);
  });

  test('flags duplicate keys at top level, nested, and in arrays', () => {
    const findings = checkJsonText('a.json', '{"a":1,"a":2,"b":{"c":1,"c":2},"d":[{"e":1,"e":2}]}');
    expect(findings.map((f) => f.rule)).toEqual([
      'duplicate-json-key',
      'duplicate-json-key',
      'duplicate-json-key',
    ]);
    expect(findings[0].detail).toContain('"a" at $');
    expect(findings[1].detail).toContain('$.b');
    expect(findings[2].detail).toContain('$.d[0]');
  });

  test('duplicate detection sees through unicode escapes', () => {
    const findings = checkJsonText('a.json', '{"a":1,"\\u0061":2}');
    expect(findings).toHaveLength(1);
    expect(findings[0].rule).toBe('duplicate-json-key');
  });

  test('flags invalid JSON and trailing content', () => {
    expect(checkJsonText('a.json', '{"a":1,}')[0].rule).toBe('invalid-json');
    expect(checkJsonText('a.json', '{"a":1} {"b":2}')[0].detail).toContain('trailing');
    expect(checkJsonText('a.json', '')[0].rule).toBe('invalid-json');
    expect(checkJsonText('a.json', "{'a':1}")[0].rule).toBe('invalid-json');
  });

  test('reports duplicates found before a later syntax error', () => {
    const rules = checkJsonText('a.json', '{"a":1,"a":2,').map((f) => f.rule);
    expect(rules).toEqual(['duplicate-json-key', 'invalid-json']);
  });
});

const entry = (extra = '', title = 'Something') =>
  `  {\n    date: '2026-12-28',\n    title: '${title}',\n    surface: 'Image',${extra}\n  },`;
const whatsNew = (body: string) => `export const WHATS_NEW: WhatsNewEntry[] = [\n${body}\n];\n`;

describe('checkWhatsNewText', () => {
  test('accepts well-formed entries, with and without target', () => {
    const text = whatsNew(
      `${entry()}\n${entry("\n    target: { kind: 'panel', panelId: 'editor' },", 'Something else')}`,
    );
    expect(checkWhatsNewText(WHATS_NEW_PATH, text)).toEqual([]);
  });

  test('flags a fused entry: orphan title, duplicate surface', () => {
    // The exact shape a union merge left on dev (fixed in this change):
    // second entry's date/title keys lost, its title orphaned.
    const fused = [
      '  {',
      "    date: '2026-12-28',",
      "    title: 'Image gains adjustments',",
      "    surface: 'Image',",
      "      'Pull requests now merge only when up to date',",
      "    surface: 'Repository',",
      '  },',
    ].join('\n');
    const findings = checkWhatsNewText(WHATS_NEW_PATH, whatsNew(fused));
    const details = findings.map((f) => f.detail).join('\n');
    expect(details).toContain('orphan string');
    expect(details).toContain("duplicate 'surface'");
    expect(findings.every((f) => f.rule === 'whats-new-fused-entry')).toBe(true);
  });

  test('flags missing, unknown, empty, and bad-date fields', () => {
    const body = [
      '  {',
      "    date: '28-12-2026',",
      "    title: '',",
      "    bogus: 'x',",
      '  },',
    ].join('\n');
    const rules = checkWhatsNewText(WHATS_NEW_PATH, whatsNew(body)).map((f) => f.rule);
    expect(rules).toContain('whats-new-bad-date');
    expect(rules).toContain('whats-new-empty-field');
    expect(rules).toContain('whats-new-unknown-key');
    expect(rules).toContain('whats-new-fused-entry'); // missing surface
  });

  test('flags an entry duplicated verbatim by a union merge', () => {
    const findings = checkWhatsNewText(WHATS_NEW_PATH, whatsNew(`${entry()}\n${entry()}`));
    expect(findings.map((f) => f.rule)).toEqual(['whats-new-duplicate-entry']);
  });

  test('flags a file with no WHATS_NEW array', () => {
    expect(checkWhatsNewText(WHATS_NEW_PATH, 'export const X = [];')[0].rule).toBe(
      'whats-new-missing',
    );
  });

  test('the shipped whats-new.ts is clean (fused-entry regression)', () => {
    const text = readFileSync(path.join(import.meta.dir, '..', '..', WHATS_NEW_PATH), 'utf8');
    expect(checkWhatsNewText(WHATS_NEW_PATH, text)).toEqual([]);
  });

  test('split part files: spread aggregator passes, part entries checked', () => {
    const aggregator = 'export const WHATS_NEW: WhatsNewEntry[] = [...part01, ...part02];\n';
    expect(checkWhatsNewText(WHATS_NEW_PATH, aggregator)).toEqual([]);
    const part = `export const WHATS_NEW_PART: WhatsNewEntry[] = [\n${entry()}];\n`;
    expect(checkWhatsNewText('src/lib/help/whats-new/part-01.ts', part)).toEqual([]);
    const fusedPart = part.replace("surface: 'Image',", "surface: 'Image',\n    surface: 'Video',");
    expect(
      checkWhatsNewText('src/lib/help/whats-new/part-01.ts', fusedPart).length,
    ).toBeGreaterThan(0);
  });
});

describe('scanMergeArtefacts', () => {
  test('scans a tree: markers, JSON, whats-new; skips binary', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'merge-artefacts-'));
    writeFileSync(path.join(root, 'clean.ts'), 'export const x = 1;\n');
    writeFileSync(path.join(root, 'bad.ts'), `${OPEN} HEAD\nx\n${SEP}\ny\n${CLOSE} b\n`);
    writeFileSync(path.join(root, 'dup.json'), '{"a":1,"a":2}');
    writeFileSync(path.join(root, 'blob.bin'), Buffer.from([0, 1, 2]));
    mkdirSync(path.join(root, 'src/lib/help'), { recursive: true });
    writeFileSync(
      path.join(root, WHATS_NEW_PATH),
      whatsNew(entry().replace("surface: 'Image',", "surface: 'Image',\n    surface: 'Video',")),
    );
    const findings = scanMergeArtefacts(root, [
      'clean.ts',
      'bad.ts',
      'dup.json',
      'blob.bin',
      WHATS_NEW_PATH,
      'gone.ts',
      'src', // directory (tracked symlink-to-dir in the real repo): skipped
    ]);
    const byPath = (p: string) => findings.filter((f) => f.path === p).map((f) => f.rule);
    expect(byPath('clean.ts')).toEqual([]);
    expect(byPath('bad.ts')).toEqual(['conflict-marker', 'conflict-marker', 'conflict-marker']);
    expect(byPath('dup.json')).toEqual(['duplicate-json-key']);
    expect(byPath('blob.bin')).toEqual([]);
    expect(byPath(WHATS_NEW_PATH)).toEqual(['whats-new-fused-entry']);
    expect(byPath('gone.ts')).toEqual(['missing-file']);
  });
});

describe('conflict marker variants', () => {
  test('flags jammed labels and trailing whitespace on the separator', () => {
    const text = [`${OPEN}HEAD`, 'ours', `${SEP}  `, 'theirs', `${CLOSE}agent/x`].join('\n');
    expect(findConflictMarkers('a.ts', text).map((f) => f.line)).toEqual([1, 3, 5]);
  });
});

describe('scanDuplicateDeclarations', () => {
  const rules = (text: string) => scanDuplicateDeclarations('src/x.ts', text).map((f) => f.rule);

  test('flags duplicated top-level declarations (fused copies)', () => {
    expect(rules('const a = 1;\nconst a = 2;\n')).toEqual(['duplicate-declaration']);
    expect(rules('export function f() {}\nexport function f() {}\n')).toEqual([
      'duplicate-declaration',
    ]);
    expect(rules('class Panel {}\nconst Panel = 1;\n')).toEqual(['duplicate-declaration']);
    expect(rules('type Mode = "a";\ntype Mode = "b";\n')).toEqual(['duplicate-declaration']);
    expect(rules('const { data: session } = useA();\nconst session = 1;\n')).toEqual([
      'duplicate-declaration',
    ]);
    expect(rules('const a = 1, b = 2;\nconst b = 3;\n')).toEqual(['duplicate-declaration']);
  });

  test('legal merging passes: overloads, interfaces, type+value, templates', () => {
    const text = [
      'export function marker(a: string): number;',
      'export function marker(a: number): number;',
      'export function marker(a: string | number) { return 1; }',
      'interface Config { a: string }',
      'interface Config { b: string }',
      'type Mode = "a";',
      'const Mode = "a";',
      'const shader = `',
      'const float x = 1.0;',
      'const float x = 2.0;',
      '`;',
      'const styled = new Map<HTMLElement, [string, string]>();',
      'var legacy = 1;',
      'var legacy = 2;',
    ].join('\n');
    expect(rules(text)).toEqual([]);
  });

  test('flags duplicate import bindings, exports and defaults', () => {
    expect(rules("import { a } from './x';\nimport { b as a } from './y';\n")).toEqual([
      'duplicate-import-binding',
    ]);
    expect(rules("import './setup';\nimport './setup';\n")).toEqual(['duplicate-import-binding']);
    expect(rules('const a = 1;\nexport { a };\nexport { a };\n')).toEqual(['duplicate-export']);
    expect(rules('export default 1;\nexport default 2;\n')).toEqual(['duplicate-export']);
    expect(rules("export * from './x';\nexport * from './x';\n")).toEqual(['duplicate-export']);
    expect(rules("import { panel } from './x';\nconst panel = 1;\n")).toEqual([
      'duplicate-declaration',
    ]);
    expect(rules("import type { Panel } from './x';\nconst Panel = 1;\n")).toEqual([]);
  });

  test('scoped declarations: same block flags, sibling blocks pass', () => {
    const fused = [
      'function f() {',
      '  const total = 1;',
      '  const total = 2;',
      '  return total;',
      '}',
    ].join('\n');
    expect(rules(fused)).toEqual(['duplicate-declaration']);
    const siblings = [
      'function f() {',
      '  const total = 1;',
      '  return total;',
      '}',
      'function g() {',
      '  const total = 2;',
      '  return total;',
      '}',
    ].join('\n');
    expect(rules(siblings)).toEqual([]);
  });

  test('flags duplicate object keys and methods; siblings pass', () => {
    const fused = [
      'export const labels = {',
      "  'general.language': 'Language',",
      "  'general.theme': 'Theme',",
      "  'general.language': 'Sprache',",
      '};',
    ].join('\n');
    expect(rules(fused)).toEqual(['duplicate-object-key']);
    const siblings = [
      'export const a = {',
      "  title: 'A',",
      '};',
      'export const b = {',
      "  title: 'B',",
      '};',
    ].join('\n');
    expect(rules(siblings)).toEqual([]);
    const methods = [
      'class Panel {',
      '  render() { return 1; }',
      '  render() { return 2; }',
      '}',
    ].join('\n');
    expect(rules(methods)).toEqual(['duplicate-object-key']);
    const accessors = [
      'class Panel {',
      '  get title() { return "a"; }',
      '  set title(value: string) {}',
      '  static create() { return new Panel(); }',
      '  create() { return this; }',
      '}',
    ].join('\n');
    expect(rules(accessors)).toEqual([]);
  });

  test('flags a duplicated switch case', () => {
    const text = [
      'function f(kind: string) {',
      '  switch (kind) {',
      "    case 'image':",
      '      return 1;',
      "    case 'image':",
      '      return 2;',
      '    default:',
      '      return 0;',
      '  }',
      '}',
    ].join('\n');
    expect(rules(text)).toEqual(['duplicate-object-key']);
  });
});

describe('checkYamlText', () => {
  test('flags duplicate keys at top level, nested and in sequence items', () => {
    expect(checkYamlText('settings.yaml', 'a: 1\nb: 2\na: 3\n').map((f) => f.rule)).toEqual([
      'duplicate-yaml-key',
    ]);
    const nested = 'sections:\n  - id: general\n    title: General\n    title: Fused\n';
    expect(checkYamlText('settings.yaml', nested).map((f) => f.line)).toEqual([4]);
    expect(checkYamlText('x.yaml', '"a": 1\na: 2\n')).toHaveLength(1);
  });

  test('sibling sequence items and block scalars pass', () => {
    const text = [
      'options:',
      '  - label: English',
      '    value: en',
      '  - label: Čeština',
      '    value: cs',
      'description: |',
      '  label: not a key',
      '  label: still not a key',
      'other: 1',
    ].join('\n');
    expect(checkYamlText('settings.yaml', text)).toEqual([]);
  });
});

describe('checkTomlText', () => {
  test('flags duplicate sections and keys; array tables pass', () => {
    const fused = '[package]\nname = "a"\nname = "b"\n[package]\nversion = "1"\n';
    expect(checkTomlText('Cargo.toml', fused).map((f) => f.rule)).toEqual([
      'duplicate-toml-key',
      'duplicate-toml-section',
    ]);
    const arrayTables = '[[bin]]\nname = "a"\n[[bin]]\nname = "b"\n';
    expect(checkTomlText('Cargo.toml', arrayTables)).toEqual([]);
  });
});

describe('scanAdjacentDuplicateBlock', () => {
  const block = [
    'const alpha = computeAlpha(input);',
    'const beta = computeBeta(alpha);',
    'const gamma = computeGamma(beta);',
    'registerPanel(alpha, beta);',
    'registerToolbar(gamma);',
    'return { alpha, beta, gamma };',
  ];

  test('flags an exactly repeated adjacent block, blank separator included', () => {
    const text = [...block, '', ...block].join('\n');
    const findings = scanAdjacentDuplicateBlock('src/x.ts', text);
    expect(findings.map((f) => f.rule)).toEqual(['duplicate-block']);
    expect(findings[0].line).toBe(8);
  });

  test('non-adjacent and short repeats pass', () => {
    const separated = [...block, 'const other = computeOther();', ...block].join('\n');
    expect(scanAdjacentDuplicateBlock('src/x.ts', separated)).toEqual([]);
    const short = [...block.slice(0, 3), ...block.slice(0, 3)].join('\n');
    expect(scanAdjacentDuplicateBlock('src/x.ts', short)).toEqual([]);
  });
});

describe('scanTodoTable hardening', () => {
  const header =
    '| # | Item | Section | Priority | Active | Branch | Related artefacts | Status/counts |';
  const row = (n: number, item: string) =>
    `| ${n} | ${item} | ✨ Active | P0 | yes | — | — | open |`;

  test('flags malformed fused rows the strict parser would drop', () => {
    const text = [header, row(1, 'Alpha'), '| 2 | Beta | ✨ Active | P0 | yes |'].join('\n');
    expect(scanTodoTable('.agents/TODO.md', text).map((f) => f.rule)).toEqual([
      'todo-malformed-row',
    ]);
  });

  test('flags a second table with variant spacing and dressed duplicate items', () => {
    const text = [
      header,
      row(1, '**Alpha**'),
      '|#|Item|Section|Priority|Active|Branch|Related artefacts|Status/counts|',
      row(2, 'Alpha'),
    ].join('\n');
    const rules = scanTodoTable('.agents/TODO.md', text).map((f) => f.rule);
    expect(rules).toContain('todo-duplicate-table');
    expect(rules).toContain('todo-duplicate-item');
  });
});

describe('scanText dispatch', () => {
  test('every check runs through scanText, whats-new reported once', () => {
    expect(scanText('settings.yaml', 'a: 1\na: 2\n')[0].rule).toBe('duplicate-yaml-key');
    expect(scanText('Cargo.toml', '[a]\nx = 1\nx = 2\n')[0].rule).toBe('duplicate-toml-key');
    expect(scanText('src/x.ts', 'const a = 1;\nconst a = 2;\n')[0].rule).toBe(
      'duplicate-declaration',
    );
    const fusedEntry = whatsNew(
      entry().replace("surface: 'Image',", "surface: 'Image',\n    surface: 'Video',"),
    );
    expect(scanText(WHATS_NEW_PATH, fusedEntry).map((f) => f.rule)).toEqual([
      'whats-new-fused-entry',
    ]);
  });
});

describe('scanTodoTable new format', () => {
  const header = '| Item | Priority | Active | Branch | Files | Status/counts |';
  const row = (n: number, item: string, priority = 'P0') =>
    `| ${n}. ${item} | ${priority} | yes | — | — | open |`;

  test('flags duplicate number/item, malformed rows and wrong-file rows', () => {
    const text = [
      header,
      row(1, 'Alpha'),
      row(1, 'Alpha'),
      '| 2. Beta | P0 | yes |',
      row(3, 'Gamma', 'P2'),
    ].join('\n');
    const rules = scanTodoTable('.agents/TODO.md', text).map((f) => f.rule);
    expect(rules).toContain('todo-duplicate-number');
    expect(rules).toContain('todo-duplicate-item');
    expect(rules).toContain('todo-malformed-row');
    expect(rules).toContain('todo-wrong-file');
  });

  test('clean new-format table passes', () => {
    const text = [header, row(1, 'Alpha'), row(2, 'Beta', 'P1')].join('\n');
    expect(scanTodoTable('.agents/TODO.md', text)).toEqual([]);
  });
});

describe('scanArtefactCurrency (positive-only audit gate)', () => {
  const rule = ['positive', 'only'].join('-');
  test('restating the rule outside AGENTS is a finding; AGENTS and requests pass', () => {
    expect(
      scanArtefactCurrency('.agents/PLAN.md', `Artefacts are ${rule}.\n`).map((f) => f.rule),
    ).toEqual(['positive-only-restatement']);
    expect(scanArtefactCurrency('.agents/AGENTS.md', `Docs ${rule} and current.\n`)).toEqual([]);
    expect(scanArtefactCurrency('.agents/requests/2026-12-28.md', `> ${rule}\n`)).toEqual([]);
  });

  test('stale docs shorthand and split files are findings; real paths pass', () => {
    const stale = 'See `docs/plans/x.md`, `docs/UX-IMPROVEMENTS.md` and `.agents/TODO.md`.\n';
    expect(scanArtefactCurrency('.agents/notes/plans/y.md', stale).map((f) => f.rule)).toEqual([
      'stale-docs-path',
      'stale-split-file',
    ]);
    const current =
      'See `.agents/notes/plans/x.md` and `.agents/PLAN.md`; `docs/CODEOWNERS` is a GitHub path.\n';
    expect(scanArtefactCurrency('.agents/notes/plans/y.md', current)).toEqual([]);
    expect(scanArtefactCurrency('src/x.md', stale)).toEqual([]);
  });

  test('past-info artefacts, log headings and superseded status are findings', () => {
    expect(
      scanArtefactCurrency('.agents/notes/CHANGELOG-AGENTS.md', '# Maintenance log\n').map(
        (f) => f.rule,
      ),
    ).toEqual(['past-info-artefact', 'past-info-heading']);
    expect(
      scanArtefactCurrency('.agents/notes/plans/y.md', '## Changelog\n').map((f) => f.rule),
    ).toEqual(['past-info-heading']);
    expect(
      scanArtefactCurrency('.agents/notes/adr/0099-x.md', '- Status: Superseded by ADR-1\n').map(
        (f) => f.rule,
      ),
    ).toEqual(['superseded-artefact']);
    expect(
      scanArtefactCurrency('.agents/notes/plans/y.md', 'Current fact. Next action.\n'),
    ).toEqual([]);
  });
});
