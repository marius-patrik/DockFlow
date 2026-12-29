/**
 * Environment for the user terminal PTY: an allowlist, never the server's
 * full process.env — Dockflow secrets (auth secret, provider keys, DB
 * URL) must not be readable from a signed-in terminal
 * (audit 2026-12-27, security #3).
 */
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
] as const;

const TERMINAL_ENV_PREFIXES = ['LC_', 'XDG_'] as const;

export function buildTerminalEnv(
  source: Record<string, string | undefined> = process.env,
): Record<string, string> {
  const env: Record<string, string> = {};
  for (const key of TERMINAL_ENV_ALLOWLIST) {
    const value = source[key];
    if (value) env[key] = value;
  }
  for (const [key, value] of Object.entries(source)) {
    if (value && TERMINAL_ENV_PREFIXES.some((prefix) => key.startsWith(prefix))) {
      env[key] = value;
    }
  }
  env.TERM = 'xterm-256color';
  return env;
}
