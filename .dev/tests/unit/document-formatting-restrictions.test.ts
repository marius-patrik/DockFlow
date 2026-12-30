import { describe, expect, test } from 'bun:test';
import {
  allowedStyleGallery,
  canApplyDirectFormatting,
  canApplyStyle,
  canSwitchQuickStyleSet,
  canSwitchTheme,
  formattingPresetSelection,
  formattingRestrictionIssues,
  formattingRestrictionsSummary,
  normalizeFormattingRestrictions,
  planFormattingEnforcement,
  type StyleRef,
  toggleAllowedStyle,
  toProtectAllowedStyles,
} from '../../../packages/client/src/lib/document/formatting-restrictions';
import { DOCUMENT_STYLES } from '../../../packages/client/src/lib/document/styles';

const catalogue: StyleRef[] = [
  { id: 'normal', kind: 'paragraph', recommended: true },
  { id: 'heading-1', kind: 'paragraph', recommended: true, linkedId: 'heading-1-char' },
  { id: 'heading-1-char', kind: 'character', recommended: true, linkedId: 'heading-1' },
  { id: 'quote', kind: 'paragraph', recommended: false },
  { id: 'secret', kind: 'paragraph', recommended: true, hidden: true },
];

const on = (raw: Record<string, unknown> = {}) =>
  normalizeFormattingRestrictions({ enabled: true, allowedStyleIds: ['normal'], ...raw });

describe('formatting restrictions normalize', () => {
  test('legacy allowedStyles alias, dedupe, trim, junk dropped', () => {
    const s = normalizeFormattingRestrictions({
      allowedStyles: [' normal ', 'normal', '', 42, 'quote'],
      blockThemeSwitching: 'yes',
    });
    expect(s).toEqual({
      // A stored allow list with no enabled flag means restrictions were on.
      enabled: true,
      allowedStyleIds: ['normal', 'quote'],
      blockThemeSwitching: false,
      blockQuickStyleSetSwitching: false,
      allowAutoFormatOverride: false,
    });
  });

  test('junk and explicit disabled stay disabled', () => {
    expect(normalizeFormattingRestrictions(null).enabled).toBe(false);
    expect(normalizeFormattingRestrictions('nope').allowedStyleIds).toEqual([]);
    const off = normalizeFormattingRestrictions({ enabled: false, allowedStyleIds: ['normal'] });
    expect(off.enabled).toBe(false);
    expect(toProtectAllowedStyles(off)).toEqual([]);
  });
});

describe('formatting restriction decisions', () => {
  test('only allowed styles apply while on; everything applies while off', () => {
    const s = on({ allowedStyleIds: ['normal', 'heading-1'] });
    expect(canApplyStyle(s, 'heading-1')).toEqual({ allowed: true, reason: 'allowed-style' });
    expect(canApplyStyle(s, 'quote')).toEqual({ allowed: false, reason: 'style-not-allowed' });
    // Fail-closed: an id outside the catalogue is refused, not waved through.
    expect(canApplyStyle(s, 'no-such-style').allowed).toBe(false);
    const off = normalizeFormattingRestrictions({});
    expect(canApplyStyle(off, 'quote')).toEqual({ allowed: true, reason: 'unrestricted' });
  });

  test('direct formatting is refused while on, AutoFormat override is opt-in', () => {
    expect(canApplyDirectFormatting(on())).toEqual({
      allowed: false,
      reason: 'direct-formatting-restricted',
    });
    expect(canApplyDirectFormatting(on(), 'autoformat').allowed).toBe(false);
    const override = on({ allowAutoFormatOverride: true });
    expect(canApplyDirectFormatting(override, 'autoformat')).toEqual({
      allowed: true,
      reason: 'autoformat-override',
    });
    expect(canApplyStyle(override, 'quote', 'autoformat').allowed).toBe(true);
    // The override never widens what the user may do directly.
    expect(canApplyStyle(override, 'quote').allowed).toBe(false);
    expect(canApplyDirectFormatting(override).allowed).toBe(false);
  });

  test('theme and Quick Style Set blocks apply only while on', () => {
    const blocked = on({ blockThemeSwitching: true, blockQuickStyleSetSwitching: true });
    expect(canSwitchTheme(blocked)).toEqual({
      allowed: false,
      reason: 'theme-switching-blocked',
    });
    expect(canSwitchQuickStyleSet(blocked).allowed).toBe(false);
    expect(canSwitchTheme(on()).allowed).toBe(true);
    const off = normalizeFormattingRestrictions({
      enabled: false,
      blockThemeSwitching: true,
      blockQuickStyleSetSwitching: true,
    });
    expect(canSwitchTheme(off).allowed).toBe(true);
    expect(canSwitchQuickStyleSet(off).allowed).toBe(true);
  });
});

