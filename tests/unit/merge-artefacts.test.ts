import { describe, expect, test } from 'bun:test';
import { scanJson, scanText, scanWhatsNew } from '../../scripts/merge-artefacts';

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
