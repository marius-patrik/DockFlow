import { beforeAll, describe, expect, test } from 'bun:test';
import { layoutDocumentFromProfileLayer } from '../../../packages/client/src/lib/declarative-layout/layout-document-from-profile-layer';
import { patchLayoutDocument } from '../../../packages/client/src/lib/declarative-layout/patch-layout-document';
import { profileSettingsFromLayoutDocument } from '../../../packages/client/src/lib/declarative-layout/profile-settings-from-layout-document';
import { stackProfileLayoutLayers } from '../../../packages/client/src/lib/declarative-layout/stack-profile-layout-layers';
import type { LayoutNode } from '../../../packages/client/src/lib/declarative-layout/types';
import {
  BUILTIN_PROFILES,
  ensureBuiltinProfile,
  PROFILE_EXTRA_DEFAULTS,
  resolveStack,
  THEME_MANAGED_KEYS,
  userOverrides,
} from '../../../packages/client/src/lib/theme-stack';
import { collectLayoutDiagnostics } from '../../../plugins/layout/functions/declarative-layout/collect-layout-diagnostics';
import { layoutElementCatalogue } from '../../../plugins/layout/functions/declarative-layout/layout-element-catalogue';

const KNOWN = new Set(layoutElementCatalogue([]).map((entry) => entry.elementId));

function findNode(node: LayoutNode, id: string): LayoutNode | null {
  if (node.id === id) return node;
  if ('children' in node) {
    for (const child of node.children) {
      const found = findNode(child, id);
      if (found) return found;
    }
  }
  if ('panes' in node) {
    for (const pane of node.panes) {
      const found = findNode(pane.node, id);
      if (found) return found;
    }
  }
  return null;
}

const VSCODE_LIKE = {
  label: 'VS Code layout',
  settings: {
    'appearance.sidebarPosition': 'left',
    'appearance.sidebarWidth': 300,
    'appearance.density': 'compact',
    'general.pinnedPlacement': 'activity-bar',
    'general.shellLayout': {
      version: 8,
      regions: {
        titlebar: [{ instanceId: 'menubar@titlebar', elementId: 'menubar' }],
        statusbar: [{ instanceId: 'git-status@statusbar', elementId: 'git-status' }],
        sidebar: [{ instanceId: 'file-tree@sidebar', elementId: 'file-tree' }],
      },
    },
  },
};

