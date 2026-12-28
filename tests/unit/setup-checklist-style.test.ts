import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { THEME_VARIABLES } from '@/lib/theme-registry';

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

const VARS: Record<string, string> = {
  '--setup-checklist-max-width': '28rem',
  // --setup-checklist-gap superseded by --setup-gap in the component.
  '--setup-checklist-row-padding-block': '0.375rem',
};

describe('setup checklist flat list (row 107)', () => {
  test('outer section has no card surface; geometry vars are registered + defaulted', () => {
    const checklist = read('src/components/SetupChecklist.tsx');
    const outer = checklist.match(/<section[\s\S]*?>/)?.[0] ?? '';
    expect(outer).toContain('data-setup-checklist');
    for (const cardClass of ['bg-card', 'border-border', 'rounded-xl', 'shadow-', 'p-3']) {
      expect(outer).not.toContain(cardClass);
    }
    const css = read('src/index.css');
    // Flat by default: surface vars exist for profiles but default off.
    expect(css).toContain('--setup-background: transparent;');
    expect(css).toContain('--setup-border: transparent;');
    expect(css).toContain('--setup-shadow: none;');
    for (const [name, value] of Object.entries(VARS)) {
      const variable = THEME_VARIABLES.find((entry) => entry.name === name);
      expect(variable?.group).toBe('Shell');
      expect(variable?.dark).toBe(value);
      expect(variable?.light).toBe(value);
      expect(css).toContain(`${name}: ${value};`);
      expect(checklist).toContain(`var(${name})`);
    }
  });

  test('no card-surface vars; dialog embeds without duplicate heading', () => {
    const css = read('src/index.css');
    const registry = read('src/lib/theme-registry.ts');
    for (const surface of ['card', 'bg', 'border', 'shadow', 'radius']) {
      expect(css).not.toContain(`--setup-checklist-${surface}`);
      expect(registry).not.toContain(`setup-checklist-${surface}`);
    }
    const checklist = read('src/components/SetupChecklist.tsx');
    expect(checklist).toMatch(/embedded \? \(\s*<span \/>/);
    const dialog = read('src/components/SetupStatusElement.tsx');
    expect(dialog).toContain('<DialogTitle>Setup</DialogTitle>');
    expect(dialog).toContain('<SetupChecklist embedded dismissible={false} />');
    expect(dialog).not.toContain('Get set up');
  });

  test('count, progress, hints and dismiss are kept', () => {
    const checklist = read('src/components/SetupChecklist.tsx');
    expect(checklist).toContain('doneCount} of {steps.length} done');
    expect(checklist).toContain('role="progressbar"');
    expect(checklist).toContain('{step.hint}');
    expect(checklist).toContain('Dismiss');
    expect(checklist).toContain('Setup checklist ({doneCount}/{steps.length})');
  });
});
