import { describe, expect, test } from 'bun:test';
import { parseYaml } from '@/lib/parse-yaml';
import settingsSchemaYaml from '../../settings.yaml';

const settingsSchema: any = parseYaml(settingsSchemaYaml);

import { resolveWhatsNewTarget } from '../../src/lib/help/resolve-whats-new-target';
import { WHATS_NEW } from '../../src/lib/help/whats-new';

// Mirrors PANEL_IDS in src/lib/layout/panel-registry.ts (importing the
// registry would pull every lazy panel component into the unit run).
const PANEL_IDS = [
  'files',
  'git',
  'github',
  'editor',
  'flow',
  'data',
  'chat',
  'browser',
  'keychain',
  'document',
  'image',
  'slide',
  'sheet',
  'illustrator',
  'terminal',
  'problems',
  'blender',
  'kicad',
  'cad',
  'music',
  'video',
  'settings',
];

describe('resolveWhatsNewTarget', () => {
  test('accepts each target kind', () => {
    expect(resolveWhatsNewTarget({ target: { kind: 'panel', panelId: 'editor' } })).toEqual({
      kind: 'panel',
      panelId: 'editor',
    });
    expect(
      resolveWhatsNewTarget({
        target: { kind: 'settings', sectionId: 'appearance', fieldKey: 'appearance.uiScale' },
      }),
    ).toEqual({ kind: 'settings', sectionId: 'appearance', fieldKey: 'appearance.uiScale' });
    expect(resolveWhatsNewTarget({ target: { kind: 'help', section: 'tour' } })).toEqual({
      kind: 'help',
      section: 'tour',
    });
  });

  test('rejects missing and malformed targets', () => {
    expect(resolveWhatsNewTarget({})).toBeNull();
    expect(resolveWhatsNewTarget(null)).toBeNull();
    expect(resolveWhatsNewTarget(undefined)).toBeNull();
    expect(resolveWhatsNewTarget({ target: { kind: 'panel', panelId: '  ' } })).toBeNull();
    expect(
      resolveWhatsNewTarget({
        target: { kind: 'settings', sectionId: 'appearance', fieldKey: '' },
      }),
    ).toBeNull();
    expect(resolveWhatsNewTarget({ target: { kind: 'help', section: 'nope' } })).toBeNull();
    // @ts-expect-error deliberate malformed target
    expect(
      resolveWhatsNewTarget({ target: { kind: 'url', href: 'https://example.com' } }),
    ).toBeNull();
  });
});

describe('shipped what\u2019s-new targets', () => {
  test('every target resolves and names a real surface', () => {
    const sections = new Map(
      settingsSchema.sections.map((section) => [
        section.id,
        new Set(section.fields.map((field) => field.key)),
      ]),
    );
    let linked = 0;
    for (const entry of WHATS_NEW) {
      if (!entry.target) continue;
      linked += 1;
      const target = resolveWhatsNewTarget(entry);
      expect(target).not.toBeNull();
      if (target?.kind === 'panel') expect(PANEL_IDS).toContain(target.panelId);
      if (target?.kind === 'settings') {
        expect(sections.get(target.sectionId)?.has(target.fieldKey)).toBe(true);
      }
    }
    expect(linked).toBeGreaterThanOrEqual(8);
  });
});
