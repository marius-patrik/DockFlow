import { describe, expect, test } from 'bun:test';
import { readSourceWithParts } from './read-source-with-parts';

/**
 * 2026-12-28 (screenshot of the Dockflow sidebar footer):
 * Settings, Language and Edit shell layout belong in the account
 * submenu, not as separate rows above the account row. The account
 * dropdown is shared by every placement (sidebar/bar/activity), so
 * the items render there unconditionally; signed out keeps the rows
 * beside Sign in because there is no account menu yet.
 */
const auth = readSourceWithParts('packages/client/src/components/AuthControls.tsx');

function occurrences(needle: string): number {
  return auth.split(needle).length - 1;
}

describe('account submenu', () => {
  test('Settings, Language and Edit shell layout are account-dropdown items', () => {
    expect(occurrences('<AccountSettingsItem />')).toBe(1);
    expect(occurrences('<AccountLanguageMenu />')).toBe(1);
    // Not gated on placement: the sidebar dropdown gets them too.
    expect(auth).not.toMatch(/variant !== 'sidebar' \? \(\s*<>\s*<DropdownMenuSeparator/);
    const menuStart = auth.indexOf('const menuContent');
    const settings = auth.indexOf('<AccountSettingsItem />');
    const language = auth.indexOf('<AccountLanguageMenu />');
    const editLayout = auth.indexOf('Edit shell layout', settings);
    expect(menuStart).toBeGreaterThanOrEqual(0);
    expect(settings).toBeGreaterThan(menuStart);
    expect(language).toBeGreaterThan(settings);
    expect(editLayout).toBeGreaterThan(language);
  });

  test('signed-in sidebar shows the account row only, no rows above it', () => {
    // Signed-out bar + signed-out sidebar are the only row placements.
    expect(occurrences('<SignedOutSettingsButton />')).toBe(2);
    expect(occurrences('<SignedOutLanguageMenu />')).toBe(2);
    const sidebarAccount = auth.indexOf('data-account-variant="sidebar"');
    expect(sidebarAccount).toBeGreaterThanOrEqual(0);
    const beforeAccount = auth.slice(auth.lastIndexOf('return (', sidebarAccount), sidebarAccount);
    expect(beforeAccount).not.toContain('SignedOutSettingsButton');
    expect(beforeAccount).not.toContain('SignedOutLanguageMenu');
    expect(beforeAccount).not.toContain('Edit shell layout</span>');
  });
});
