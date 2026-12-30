import { describe, expect, test } from 'bun:test';
import { join } from 'node:path';
import { classifyClientFile } from '../../scripts/classify-client-file';
import { inventoryClientFiles } from '../../scripts/inventory-client-files';
import { inventoryClientTree } from '../../scripts/inventory-client-tree';
import { PLUGIN_NAMES } from '../../scripts/package-inventory';

// Phase-0 strangler inventory (multipackage-workspace.md step 0,
// PLAN row 36): every packages/client/src file maps to exactly one
// extraction target, unmapped stays zero, and all 24 plugins plus
// client/lib/server/resourcepacks carry a measured file count.

const root = join(import.meta.dirname, '..', '..', '..');

describe('package inventory classification', () => {
  test('maps shell, db, i18n and entry files to their packages', () => {
    expect(classifyClientFile('App.tsx')).toBe('packages/client');
    expect(classifyClientFile('index.css')).toBe('packages/client');
    expect(classifyClientFile('hooks/use-panel.ts')).toBe('packages/client');
    expect(classifyClientFile('db/schema.ts')).toBe('packages/server');
    expect(classifyClientFile('i18n/en/common.json')).toBe('resourcepacks/dockflow');
    expect(classifyClientFile('lib/language-pack/rtl.ts')).toBe('resourcepacks/dockflow');
    expect(classifyClientFile('components/hairline/button.tsx')).toBe('packages/lib');
    expect(classifyClientFile('components/ui/dialog.tsx')).toBe('packages/lib');
    expect(classifyClientFile('components/Omnibar.tsx')).toBe('packages/lib');
    expect(classifyClientFile('lib/settings-schema.ts')).toBe('packages/lib');
    expect(classifyClientFile('lib/panel-ux/focus.ts')).toBe('packages/lib');
    expect(classifyClientFile('lib/plugins/build-plugin-rows.ts')).toBe('packages/lib');
  });

  test('maps domain files to plugins under the decided renames', () => {
    expect(classifyClientFile('lib/blender/mesh.ts')).toBe('plugins/3d');
    expect(classifyClientFile('lib/kicad/board.ts')).toBe('plugins/pcb');
    expect(classifyClientFile('components/illustrator/pen.tsx')).toBe('plugins/vector');
    expect(classifyClientFile('lib/github-search.ts')).toBe('plugins/forge');
    expect(classifyClientFile('components/flow/node.tsx')).toBe('plugins/diagram');
    expect(classifyClientFile('panels/PdfPanel.tsx')).toBe('plugins/document');
    expect(classifyClientFile('panels/ProblemsPanel.tsx')).toBe('plugins/code');
    expect(classifyClientFile('panels/SettingsPanel.tsx')).toBe('plugins/preferences');
    expect(classifyClientFile('panels/use-kicad-panel-state.ts')).toBe('plugins/pcb');
    expect(classifyClientFile('lib/keychain-crypto/vault.ts')).toBe('plugins/keychain');
    expect(classifyClientFile('lib/theme-var-editor/vars.ts')).toBe('plugins/appearance');
    expect(classifyClientFile('lib/declarative-layout/tree.ts')).toBe('packages/lib');
    expect(classifyClientFile('components/settings/row.tsx')).toBe('plugins/preferences');
  });

  test('maps invites, SSH identity and node trash to their owners', () => {
    expect(classifyClientFile('components/InviteAcceptDialog.tsx')).toBe('packages/lib');
    expect(classifyClientFile('components/WorkspaceInvites.tsx')).toBe('packages/lib');
    expect(classifyClientFile('lib/invite-link/parse-invite-token.ts')).toBe('packages/lib');
    expect(classifyClientFile('components/SshIdentitySettings.tsx')).toBe('plugins/remote');
    expect(classifyClientFile('components/node-trash/NodeTrashDialog.tsx')).toBe(
      'plugins/explorer',
    );
  });

  test('flat split files inherit their parent module target', () => {
    expect(classifyClientFile('lib/apply-theme.ts')).toBe('plugins/sheet');
    expect(classifyClientFile('lib/ab-loop-action.ts')).toBe('plugins/video');
    expect(classifyClientFile('components/focus-form-field.tsx')).toBe('packages/lib');
    expect(classifyClientFile('panels/hit-node.ts')).toBe('plugins/vector');
  });

  test('a new unclassified domain segment is unmapped, by name', () => {
    const inventory = inventoryClientFiles([
      'lib/quantum-teleport/engine.ts',
      'components/QuantumPanel.tsx',
      'panels/QuantumPanel.tsx',
      'lib/blender/mesh.ts',
    ]);
    expect(inventory.total).toBe(4);
    expect(inventory.counts).toEqual({ unmapped: 3, 'plugins/3d': 1 });
    expect(inventory.unmapped).toEqual([
      'lib/quantum-teleport/engine.ts',
      'components/QuantumPanel.tsx',
      'panels/QuantumPanel.tsx',
    ]);
  });
});

