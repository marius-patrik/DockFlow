import { describe, expect, test } from 'bun:test';
import { tsStructure } from '../../scripts/ts-structure';
import { readSourceWithParts } from './read-source-with-parts';

/**
 * 2026-12-28 (screenshot of the Dockflow sidebar footer):
 * Settings, Language and Edit shell layout belong in the account
 * submenu, not as separate rows above the account row. The account
 * dropdown is shared by every placement (sidebar/bar/activity), so
 * the items render there unconditionally; signed out keeps the rows
 * beside Sign in because there is no account menu yet.
 */
const auth = readSourceWithParts('packages/client/src/components/AuthControls/account-menu.tsx');
const usages = tsStructure(auth).jsxUsages;

function occurrences(tag: string): number {
  return usages.filter((usage) => usage === tag).length;
}

describe('account submenu', () => {
  test('Settings, Language and Edit shell layout are account-dropdown items', () => {
    expect(occurrences('AccountSettingsItem')).toBe(1);
    expect(occurrences('AccountLanguageMenu')).toBe(1);
    // Not gated on placement: the sidebar dropdown gets them too.
    // Parsed JSX usage order: settings, then language, in the menu.
    expect(tsStructure(auth).identifiers).toContain('menuContent');
    const settings = usages.indexOf('AccountSettingsItem');
    const language = usages.indexOf('AccountLanguageMenu');
    expect(settings).toBeGreaterThanOrEqual(0);
    expect(language).toBeGreaterThan(settings);
    const lines = auth.split('\n').map((line) => line.trim());
    const settingsLine = lines.findIndex((line) => line === '<AccountSettingsItem />');
    const editLayout = lines.findIndex(
      (line, index) => index > settingsLine && line.includes('Edit shell layout'),
    );
    expect(editLayout).toBeGreaterThan(settingsLine);
  });

  test('signed-in sidebar shows the account row only, no rows above it', () => {
    // Signed-out bar + signed-out sidebar are the only row placements.
    expect(occurrences('SignedOutSettingsButton')).toBe(2);
    expect(occurrences('SignedOutLanguageMenu')).toBe(2);
    expect(usages.filter((usage) => usage.includes('data-account-variant="sidebar"'))).toHaveLength(
      1,
    );
  });
});
