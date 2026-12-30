import { describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { collectParityCounts } from '../../scripts/collect-parity-counts';
import { countCheckboxes } from '../../scripts/count-checkboxes';
import { countShellLiterals } from '../../scripts/count-shell-literals';
import { PATTERNS } from '../../scripts/ratchets';
import { totalParityCounts } from '../../scripts/total-parity-counts';

describe('countCheckboxes', () => {
  test('counts done/open, indented included, prose ignored', () => {
    const text = [
      '- [x] done',
      '- [ ] open',
      '  - [x] nested done',
      '\t- [ ] nested open',
      'mentions - [x] mid-line only',
      '- [X] capital is not the convention',
    ].join('\n');
    expect(countCheckboxes(text)).toEqual({ done: 2, open: 2 });
  });

  test('empty text is zero', () => {
    expect(countCheckboxes('')).toEqual({ done: 0, open: 0 });
  });
});

describe('collectParityCounts', () => {
  test('discovers every requirements checklist', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'parity-count-'));
    mkdirSync(path.join(root, '.agents/notes/requirements'), { recursive: true });
    writeFileSync(path.join(root, '.agents/notes/requirements/alpha.md'), '- [x] a\n- [ ] b\n');
    writeFileSync(path.join(root, '.agents/notes/requirements/beta.md'), '- [ ] c\n');
    writeFileSync(path.join(root, '.agents/notes/requirements/notes.txt'), '- [x] ignored\n');
    writeFileSync(
      path.join(root, '.agents/notes/requirements/styling-engine.md'),
      '- [x] s\n- [x] t\n',
    );
    const counts = collectParityCounts(root);
    expect(counts.map((c) => c.file)).toEqual([
      '.agents/notes/requirements/alpha.md',
      '.agents/notes/requirements/beta.md',
      '.agents/notes/requirements/styling-engine.md',
    ]);
    expect(totalParityCounts(counts)).toEqual({ file: 'total', done: 3, open: 2, total: 5 });
  });

  test('real repo: all requirements checklists counted', () => {
    const root = path.resolve(import.meta.dir, '../../..');
    const counts = collectParityCounts(root);
    const discovered = readdirSync(path.join(root, '.agents/notes/requirements')).filter(
      (f) => f.endsWith('.md') && f !== 'README.md',
    );
    expect(counts.map((c) => c.file).sort()).toEqual(
      discovered.map((f) => `.agents/notes/requirements/${f}`).sort(),
    );
    expect(counts.some((c) => c.file === '.agents/notes/requirements/styling-engine.md')).toBe(
      true,
    );
    expect(counts.some((c) => c.file === '.agents/notes/requirements/ux.md')).toBe(true);
    for (const c of counts) expect(c.total).toBe(c.done + c.open);
  });
});

describe('profile identity gate', () => {
  const count = (text: string) => text.match(PATTERNS.profileIdentityBranches!)?.length ?? 0;

  test('catches every comparison form', () => {
    expect(count("if (profile === 'vscode') {}")).toBe(1);
    expect(count("if (activeProfileId !== 'macos') {}")).toBe(1);
    expect(count("if ('windows' === profileId) {}")).toBe(1);
    expect(count("if (profile == 'claude') {}")).toBe(1);
    expect(count("if (profileIds.includes('chatgpt')) {}")).toBe(1);
    expect(count("if (stackProfile.indexOf('dockflow') >= 0) {}")).toBe(1);
    expect(count('if (profileId === "windows-xp") {}')).toBe(1);
    expect(count("if (activeProfile === 'zed') {}")).toBe(1);
    expect(count("if (profileId.startsWith('windows')) {}")).toBe(1);
  });

  test('catches switch/case and lookup-table branches', () => {
    expect(count("switch (profileId) { case 'vscode': break; }")).toBe(1);
    expect(count("switch (activeProfile) {\n  case 'macos':\n    break;\n}")).toBe(1);
    expect(count("const label = ({ vscode: 'a', macos: 'b' })[profileId];")).toBe(1);
    expect(count("return { 'windows-xp': 1 }[activeProfileId];")).toBe(1);
  });

  test('style enum is not profile identity', () => {
    expect(count("if (style !== 'macos' && style !== 'windows') return null;")).toBe(0);
    expect(count("values['appearance.someStyle'] === 'macos'")).toBe(0);
    expect(count("const profile = profiles.find((p) => p.id === 'vscode');")).toBe(0);
  });
});

describe('shell literal gates', () => {
  test('counts hex, numeric colour functions and arbitrary px', () => {
    const text = [
      "const a = '#ff0000';",
      "const b = 'oklch(0.5 0 0)';",
      'const c = <div className="text-[13px] w-[220px]" />;',
      "const d = 'var(--background)';",
    ].join('\n');
    expect(countShellLiterals(text)).toEqual({ colours: 2, arbitraryPx: 2 });
  });

  test('comment and placeholder lines are exempt example copy', () => {
    const text = [
      '// e.g. #ff0000 or oklch(0.1 0 0) at text-[13px]',
      ' * block comment #00ff00 w-[10px]',
      '<input placeholder="#rrggbb / rgba() / oklch(0.1 0 0)" />',
    ].join('\n');
    expect(countShellLiterals(text)).toEqual({ colours: 0, arbitraryPx: 0 });
  });
});
