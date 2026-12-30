import { describe, expect, test } from 'bun:test';
import { parseYaml } from '@/lib/parse-yaml';
import { SETTING_DEFAULTS } from '@/lib/settings-defaults';
import { THEME_MANAGED_KEYS } from '@/lib/theme-stack';
import { resolveAutoForwardPorts } from '@/lib/workbench-options/resolve-auto-forward-ports';
import { resolveDebugOpenDebug } from '@/lib/workbench-options/resolve-debug-open-debug';
import { resolveDebugToolBarLocation } from '@/lib/workbench-options/resolve-debug-tool-bar-location';
import { resolveInlineAgentEnabled } from '@/lib/workbench-options/resolve-inline-agent-enabled';
import { resolveOpenRepositoryInParentFolders } from '@/lib/workbench-options/resolve-open-repository-in-parent-folders';
import { resolveSimpleDialogEnable } from '@/lib/workbench-options/resolve-simple-dialog-enable';
import { resolveWorkspaceTrustEnabled } from '@/lib/workbench-options/resolve-workspace-trust-enabled';
import { WORKSPACE_SETTING_KEYS } from '@/lib/workbench-options/workspace-setting-keys';
import schemaYaml from '../../../settings.yaml';

const KEYS = [
  'git.openRepositoryInParentFolders',
  'debug.toolBarLocation',
  'debug.openDebug',
  'security.workspace.trust.enabled',
  'remote.autoForwardPorts',
  'inlineAgent.enabled',
  'files.simpleDialog.enable',
] as const;

describe('settings batch 5 resolvers', () => {
  test('enum junk resolves to stock default', () => {
    expect(resolveOpenRepositoryInParentFolders('always')).toBe('always');
    expect(resolveOpenRepositoryInParentFolders('junk')).toBe('never');
    expect(resolveDebugToolBarLocation('docked')).toBe('docked');
    expect(resolveDebugToolBarLocation(undefined)).toBe('floating');
    expect(resolveDebugOpenDebug('openOnSessionStart')).toBe('openOnSessionStart');
    expect(resolveDebugOpenDebug(42)).toBe('openOnDebugBreak');
  });
  test('boolean defaults match VS Code', () => {
    expect(resolveWorkspaceTrustEnabled(undefined)).toBe(true);
    expect(resolveWorkspaceTrustEnabled(false)).toBe(false);
    expect(resolveAutoForwardPorts(undefined)).toBe(true);
    expect(resolveInlineAgentEnabled(false)).toBe(false);
    expect(resolveSimpleDialogEnable(undefined)).toBe(false);
    expect(resolveSimpleDialogEnable(true)).toBe(true);
  });
  test('schema/defaults/workspace/theme-managed contract', () => {
    const schema = parseYaml<{ sections: { fields: { key: string }[] }[] }>(schemaYaml);
    const schemaKeys = schema.sections.flatMap((section) =>
      section.fields.map((field) => field.key),
    );
    for (const key of KEYS) {
      expect(schemaKeys).toContain(key);
      expect(SETTING_DEFAULTS[key]).toBeDefined();
      expect(WORKSPACE_SETTING_KEYS).toContain(key);
      expect(THEME_MANAGED_KEYS).toContain(key);
    }
  });
});
