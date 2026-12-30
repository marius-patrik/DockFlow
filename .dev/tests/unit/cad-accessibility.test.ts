import { describe, expect, test } from 'bun:test';
import { HIGH_CONTRAST_VIEWPORT } from '../../../packages/client/src/lib/cad/accessibility';
import { accessibleCadTree } from '../../../packages/client/src/lib/cad/accessible-cad-tree';
import { altTextFor } from '../../../packages/client/src/lib/cad/alt-text-for';
import { cadAnnouncement } from '../../../packages/client/src/lib/cad/cad-announcement';
import { cadDiagnostic } from '../../../packages/client/src/lib/cad/cad-diagnostic';
import { cadMotionDecision } from '../../../packages/client/src/lib/cad/cad-motion-decision';
import { cadTargetSizePx } from '../../../packages/client/src/lib/cad/cad-target-size-px';
import { cadTerm } from '../../../packages/client/src/lib/cad/cad-term';
import { colourMapAt } from '../../../packages/client/src/lib/cad/colour-map-at';
import { colourMapLegend } from '../../../packages/client/src/lib/cad/colour-map-legend';
import { dimensionLabel } from '../../../packages/client/src/lib/cad/dimension-label';
import { formatCadCount } from '../../../packages/client/src/lib/cad/format-cad-count';
import { formatCadDate } from '../../../packages/client/src/lib/cad/format-cad-date';
import { formatCadNumber } from '../../../packages/client/src/lib/cad/format-cad-number';
import { keyLabel } from '../../../packages/client/src/lib/cad/key-label';
import { normalizeCadAccessibility } from '../../../packages/client/src/lib/cad/normalize-cad-accessibility';
import { normalizeCadLocale } from '../../../packages/client/src/lib/cad/normalize-cad-locale';
import { stateDescriptor } from '../../../packages/client/src/lib/cad/state-descriptor';
import { viewportContrastCheck } from '../../../packages/client/src/lib/cad/viewport-contrast-check';
import { defaultCadDesign } from '../../../packages/client/src/lib/cad-types';

describe('cad accessibility prefs + alt text', () => {
  test('junk repair: palette/motion/scale/records', () => {
    const state = normalizeCadAccessibility({
      prefs: {
        announce: false,
        highContrastViewport: true,
        colourMap: 'rainbow' as never,
        motion: 'wild' as never,
        largeTargets: true,
        textScale: 9,
      },
      designAltText: '  Bracket  ',
      componentAltText: { a: ' Arm ', b: 42 as never, c: '   ' },
      renderAltText: null as never,
    });
    expect(state.prefs.announce).toBe(false);
    expect(state.prefs.colourMap).toBe('viridis');
    expect(state.prefs.motion).toBe('system');
    expect(state.prefs.textScale).toBe(1.5);
    expect(state.designAltText).toBe('Bracket');
    expect(state.componentAltText).toEqual({ a: 'Arm' });
    expect(state.renderAltText).toEqual({});
    expect(normalizeCadAccessibility(undefined).prefs.announce).toBe(true);
  });

  test('alt text falls back to name', () => {
    const state = normalizeCadAccessibility({
      designAltText: 'Housing',
      componentAltText: { c1: 'Left arm' },
      renderAltText: {},
      prefs: undefined as never,
    });
    expect(altTextFor(state, 'design', '', 'Untitled')).toBe('Housing');
    expect(altTextFor(state, 'component', 'c1', 'Arm')).toBe('Left arm');
    expect(altTextFor(state, 'component', 'c2', 'Arm')).toBe('Arm');
    expect(altTextFor(state, 'render', 'r1', 'Front')).toBe('Front');
  });
});