describe('formatting restriction presets and gallery', () => {
  test('all/recommended skip hidden, in-use keeps used, none clears', () => {
    expect(formattingPresetSelection('all', catalogue)).toEqual([
      'normal',
      'heading-1',
      'heading-1-char',
      'quote',
    ]);
    expect(formattingPresetSelection('recommended', catalogue)).toEqual([
      'normal',
      'heading-1',
      'heading-1-char',
    ]);
    expect(formattingPresetSelection('in-use', catalogue, ['quote', 'secret', 'ghost'])).toEqual([
      'quote',
      'secret',
    ]);
    expect(formattingPresetSelection('none', catalogue, ['normal'])).toEqual([]);
  });

  test('gallery offers only allowed visible styles while on', () => {
    const s = on({ allowedStyleIds: ['quote', 'secret', 'normal'] });
    expect(allowedStyleGallery(s, catalogue).map((style) => style.id)).toEqual(['normal', 'quote']);
    const off = normalizeFormattingRestrictions({});
    expect(allowedStyleGallery(off, catalogue).map((style) => style.id)).toEqual([
      'normal',
      'heading-1',
      'heading-1-char',
      'quote',
    ]);
  });

  test('toggle is its own inverse and ignores blank ids', () => {
    const s = on();
    const toggled = toggleAllowedStyle(s, 'quote');
    expect(toggled.allowedStyleIds).toEqual(['normal', 'quote']);
    expect(toggleAllowedStyle(toggled, 'quote')).toEqual(s);
    expect(toggleAllowedStyle(s, '  ')).toBe(s);
  });
});

describe('formatting restriction validation and enforcement', () => {
  test('named issues: empty list, unknown, hidden, linked twin, stale state', () => {
    expect(
      formattingRestrictionIssues(on({ allowedStyleIds: [] }), catalogue).map((i) => i.code),
    ).toEqual(['no-allowed-styles']);
    const codes = formattingRestrictionIssues(
      on({ allowedStyleIds: ['ghost', 'secret', 'heading-1'] }),
      catalogue,
    ).map((i) => i.code);
    expect(codes).toEqual([
      'unknown-allowed-style',
      'hidden-allowed-style',
      'linked-twin-not-allowed',
    ]);
    const stale = normalizeFormattingRestrictions({
      enabled: false,
      allowedStyleIds: ['normal'],
      blockThemeSwitching: true,
    });
    expect(formattingRestrictionIssues(stale, catalogue).map((i) => i.code)).toEqual([
      'allowed-styles-while-disabled',
      'switch-blocks-while-disabled',
    ]);
    expect(
      formattingRestrictionIssues(
        on({ allowedStyleIds: ['normal', 'heading-1', 'heading-1-char'] }),
        catalogue,
      ),
    ).toEqual([]);
  });

  test('enforcement plan names exactly what would be stripped', () => {
    const s = on({ allowedStyleIds: ['normal', 'heading-1'] });
    expect(planFormattingEnforcement(s, ['normal', 'quote', 'quote', 'heading-1'])).toEqual({
      keepStyleIds: ['normal', 'heading-1'],
      removeStyleIds: ['quote'],
      requiresCleanup: true,
    });
    expect(planFormattingEnforcement(s, ['normal']).requiresCleanup).toBe(false);
    expect(planFormattingEnforcement(normalizeFormattingRestrictions({}), ['quote'])).toEqual({
      keepStyleIds: ['quote'],
      removeStyleIds: [],
      requiresCleanup: false,
    });
  });

  test('protect bridge and summary', () => {
    const s = on({ allowedStyleIds: ['normal', 'ghost'], blockThemeSwitching: true });
    expect(toProtectAllowedStyles(s)).toEqual(['normal', 'ghost']);
    expect(formattingRestrictionsSummary(s, catalogue)).toEqual({
      enabled: true,
      allowedStyleCount: 2,
      unknownAllowedStyleCount: 1,
      blockThemeSwitching: true,
      blockQuickStyleSetSwitching: false,
      allowAutoFormatOverride: false,
    });
  });
});

describe('formatting restrictions against the real style catalogue', () => {
  test('recommended preset applies cleanly and validates without unknowns', () => {
    const allowed = formattingPresetSelection('recommended', DOCUMENT_STYLES);
    expect(allowed.length).toBeGreaterThan(0);
    expect(allowed).toContain('normal');
    const s = normalizeFormattingRestrictions({ enabled: true, allowedStyleIds: allowed });
    for (const styleId of allowed) expect(canApplyStyle(s, styleId).allowed).toBe(true);
    const issues = formattingRestrictionIssues(s, DOCUMENT_STYLES);
    expect(issues.map((i) => i.code)).toEqual([
      'linked-twin-not-allowed',
      'linked-twin-not-allowed',
      'linked-twin-not-allowed',
      'linked-twin-not-allowed',
      'linked-twin-not-allowed',
      'linked-twin-not-allowed',
    ]);
    // Every style the gallery offers under the restriction is applicable.
    for (const style of allowedStyleGallery(s, DOCUMENT_STYLES))
      expect(canApplyStyle(s, style.id).allowed).toBe(true);
  });

  test('property: normalize is idempotent and presets stay inside the catalogue (seeded)', () => {
    let seed = 0x45_10;
    const rand = (): number => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    const ids = DOCUMENT_STYLES.map((style) => style.id);
    for (let n = 0; n < 200; n += 1) {
      const raw = {
        enabled: rand() < 0.5,
        allowedStyleIds: ids.filter(() => rand() < 0.1),
        blockThemeSwitching: rand() < 0.5,
        blockQuickStyleSetSwitching: rand() < 0.5,
        allowAutoFormatOverride: rand() < 0.5,
      };
      const once = normalizeFormattingRestrictions(raw);
      expect(normalizeFormattingRestrictions(once)).toEqual(once);
      const inUse = ids.filter(() => rand() < 0.1);
      const preset = formattingPresetSelection('in-use', DOCUMENT_STYLES, inUse);
      // Enforcing an in-use preset never strips current formatting.
      const s = normalizeFormattingRestrictions({ enabled: true, allowedStyleIds: preset });
      expect(planFormattingEnforcement(s, inUse).removeStyleIds).toEqual([]);
    }
  });
});
