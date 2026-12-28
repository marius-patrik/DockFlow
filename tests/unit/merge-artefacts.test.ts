import { describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  checkJsonText,
  checkWhatsNewText,
  findConflictMarkers,
  scanJson,
  scanMergeArtefacts,
  scanText,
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