describe('colour-independent state + colour maps', () => {
  test('every state has icon, pattern and EN/CS/SK text', () => {
    for (const id of ['fully-constrained', 'error', 'warning', 'suppressed'] as const) {
      const descriptor = stateDescriptor(id);
      expect(descriptor.icon.length).toBeGreaterThan(0);
      expect(descriptor.pattern.length).toBeGreaterThan(0);
      expect(descriptor.label.en).not.toBe(descriptor.label.cs);
      expect(descriptor.label.sk.length).toBeGreaterThan(0);
    }
  });

  test('colour maps sample endpoints, clamp and interpolate', () => {
    expect(colourMapAt('viridis', 0)).toBe('#440154');
    expect(colourMapAt('viridis', 1)).toBe('#FDE725');
    expect(colourMapAt('viridis', -3)).toBe('#440154');
    expect(colourMapAt('cividis', 2)).toBe('#FEE838');
    expect(colourMapAt('monochrome', 0.5)).toMatch(/^#[0-9A-F]{6}$/);
  });

  test('legend stops carry localised labels', () => {
    const legend = colourMapLegend('viridis', 0, 100, 'MPa', 'cs');
    expect(legend).toHaveLength(5);
    expect(legend[0]?.label).toContain('0,00 MPa');
    expect(legend[4]?.label).toContain('100,00 MPa');
    expect(legend[2]?.fraction).toBe(0.5);
  });

  test('viewport contrast: high-contrast palette passes, grey-on-grey fails', () => {
    expect(viewportContrastCheck(HIGH_CONTRAST_VIEWPORT).allPass).toBe(true);
    const poor = viewportContrastCheck({
      background: '#808080',
      edge: '#8A8A8A',
      face: '#7A7A7A',
      highlight: '#909090',
    });
    expect(poor.allPass).toBe(false);
    expect(poor.entries.every((entry) => entry.ratio < 3)).toBe(true);
  });
});

describe('locale formatting', () => {
  test('decimal comma CS/SK, point EN, unit symbols', () => {
    expect(formatCadNumber(12.5, 'en', { unit: 'mm' })).toBe('12.50 mm');
    expect(formatCadNumber(12.5, 'cs', { unit: 'mm' })).toContain('12,50 mm');
    expect(formatCadNumber(12.5, 'sk', { unit: 'mm' })).toContain('12,50 mm');
    expect(dimensionLabel('Depth', 5, 'mm', 'cs')).toContain('Depth: 5,00 mm');
    expect(normalizeCadLocale('cs-CZ')).toBe('cs');
    expect(normalizeCadLocale('de-DE')).toBe('en');
  });

  test('plural categories CS/SK', () => {
    expect(formatCadCount(1, 'feature', 'cs')).toContain('1 prvek');
    expect(formatCadCount(3, 'feature', 'cs')).toContain('3 prvky');
    expect(formatCadCount(5, 'feature', 'cs')).toContain('5 prvků');
    expect(formatCadCount(2, 'body', 'sk')).toContain('2 telesá');
    expect(formatCadCount(1, 'version', 'en')).toBe('1 version');
    expect(formatCadCount(4, 'version', 'en')).toBe('4 versions');
  });

  test('dates localise, junk passes through', () => {
    expect(formatCadDate('2026-12-27T10:00:00Z', 'en')).toContain('2026');
    expect(formatCadDate('not-a-date', 'cs')).toBe('not-a-date');
  });
});

describe('announcements, tree, terminology, diagnostics', () => {
  test('announcements localise with politeness', () => {
    expect(cadAnnouncement({ kind: 'feature-created', name: 'Extrude1' }, 'cs').text).toContain(
      'Extrude1',
    );
    const error = cadAnnouncement({ kind: 'recompute-error', message: 'boom' }, 'en');
    expect(error.politeness).toBe('assertive');
    expect(error.text).toContain('boom');
    expect(
      cadAnnouncement({ kind: 'solver-state', status: 'fully-constrained', dof: 0 }, 'sk').text,
    ).toContain('0');
    expect(cadAnnouncement({ kind: 'recompute-ok', featureCount: 3 }, 'cs').text).toContain(
      '3 prvky',
    );
  });

  test('accessible tree: groups, levels, positions, state text, alt text', () => {
    const design = defaultCadDesign();
    design.components = [
      {
        id: 'c1',
        name: 'Arm',
        definitionId: 'd1',
        transform: { translation: [0, 0, 0], rotation: [0, 0, 0] },
        suppressed: true,
      },
    ];
    design.renderGallery = [
      { id: 'r1', name: 'Front', sceneName: 'S', width: 800, height: 600, createdAt: '2026-12-27' },
    ];
    design.accessibility = normalizeCadAccessibility({
      ...normalizeCadAccessibility(undefined),
      componentAltText: { c1: 'Left arm assembly' },
    });
    const tree = accessibleCadTree(design, 'en');
    expect(tree[0]?.kind).toBe('group');
    const features = tree.filter((item) => item.kind === 'feature');
    expect(features.length).toBe(design.features.length);
    expect(features[0]?.level).toBe(2);
    expect(features[0]?.posInSet).toBe(1);
    expect(features[0]?.setSize).toBe(design.features.length);
    const component = tree.find((item) => item.id === 'component:c1');
    expect(component?.state).toBe('suppressed');
    expect(component?.stateLabel).toBe('Suppressed');
    expect(component?.altText).toBe('Left arm assembly');
    expect(tree.find((item) => item.id === 'render:r1')?.altText).toBe('Front');
  });

  test('terminology, key labels, diagnostics keep values', () => {
    expect(cadTerm('sketch', 'cs')).toBe('Skica');
    expect(cadTerm('joint', 'sk')).toContain('Väzba');
    expect(cadTerm('unknown-term', 'en')).toBe('unknown-term');
    expect(keyLabel('mod+shift+k')).toBe('Mod+Shift+K');
    expect(keyLabel('ctrl+enter')).toBe('Mod+Enter');
    expect(
      cadDiagnostic('invalid-dimension', { name: 'Depth', value: -5, unit: 'mm' }, 'cs'),
    ).toContain('-5 mm');
    expect(cadDiagnostic('kernel-unavailable', {}, 'sk')).toContain('jadro');
  });

  test('motion + target decisions', () => {
    const prefs = normalizeCadAccessibility(undefined).prefs;
    expect(cadMotionDecision(prefs, true).reduced).toBe(true);
    expect(cadMotionDecision({ ...prefs, motion: 'full' }, true).reduced).toBe(false);
    expect(cadMotionDecision({ ...prefs, motion: 'reduced' }, false).fpsCap).toBe(12);
    expect(cadTargetSizePx(prefs, false)).toBe(28);
    expect(cadTargetSizePx(prefs, true)).toBe(44);
    expect(cadTargetSizePx({ ...prefs, largeTargets: true }, false)).toBe(44);
  });
});