describe('declarative layout profiles as trees (PLAN 27)', () => {
  test('a settings-only profile layer derives its whole-shell tree', () => {
    const document = layoutDocumentFromProfileLayer(VSCODE_LIKE);
    expect(document.label).toBe('VS Code layout');
    expect(findNode(document.root, 'activity-bar')).toMatchObject({ element: 'pinned-list' });
    expect(findNode(document.root, 'window-area')).toMatchObject({ windowArea: true });
    expect(findNode(document.root, 'menubar@titlebar')).toMatchObject({ element: 'menubar' });
    const main = findNode(document.root, 'main-split');
    if (!main || !('panes' in main)) throw new Error('main split');
    expect(main.panes[1]?.size).toEqual({ basis: '300px' });
    expect(collectLayoutDiagnostics(document, KNOWN)).toEqual([]);
    // Non-structural settings ride along; structure is consumed into
    // the tree, placement seeds recorded losslessly.
    expect(document.settings?.['appearance.density']).toBe('compact');
    expect(document.settings?.['appearance.sidebarPosition']).toBe('left');
    expect(document.settings?.['general.shellLayout']).toBeUndefined();
  });

  test('an explicit root tree wins over settings-derived structure', () => {
    const document = layoutDocumentFromProfileLayer({
      label: 'Custom',
      root: { container: 'column', id: 'root', children: [{ windowArea: true, id: 'wa' }] },
      settings: { 'appearance.density': 'comfortable' },
    });
    expect(findNode(document.root, 'wa')).toMatchObject({ windowArea: true });
    expect(document.settings).toEqual({ 'appearance.density': 'comfortable' });
  });

  test('a stored declarativeLayout tree wins over the v8 regions', () => {
    const stored = {
      kind: 'layout',
      version: 1,
      root: { element: 'omnibar', id: 'only' },
    };
    const document = layoutDocumentFromProfileLayer({
      settings: { ...VSCODE_LIKE.settings, 'general.declarativeLayout': stored },
    });
    expect(document.root).toMatchObject({ element: 'omnibar', id: 'only' });
    expect(document.settings?.['appearance.density']).toBe('compact');
  });

  test('a hidden bar stays in the tree as an edit-mode drop target (#1897)', () => {
    const document = layoutDocumentFromProfileLayer({
      settings: {
        ...VSCODE_LIKE.settings,
        'appearance.statusbarVisible': false,
        'appearance.sidebarVisible': false,
        'general.pinnedPlacement': 'dock-floating',
      },
    });
    // The hidden status bar keeps its node (its surface renders
    // nothing outside layout edit mode); only the hidden sidebar
    // detaches, because its pane carries a width.
    expect(findNode(document.root, 'statusbar')).toMatchObject({ container: 'row' });
    expect(findNode(document.root, 'git-status@statusbar')).toMatchObject({
      element: 'git-status',
    });
    expect(document.detached?.some((node) => node.id === 'sidebar')).toBe(true);
    expect(findNode(document.root, 'floating-dock')).toMatchObject({ element: 'pinned-list' });
  });

  test('patch-by-id replaces and removes subtrees, reporting misses', () => {
    const base = layoutDocumentFromProfileLayer(VSCODE_LIKE);
    const result = patchLayoutDocument(base, {
      'activity-bar': { element: 'pinned-list', id: 'activity-bar', props: { side: 'right' } },
      notifications: null,
      'no-such-node': { element: 'spacer' },
    });
    expect(result.applied).toEqual(['activity-bar', 'notifications']);
    expect(result.missing).toEqual(['no-such-node']);
    expect(findNode(result.document.root, 'activity-bar')).toMatchObject({
      props: { side: 'right' },
    });
    expect(findNode(result.document.root, 'notifications')).toBeNull();
    // Base untouched.
    expect(findNode(base.root, 'notifications')).not.toBeNull();
  });

  test('stacking: patch child edits the parent tree, settings merge', () => {
    const { document, missingPatches } = stackProfileLayoutLayers([
      VSCODE_LIKE,
      {
        label: 'Variant',
        settings: { 'appearance.density': 'comfortable' },
        patch: { 'floating-dock': null, 'activity-bar': null },
      },
    ]);
    expect(missingPatches).toEqual(['floating-dock']);
    expect(findNode(document.root, 'activity-bar')).toBeNull();
    expect(findNode(document.root, 'window-area')).not.toBeNull();
    expect(document.settings?.['appearance.density']).toBe('comfortable');
    expect(document.label).toBe('Variant');
  });

  test('stacking: a child layer with its own regions replaces the tree', () => {
    const { document } = stackProfileLayoutLayers([
      VSCODE_LIKE,
      {
        settings: {
          'general.shellLayout': {
            version: 8,
            regions: { titlebar: [], statusbar: [], sidebar: [] },
          },
          'general.pinnedPlacement': 'hidden',
        },
      },
    ]);
    expect(findNode(document.root, 'activity-bar')).toBeNull();
    expect(document.detached?.some((node) => node.id === 'pinned-list')).toBe(true);
  });

  test('document round-trips through profile settings persistence', () => {
    const document = layoutDocumentFromProfileLayer(VSCODE_LIKE);
    const settings = profileSettingsFromLayoutDocument(document);
    expect(settings['general.declarativeLayout']).toEqual(JSON.parse(JSON.stringify(document)));
    const restored = layoutDocumentFromProfileLayer({ settings });
    expect(JSON.parse(JSON.stringify(restored.root))).toEqual(
      JSON.parse(JSON.stringify(document.root)),
    );
    expect(restored.settings?.['appearance.density']).toBe('compact');
  });

  test('the tree is theme-managed, so profile switches capture it', () => {
    expect(THEME_MANAGED_KEYS).toContain('general.declarativeLayout');
    expect(PROFILE_EXTRA_DEFAULTS['general.declarativeLayout']).toBeNull();
    const tree = { kind: 'layout', version: 1, root: { windowArea: true } };
    const overrides = userOverrides(
      { 'general.declarativeLayout': tree },
      { 'general.declarativeLayout': null },
      { 'general.declarativeLayout': null },
    );
    expect(overrides['general.declarativeLayout']).toEqual(tree);
  });
});

describe('builtin profiles as trees', () => {
  beforeAll(async () => {
    await Promise.all(BUILTIN_PROFILES.map((p) => ensureBuiltinProfile(p.manifest.id)));
  });

  test('every builtin profile layout layer resolves to a clean tree', () => {
    for (const profile of BUILTIN_PROFILES) {
      const layer = profile.layers.layout;
      if (!layer) throw new Error(`${profile.manifest.id} layout layer`);
      const document = layoutDocumentFromProfileLayer(layer);
      expect(findNode(document.root, 'window-area')).not.toBeNull();
      expect(collectLayoutDiagnostics(document, KNOWN)).toEqual([]);
    }
  });
  test('builtin layout.yaml ships an explicit root tree (PLAN 27)', () => {
    for (const profile of BUILTIN_PROFILES) {
      const layer = profile.layers.layout;
      if (!layer) throw new Error(`${profile.manifest.id} layout layer`);
      expect(layer.root).toBeDefined();
      const explicit = layoutDocumentFromProfileLayer(layer);
      const derived = layoutDocumentFromProfileLayer({
        label: layer.label,
        settings: layer.settings,
      });
      expect(explicit.root).toEqual(derived.root);
    }
  });

  test('resolveStack resolves the explicit tree into settings (PLAN 27)', () => {
    const profile = BUILTIN_PROFILES[0];
    if (!profile) throw new Error('builtin profile');
    const resolved = resolveStack({
      activeProfileId: profile.manifest.id,
      stack: [{ profileId: profile.manifest.id, kind: 'layout', enabled: true }],
      userProfiles: [],
      base: {},
      settingsByProfile: {},
    });
    const tree = resolved['general.declarativeLayout'] as { root?: unknown };
    expect(tree.root).toEqual(layoutDocumentFromProfileLayer(profile.layers.layout as never).root);
  });
});
