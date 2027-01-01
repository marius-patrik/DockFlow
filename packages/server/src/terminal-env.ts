/**
 * Environment for subprocesses that run as the host user (terminal PTY,
 * LSP servers, ACP agent terminals): an allowlist, never the server's
 * full process.env — Dockflow secrets (auth secret, provider keys, DB
 * URL) must not be readable from a signed-in terminal
 * (audit 2026-12-27, security #3).
 *
 * The allowlist is platform-complete: a POSIX-only list silently broke
 * every installed app in the Windows terminal (2026-12-31). PATH was
 * passed in full, but PATHEXT was stripped, so PowerShell command
 * resolution could not match .exe/.cmd/.bat and gh/bun/git/python were
 * all "not found"; APPDATA/USERPROFILE/SystemRoot/PSModulePath and
 * friends were gone too, breaking profile, module and app-config
 * resolution. This file is the one canonical definition; consumers
 * derive from it instead of hand-maintaining parallel lists.
 */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

const TERMINAL_ENV_ALLOWLIST = [
  'PATH',
  'HOME',
  'USER',
  'LOGNAME',
  'SHELL',
  'LANG',
  'TZ',
  'HOSTNAME',
  'TMPDIR',
  'EDITOR',
  'VISUAL',
  'COLORTERM',
  // Egress proxy: VM outbound TLS only works through it; the systemd
  // unit value is the unauthenticated endpoint.
  'HTTP_PROXY',
  'HTTPS_PROXY',
  'NO_PROXY',
  'http_proxy',
  'https_proxy',
  'no_proxy',
  // Windows: command resolution (PATHEXT), shell/profile/module
  // resolution, per-user app data, system directories and temp.
  // Without these a Windows shell cannot find or run installed apps.
  'PATHEXT',
  'SystemRoot',
  'windir',
  'SystemDrive',
  'ComSpec',
  'USERPROFILE',
  'HOMEDRIVE',
  'HOMEPATH',
  'APPDATA',
  'LOCALAPPDATA',
  'ALLUSERSPROFILE',
  'ProgramData',
  'ProgramFiles',
  'ProgramFiles(x86)',
  'ProgramW6432',
  'CommonProgramFiles',
  'CommonProgramFiles(x86)',
  'CommonProgramW6432',
  'TEMP',
  'TMP',
  'USERNAME',
  'USERDOMAIN',
  'COMPUTERNAME',
  'NUMBER_OF_PROCESSORS',
  'PROCESSOR_ARCHITECTURE',
  'OS',
  'PSModulePath',
] as const;

const TERMINAL_ENV_PREFIXES = ['LC_', 'XDG_'] as const;

/**
 * Case-insensitive source lookup. Windows environment keys keep the
 * casing they were set with (`Path`, `windir`, `ComSpec`), and a plain
 * source object (tests, non-Bun runtimes) does not fold case the way
 * the OS does, so an exact-key read can miss a present variable.
 */
function lookupEnv(source: Record<string, string | undefined>, key: string): string | undefined {
  if (source[key]) return source[key];
  const lower = key.toLowerCase();
  for (const [candidate, value] of Object.entries(source)) {
    if (value && candidate.toLowerCase() === lower) return value;
  }
  return undefined;
}

/** Expand `%VAR%` references (registry REG_EXPAND_SZ values) from source. */
export function expandWindowsEnvRefs(
  value: string,
  source: Record<string, string | undefined>,
): string {
  return value.replace(/%([^%]+)%/g, (match, name: string) => lookupEnv(source, name) ?? match);
}

/**
 * Merge registry Machine + User PATH values the way a fresh Windows
 * logon/session does (Machine first, then User), expanding %VAR% refs
 * and dropping empty/duplicate entries (case-insensitive, trailing
 * separator ignored for comparison only).
 */
export function mergeWindowsRegistryPath(
  machinePath: string | undefined,
  userPath: string | undefined,
  source: Record<string, string | undefined>,
): string | undefined {
  const seen = new Set<string>();
  const entries: string[] = [];
  for (const part of [machinePath, userPath]) {
    if (!part) continue;
    for (const raw of expandWindowsEnvRefs(part, source).split(';')) {
      const entry = raw.trim();
      if (!entry) continue;
      const dedupeKey = entry.replace(/[\\/]+$/, '').toLowerCase();
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      entries.push(entry);
    }
  }
  return entries.length > 0 ? entries.join(';') : undefined;
}

/** Parse one `reg.exe query <key> /v Path` output block. */
export function parseRegQueryPath(output: string): string | undefined {
  for (const line of output.split(/\r?\n/)) {
    const match = line.match(/^\s+Path\s+REG(?:_EXPAND)?_SZ\s+(.+?)\s*$/i);
    if (match?.[1]) return match[1];
  }
  return undefined;
}

const WINDOWS_PATH_REGISTRY_KEYS = [
  'HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment',
  'HKCU\\Environment',
] as const;

/**
 * Fresh Windows PATH from the registry. The server process PATH is a
 * snapshot from when the supervisor started it, so an app installed
 * afterwards (installer updates the registry PATH) never appears in
 * the terminal until a server restart — unlike a new system terminal,
 * which reads the registry. Any failure falls back to undefined and
 * the caller keeps the process PATH.
 */
function readWindowsRegistryPath(source: Record<string, string | undefined>): string | undefined {
  try {
    const values = WINDOWS_PATH_REGISTRY_KEYS.map((key) => {
      const result = Bun.spawnSync(['reg.exe', 'query', key, '/v', 'Path'], {
        stdout: 'pipe',
        stderr: 'ignore',
      });
      if (result.exitCode !== 0) return undefined;
      return parseRegQueryPath(new TextDecoder().decode(result.stdout));
    });
    return mergeWindowsRegistryPath(values[0], values[1], source);
  } catch (error) {
    ignoreCaughtError(
      'read Windows registry PATH for terminal env',
      error,
      'reg.exe unavailable or failing keeps the process PATH, as documented above',
    );
    return undefined;
  }
}

export function buildTerminalEnv(
  source: Record<string, string | undefined> = process.env,
  platform: string = process.platform,
): Record<string, string> {
  const env: Record<string, string> = {};
  for (const key of TERMINAL_ENV_ALLOWLIST) {
    const value = lookupEnv(source, key);
    if (value) env[key] = value;
  }
  for (const [key, value] of Object.entries(source)) {
    if (value && TERMINAL_ENV_PREFIXES.some((prefix) => key.startsWith(prefix))) {
      env[key] = value;
    }
  }
  if (platform === 'win32' && source === process.env) {
    const registryPath = readWindowsRegistryPath(source);
    if (registryPath) env.PATH = registryPath;
  }
  env.TERM = 'xterm-256color';
  return env;
}
