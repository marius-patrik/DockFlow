import { describe, expect, test } from 'bun:test';
import {
  buildTerminalEnv,
  expandWindowsEnvRefs,
  mergeWindowsRegistryPath,
  parseRegQueryPath,
} from '@dockflow/server/terminal-env';

const WINDOWS_SOURCE = {
  // Windows keeps the casing variables were set with.
  Path: 'C:\\Windows\\system32;C:\\Users\\patrik\\.bun\\bin',
  PATHEXT: '.COM;.EXE;.BAT;.CMD',
  SystemRoot: 'C:\\Windows',
  windir: 'C:\\Windows',
  ComSpec: 'C:\\Windows\\system32\\cmd.exe',
  USERPROFILE: 'C:\\Users\\patrik',
  APPDATA: 'C:\\Users\\patrik\\AppData\\Roaming',
  LOCALAPPDATA: 'C:\\Users\\patrik\\AppData\\Local',
  'ProgramFiles(x86)': 'C:\\Program Files (x86)',
  TEMP: 'C:\\Users\\patrik\\AppData\\Local\\Temp',
  TMP: 'C:\\Users\\patrik\\AppData\\Local\\Temp',
  USERNAME: 'patrik',
  PSModulePath: 'C:\\Users\\patrik\\Documents\\WindowsPowerShell\\Modules',
  HOME: 'C:\\Users\\patrik',
  BETTER_AUTH_SECRET: 'secret',
  DATABASE_URL: 'postgres://secret',
  OPENAI_API_KEY: 'secret',
};

describe('buildTerminalEnv', () => {
  test('Windows variables pass so installed apps resolve and run', () => {
    const env = buildTerminalEnv(WINDOWS_SOURCE, 'win32');
    // PATHEXT is the load-bearing one: without it PowerShell cannot
    // match .exe/.cmd/.bat and every installed app is "not found"
    // even with a complete PATH (desktop evidence 2026-12-31).
    expect(env.PATHEXT).toBe('.COM;.EXE;.BAT;.CMD');
    expect(env.PATH).toBe(WINDOWS_SOURCE.Path);
    expect(env.SystemRoot).toBe('C:\\Windows');
    expect(env.windir).toBe('C:\\Windows');
    expect(env.ComSpec).toContain('cmd.exe');
    expect(env.USERPROFILE).toBe('C:\\Users\\patrik');
    expect(env.APPDATA).toContain('Roaming');
    expect(env.LOCALAPPDATA).toContain('Local');
    expect(env['ProgramFiles(x86)']).toBe('C:\\Program Files (x86)');
    expect(env.TEMP).toContain('Temp');
    expect(env.PSModulePath).toContain('Modules');
    expect(env.TERM).toBe('xterm-256color');
  });

  test('server secrets never pass on any platform', () => {
    for (const platform of ['win32', 'linux', 'darwin']) {
      const env = buildTerminalEnv(WINDOWS_SOURCE, platform);
      expect(env.BETTER_AUTH_SECRET).toBeUndefined();
      expect(env.DATABASE_URL).toBeUndefined();
      expect(env.OPENAI_API_KEY).toBeUndefined();
    }
  });

  test('source lookup is case-insensitive (Path, windir, ComSpec)', () => {
    const env = buildTerminalEnv({ path: '/usr/bin', home: '/home/test' }, 'linux');
    expect(env.PATH).toBe('/usr/bin');
    expect(env.HOME).toBe('/home/test');
  });

  test('POSIX locale and XDG prefixes still pass', () => {
    const env = buildTerminalEnv(
      { PATH: '/usr/bin', LC_ALL: 'en_US.UTF-8', XDG_CONFIG_HOME: '/home/test/.config' },
      'linux',
    );
    expect(env.LC_ALL).toBe('en_US.UTF-8');
    expect(env.XDG_CONFIG_HOME).toBe('/home/test/.config');
  });
});

describe('Windows registry PATH refresh', () => {
  test('parses reg.exe query output (REG_EXPAND_SZ and REG_SZ)', () => {
    expect(
      parseRegQueryPath(
        '\r\nHKEY_CURRENT_USER\\Environment\r\n    Path    REG_EXPAND_SZ    %USERPROFILE%\\.bun\\bin;C:\\Tools\r\n',
      ),
    ).toBe('%USERPROFILE%\\.bun\\bin;C:\\Tools');
    expect(parseRegQueryPath('    Path    REG_SZ    C:\\Tools\n')).toBe('C:\\Tools');
    expect(
      parseRegQueryPath('ERROR: The system was unable to find the specified registry key.'),
    ).toBeUndefined();
  });

  test('expands %VAR% refs case-insensitively, leaves unknown refs', () => {
    expect(expandWindowsEnvRefs('%userprofile%\\bin;%MISSING%\\bin', WINDOWS_SOURCE)).toBe(
      'C:\\Users\\patrik\\bin;%MISSING%\\bin',
    );
  });

  test('merges Machine then User, dedupes case-insensitively', () => {
    expect(
      mergeWindowsRegistryPath(
        'C:\\Windows\\system32;C:\\Program Files\\Git\\cmd;',
        '%USERPROFILE%\\.bun\\bin;c:\\windows\\system32\\;C:\\Users\\patrik\\.bun\\bin',
        WINDOWS_SOURCE,
      ),
    ).toBe('C:\\Windows\\system32;C:\\Program Files\\Git\\cmd;C:\\Users\\patrik\\.bun\\bin');
    expect(mergeWindowsRegistryPath(undefined, undefined, WINDOWS_SOURCE)).toBeUndefined();
    expect(mergeWindowsRegistryPath('', ';', WINDOWS_SOURCE)).toBeUndefined();
  });
});