describe('package inventory over the real client tree', () => {
  test('every file is mapped and every unextracted target carries files', () => {
    const inventory = inventoryClientTree(root);
    expect(inventory.unmapped).toEqual([]);
    expect(inventory.total).toBeGreaterThan(2100);
    const expectedTargets = [
      'packages/client',
      'packages/lib',
      'packages/server',
      'resourcepacks/dockflow',
      // appearance, diagram, forge, git, layout, sheet and terminal are fully extracted:
      // appearance, diagram, forge, git, layout, pcb, sheet, terminal and vector are fully extracted:
      // appearance, diagram, forge, git, keychain, layout, pcb, sheet, terminal and vector are fully extracted:
      // appearance, diagram, forge, git, keychain, layout, pcb, preferences, sheet, terminal and vector are fully extracted:
      // 3d, appearance, diagram, forge, git, keychain, layout, pcb, preferences, sheet, terminal and vector are fully extracted:
      // 3d, appearance, diagram, document, forge, git, keychain, layout, pcb, preferences, sheet, terminal and vector are fully extracted:
      // 3d, appearance, diagram, document, forge, git, image, keychain, layout, pcb, preferences, sheet, terminal and vector are fully extracted:
      // 3d, appearance, cad, diagram, document, forge, git, image, keychain, layout, pcb, preferences, sheet, terminal and vector are fully extracted:
      // 3d, appearance, browser, cad, diagram, document, forge, git, image, keychain, layout, pcb, preferences, sheet, terminal and vector are fully extracted:
      // 3d, appearance, browser, cad, diagram, document, forge, git, image, keychain, layout, pcb, preferences, sheet, slide, terminal and vector are fully extracted:
      // 3d, appearance, browser, cad, diagram, document, forge, git, image, keychain, layout, pcb, preferences, remote, sheet, slide, terminal and vector are fully extracted:
      // 3d, appearance, browser, cad, diagram, document, explorer, forge, git, image, keychain, layout, pcb, preferences, remote, sheet, slide, terminal and vector are fully extracted:
      // 3d, agent, appearance, browser, cad, diagram, document, explorer, forge, git, image, keychain, layout, pcb, preferences, remote, sheet, slide, terminal and vector are fully extracted:
      // no client file maps to them any more.
      ...PLUGIN_NAMES.filter(
        (name) =>
          name !== '3d' &&
          name !== 'agent' &&
          name !== 'appearance' &&
          name !== 'browser' &&
          name !== 'cad' &&
          name !== 'diagram' &&
          name !== 'document' &&
          name !== 'explorer' &&
          name !== 'forge' &&
          name !== 'git' &&
          name !== 'image' &&
          name !== 'keychain' &&
          name !== 'layout' &&
          name !== 'pcb' &&
          name !== 'preferences' &&
          name !== 'remote' &&
          name !== 'sheet' &&
          name !== 'terminal',
          name !== 'slide' &&
          name !== 'terminal' &&
          name !== 'vector',
      ).map((name) => `plugins/${name}`),
    ].sort();
    expect(Object.keys(inventory.counts).sort()).toEqual(expectedTargets);
    for (const target of expectedTargets) {
      expect(inventory.counts[target]).toBeGreaterThan(0);
    }
  });
});
