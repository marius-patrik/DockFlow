import { describe, expect, test } from 'bun:test';
import { resolveTerminalShell } from '@dockflow/server/resolve-terminal-shell';

describe('resolveTerminalShell', () => {
  test('Windows defaults to PowerShell with no interactive flag', () => {
    expect(
      resolveTerminalShell({ requested: undefined, platform: 'win32', envShell: undefined }),
    ).toEqual({ shell: 'powershell.exe', interactiveArgs: [] });
  });

  test('POSIX defaults to the env shell with -i', () => {
    expect(
      resolveTerminalShell({ requested: undefined, platform: 'linux', envShell: '/bin/zsh' }),
    ).toEqual({ shell: '/bin/zsh', interactiveArgs: ['-i'] });
    expect(
      resolveTerminalShell({ requested: undefined, platform: 'darwin', envShell: undefined }),
    ).toEqual({ shell: 'bash', interactiveArgs: ['-i'] });
  });

  test('allowlisted requested shells win on every platform', () => {
    expect(
      resolveTerminalShell({ requested: 'pwsh', platform: 'win32', envShell: undefined }),
    ).toEqual({ shell: 'pwsh', interactiveArgs: [] });
    expect(
      resolveTerminalShell({
        requested: '/usr/bin/fish',
        platform: 'linux',
        envShell: '/bin/bash',
      }),
    ).toEqual({ shell: '/usr/bin/fish', interactiveArgs: ['-i'] });
    expect(
      resolveTerminalShell({
        requested: 'C:\\Program Files\\PowerShell\\7\\pwsh.exe',
        platform: 'win32',
        envShell: undefined,
      }),
    ).toEqual({ shell: 'C:\\Program Files\\PowerShell\\7\\pwsh.exe', interactiveArgs: [] });
  });

  test('a non-shell executable falls back to the platform default', () => {
    expect(
      resolveTerminalShell({ requested: 'calc.exe', platform: 'win32', envShell: undefined }),
    ).toEqual({ shell: 'powershell.exe', interactiveArgs: [] });
    expect(
      resolveTerminalShell({ requested: '/tmp/evil', platform: 'linux', envShell: undefined }),
    ).toEqual({ shell: 'bash', interactiveArgs: ['-i'] });
  });
});
