import { describe, expect, test } from 'bun:test';
import { WORKSPACE_SETTING_KEYS } from '@dockflow/plugin-preferences/functions/workspace-setting-keys';
import { applyOsc7Cwd } from '@dockflow/plugin-terminal/functions/apply-osc7-cwd';
import { applyShellIntegrationOsc } from '@dockflow/plugin-terminal/functions/apply-shell-integration-osc';
import { parseTerminalProfiles } from '@dockflow/plugin-terminal/functions/parse-terminal-profiles';
import { resolveTerminalLaunch } from '@dockflow/plugin-terminal/functions/resolve-terminal-profile';
import { EMPTY_SHELL_INTEGRATION_STATE } from '@dockflow/plugin-terminal/functions/shell-integration-state';
import { parseYaml } from '@/lib/parse-yaml';
import { THEME_MANAGED_KEYS } from '@/lib/theme-stack';
import { parseTerminalArgsParam } from '../../../packages/server/src/parse-terminal-args-param';
import schemaJsonYaml from '../../../settings.yaml';

const schemaJson: any = parseYaml(schemaJsonYaml);

describe('terminal.profiles parsing', () => {
  test('parses name=path [args] entries, quotes group one arg', () => {
    expect(
      parseTerminalProfiles(
        'bash=/bin/bash; zsh login=/bin/zsh -l; fish=/usr/bin/fish -C "echo hi"',
      ),
    ).toEqual([
      { name: 'bash', path: '/bin/bash', args: [], cwd: '', env: {} },
      { name: 'zsh login', path: '/bin/zsh', args: ['-l'], cwd: '', env: {} },
      { name: 'fish', path: '/usr/bin/fish', args: ['-C', 'echo hi'], cwd: '', env: {} },
    ]);
  });

  test('junk entries drop, first duplicate wins, non-strings empty', () => {
    expect(parseTerminalProfiles('nope; =/bin/bash; x=; bash=/bin/bash; bash=/bin/zsh')).toEqual([
      { name: 'bash', path: '/bin/bash', args: [], cwd: '', env: {} },
    ]);
    expect(parseTerminalProfiles(undefined)).toEqual([]);
    expect(parseTerminalProfiles(42)).toEqual([]);
    expect(parseTerminalProfiles('')).toEqual([]);
  });

  test('caps profiles and args', () => {
    const many = Array.from({ length: 40 }, (_, i) => `p${i}=/bin/bash`).join(';');
    expect(parseTerminalProfiles(many)).toHaveLength(32);
    const args = Array.from({ length: 20 }, (_, i) => `a${i}`).join(' ');
    expect(parseTerminalProfiles(`x=/bin/bash ${args}`)[0]?.args).toHaveLength(16);
  });
});

describe('terminal launch resolution', () => {
  const profiles = parseTerminalProfiles('bash=/bin/bash; zsh=/bin/zsh -l');

  test('pick beats default profile beats shell setting beats server default', () => {
    expect(
      resolveTerminalLaunch({ profiles, pickedProfile: 'zsh', defaultProfile: 'bash' }),
    ).toEqual({ profileName: 'zsh', shell: '/bin/zsh', args: ['-l'], cwd: '', env: {} });
    expect(
      resolveTerminalLaunch({ profiles, defaultProfile: 'bash', shellSetting: '/bin/sh' }),
    ).toEqual({ profileName: 'bash', shell: '/bin/bash', args: [], cwd: '', env: {} });
    expect(resolveTerminalLaunch({ profiles, shellSetting: ' /bin/sh ' })).toEqual({
      profileName: null,
      shell: '/bin/sh',
      args: [],
      cwd: '',
      env: {},
    });
    expect(resolveTerminalLaunch({ profiles })).toEqual({
      profileName: null,
      shell: '',
      args: [],
      cwd: '',
      env: {},
    });
  });

  test('unknown names fall through instead of failing', () => {
    expect(
      resolveTerminalLaunch({ profiles, pickedProfile: 'gone', defaultProfile: 'also-gone' }),
    ).toEqual({ profileName: null, shell: '', args: [], cwd: '', env: {} });
  });
});

describe('shell integration OSC state', () => {
  test('first D before any prompt is ignored, then exit codes record', () => {
    let state = applyShellIntegrationOsc(EMPTY_SHELL_INTEGRATION_STATE, 'D;0');
    expect(state.lastExitCode).toBeNull();
    state = applyShellIntegrationOsc(state, 'A');
    state = applyShellIntegrationOsc(state, 'P;Cwd=/home/user');
    expect(state.cwd).toBe('/home/user');
    state = applyShellIntegrationOsc(state, 'D;1');
    expect(state.lastExitCode).toBe(1);
    state = applyShellIntegrationOsc(state, 'D');
    expect(state.lastExitCode).toBe(0);
    state = applyShellIntegrationOsc(state, 'D;junk');
    expect(state.lastExitCode).toBeNull();
  });

  test('OSC 7 sets percent-decoded cwd, junk is ignored', () => {
    expect(applyOsc7Cwd(EMPTY_SHELL_INTEGRATION_STATE, 'file://host/home/a%20b').cwd).toBe(
      '/home/a b',
    );
    expect(applyOsc7Cwd(EMPTY_SHELL_INTEGRATION_STATE, 'https://example.com/x').cwd).toBeNull();
  });
});

describe('terminal args WS param', () => {
  test('valid JSON string arrays pass, junk becomes empty', () => {
    expect(parseTerminalArgsParam('["-l","--init"]')).toEqual(['-l', '--init']);
    expect(parseTerminalArgsParam('not json')).toEqual([]);
    expect(parseTerminalArgsParam('{"a":1}')).toEqual([]);
    expect(parseTerminalArgsParam(null)).toEqual([]);
    expect(parseTerminalArgsParam('[1,"-l",null]')).toEqual(['-l']);
  });
});

describe('terminal settings contract', () => {
  const sections = (schemaJson as { sections: { fields: { key: string }[] }[] }).sections;
  const keys = new Set(sections.flatMap((section) => section.fields.map((field) => field.key)));

  test('profile keys have schema fields and are theme-managed', () => {
    for (const key of [
      'terminal.profiles',
      'terminal.defaultProfile',
      'terminal.shellIntegration',
      'terminal.tabTitle',
      'terminal.commandBlocks',
      'terminal.commandHistory',
    ] as const) {
      expect(keys.has(key)).toBe(true);
      expect(THEME_MANAGED_KEYS).toContain(key);
      expect(WORKSPACE_SETTING_KEYS).toContain(key);
    }
  });
});
