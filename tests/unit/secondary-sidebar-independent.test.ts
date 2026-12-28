import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

/**
 * Patrik 2026-12-28: "I have secondary sidebar set to left and primary
 * on right but secondary opens on right and closes primary."
 * The secondary sidebar side/width/visibility are independent of the
 * primary sidebar — no code path may derive one from the other.
 */
const read = (path: string) => readFileSync(path, 'utf8');

describe('secondary sidebar independence', () => {
  test('edge area reads/writes its own side+width settings', () => {
    const edgeAreas = read('src/lib/layout/edge-areas.ts');
    expect(edgeAreas).toContain("values['general.secondarySidebarWidth']");
    expect(edgeAreas).toContain("values['general.secondarySidebarSide']");
    expect(edgeAreas).toContain("persistSetting('general.secondarySidebarSide', location)");
    expect(edgeAreas).not.toContain("values['appearance.sidebarPosition']");
    expect(edgeAreas).not.toContain("values['appearance.sidebarWidth']");
    expect(edgeAreas).not.toContain("persistSetting('appearance.sidebarPosition'");
  });

  test('App never forces secondary side/width from primary settings', () => {
    const app = read('src/App.tsx');
    expect(app).not.toContain('setSecondarySidebarSide(sidebarPosition)');
    expect(app).not.toContain('setSecondarySidebarWidth(sidebarWidthSetting)');
    expect(app).toContain('setSecondarySidebarSide(secondarySidebarSideSetting)');
  });

  test('primary resolver has no secondary inputs (no content swap)', () => {
    const resolver = read('src/lib/shell-sidebar/resolve-shell-sidebar.ts');
    expect(resolver).not.toContain('secondarySidebarOpen');
    expect(resolver).not.toContain('legacySecondary');
    expect(resolver).not.toContain("'tabs'");
    const appSidebar = read('src/components/AppSidebar.tsx');
    expect(appSidebar).not.toContain('secondarySidebarOpen');
  });
});
