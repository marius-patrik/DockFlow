import { describe, expect, test } from 'bun:test';
import {
  resolveAutoForwardPorts,
  resolveDebugOpenDebug,
  resolveDebugToolBarLocation,
  resolveInlineAgentEnabled,
  resolveOpenRepositoryInParentFolders,
  resolveSimpleDialogEnable,
  resolveWorkspaceTrustEnabled,
} from '@dockflow/lib/workbench-options/resolve-settings-batch5';
import { WORKSPACE_SETTING_KEYS } from '@dockflow/plugin-preferences/functions/workspace-setting-keys';
import { parseYaml } from '@/lib/parse-yaml';
import { SETTING_DEFAULTS } from '@/lib/settings-defaults';
import { THEME_MANAGED_KEYS } from '@/lib/theme-stack';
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
