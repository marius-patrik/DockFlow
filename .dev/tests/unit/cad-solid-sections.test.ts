import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { THEME_VARIABLES } from '@/lib/theme-registry';
import {
  cadActionButtonClass,
  cadCheckboxClass,
  cadFieldGridClass,
  cadPrimaryActionButtonClass,
  cadSectionClass,
} from '../../../plugins/cad/components/cad/cad-section-classes';
import { tsStructure } from '../../scripts/ts-structure';

/**
 * Solid panel Fillet/Chamfer + Hole/Thread sections (#1858): one
 * shared inspector layout definition, wrapper-owned control chrome,
 * accent-following primary action and checked checkbox, and the
 * inspector variables registered in the theme catalogue (adjustable
 * in the theme editor, not hardcoded per section).
 */
const sections = ['DressUpSection', 'HoleThreadSection'].map((name) =>
  tsStructure(readFileSync(`plugins/cad/components/cad/${name}.tsx`, 'utf8')),
);

describe('CAD Solid sections share one inspector layout (#1858)', () => {
  test('spacing and label size derive from registered inspector variables', () => {
    expect(cadSectionClass).toContain('gap-(--inspector-section-gap)');
    expect(cadFieldGridClass).toContain('gap-(--inspector-row-gap)');
    expect(cadFieldGridClass).toContain('minmax(0,1fr)');
    const registered = new Map(THEME_VARIABLES.map((v) => [v.name, v]));
    for (const name of [
      '--inspector-section-gap',
      '--inspector-row-gap',
      '--inspector-label-font-size',
    ]) {
      expect(registered.get(name)?.type).toBe('length');
    }
  });

  test('buttons share the input radius; primary action and checkbox follow accent', () => {
    expect(cadActionButtonClass).toContain('rounded-(--input-radius)');
    expect(cadPrimaryActionButtonClass).toContain('rounded-(--input-radius)');
    expect(cadPrimaryActionButtonClass).toContain('bg-(--dockflow-accent)');
    expect(cadCheckboxClass).toContain('data-checked:bg-(--dockflow-accent)');
    expect(cadCheckboxClass).toContain('data-checked:border-(--dockflow-accent)');
  });

  test('both sections use the shared classes and default-size selects, no native controls', () => {
    for (const section of sections) {
      expect(section.imports).toContain('./cad-section-classes:cadSectionClass');
      expect(section.jsxTags.includes('select')).toBe(false);
      expect(section.jsxTags.includes('input')).toBe(false);
      const selects = section.jsxUsages.filter((u) => u.startsWith('ChoiceSelect '));
      expect(selects.length).toBeGreaterThan(0);
      for (const select of selects) expect(select).toContain('size="default"');
      expect(
        section.stringLiterals.includes(
          'h-8 w-full rounded-md border border-input bg-background px-2 text-sm',
        ),
      ).toBe(false);
    }
  });
});
