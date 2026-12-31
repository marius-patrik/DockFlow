import { lstatSync, readlinkSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { SSH_CONFIG_MAX_BYTES, userSshDir } from './user-ssh-dir';

/**
 * Validate an account-supplied ssh config before it is stored and
 * again at spawn. The config runs on the server, so directives that
 * execute on the server, bind server ports, offer server credentials
 * or display, send server environment to the remote, or read/write
 * paths outside the account tree are refused by name and line.
 * SSH hops and remote-side choices (ProxyJump, ForwardAgent, auth
 * preferences, identity/agent/known-hosts paths inside the account
 * home) stay available.
 */

/** Directives refused whatever their value (canonical casing). */
const REFUSED: Record<string, string> = {
  include: 'Include',
  localcommand: 'LocalCommand',
  knownhostscommand: 'KnownHostsCommand',
  pkcs11provider: 'PKCS11Provider',
  securitykeyprovider: 'SecurityKeyProvider',
  sendenv: 'SendEnv',
  localforward: 'LocalForward',
  dynamicforward: 'DynamicForward',
  remoteforward: 'RemoteForward',
  tunnel: 'Tunnel',
  xauthlocation: 'XAuthLocation',
};

/** Directives allowed only switched off. */
const OFF_ONLY: Record<string, string> = {
  forwardx11: 'ForwardX11',
  forwardx11trusted: 'ForwardX11Trusted',
  permitlocalcommand: 'PermitLocalCommand',
  gssapiauthentication: 'GSSAPIAuthentication',
  gssapidelegatecredentials: 'GSSAPIDelegateCredentials',
  hostbasedauthentication: 'HostbasedAuthentication',
};

/** Path directives clamped inside the account tree. */
const PATH_DIRECTIVES: Record<string, { name: string; allowNone: boolean }> = {
  identityfile: { name: 'IdentityFile', allowNone: false },
  certificatefile: { name: 'CertificateFile', allowNone: false },
  identityagent: { name: 'IdentityAgent', allowNone: true },
  userknownhostsfile: { name: 'UserKnownHostsFile', allowNone: true },
  globalknownhostsfile: { name: 'GlobalKnownHostsFile', allowNone: true },
  revokedhostkeys: { name: 'RevokedHostKeys', allowNone: true },
  controlpath: { name: 'ControlPath', allowNone: true },
};

function refuse(line: number, name: string, why: string): Error {
  return new Error(`ssh config line ${line}: ${name} is not allowed in an account config; ${why}`);
}

/** Split a directive value on unquoted whitespace, stripping quotes. */
function tokens(value: string): string[] {
  const result: string[] = [];
  let current = '';
  let quoted = false;
  for (const char of value) {
    if (char === '"') {
      quoted = !quoted;
    } else if (!quoted && /\s/.test(char)) {
      if (current) result.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  if (current) result.push(current);
  return result;
}

/** A planted symlink inside the tree must not redirect the path out. */
function checkSymlinkEscape(
  line: number,
  name: string,
  resolved: string,
  home: string,
  why: string,
): void {
  try {
    if (lstatSync(resolved).isSymbolicLink()) {
      const target = path.resolve(path.dirname(resolved), readlinkSync(resolved));
      let real = target;
      let realHome = home;
      try {
        real = realpathSync(resolved);
        realHome = realpathSync(home);
      } catch (error) {
        ignoreCaughtError(
          'realpath ssh config path',
          error,
          'dangling symlink target is judged by its lexical path',
        );
      }
      const inside = (candidate: string, root: string) =>
        candidate === root || candidate.startsWith(root + path.sep);
      if (!inside(target, home) && !inside(real, realHome)) throw refuse(line, name, why);
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('is not allowed')) throw error;
    ignoreCaughtError(
      'stat ssh config path',
      error,
      'absent path is reported by ssh at connect time',
    );
  }
}

/**
 * One config path must resolve inside the account home. `~/…` and
 * `%d/…` expand to the account home (HOME is set at spawn); other
 * `%` tokens expand to a single path segment. Relative paths are
 * cwd-relative on the server, `~user` and `$VAR` reach outside the
 * account tree, so all three are refused.
 */
function checkPath(line: number, name: string, value: string, home: string | null): void {
  const why = 'paths must stay inside the account SSH home (use ~/.ssh/…)';
  if (value.includes('$')) throw refuse(line, name, why);
  let expanded = value
    .replace(/%d(?=\/|$)/g, '~')
    .replace(/%%/g, '%')
    .replace(/%[A-Za-z]/g, 'x');
  if (expanded === '~') expanded = '~/';
  let resolved: string | null = null;
  if (expanded.startsWith('~/')) {
    const rest = path.posix.normalize(expanded.slice(2));
    if (rest === '..' || rest.startsWith('../')) throw refuse(line, name, why);
    if (home !== null) resolved = path.join(home, rest);
  } else if (path.isAbsolute(expanded) && home !== null) {
    resolved = path.normalize(expanded);
    if (resolved !== home && !resolved.startsWith(home + path.sep)) {
      throw refuse(line, name, why);
    }
  } else {
    throw refuse(line, name, why);
  }
  if (resolved !== null && home !== null) checkSymlinkEscape(line, name, resolved, home, why);
}

function checkDirective(line: number, keyword: string, value: string, home: string | null): void {
  const first = (tokens(value)[0] ?? '').toLowerCase();

  if (keyword === 'include') {
    throw refuse(line, 'Include', 'paste the included hosts directly');
  }
  if (keyword === 'proxycommand' && first !== 'none') {
    throw refuse(line, 'ProxyCommand', 'it would execute on the server; use ProxyJump');
  }
  const refused = REFUSED[keyword];
  if (refused) {
    throw refuse(line, refused, 'it would act on the server, not the remote host');
  }
  const offOnly = OFF_ONLY[keyword];
  if (offOnly && !['no', 'false', '0'].includes(first)) {
    throw refuse(line, offOnly, 'only "no" is allowed');
  }
  if (keyword === 'match' && tokens(value).some((t) => t.toLowerCase() === 'exec')) {
    throw refuse(line, 'Match exec', 'it would execute on the server');
  }
  if (keyword === 'proxyjump' && first !== 'none') {
    for (const jump of value.split(',')) {
      const spec = jump.trim();
      if (!spec || spec.startsWith('-') || /\s/.test(spec)) {
        throw refuse(line, 'ProxyJump', 'jump values must not parse as ssh options');
      }
    }
  }
  // Host/User feed %h/%r path tokens; a slash in either could
  // smuggle a path segment into a clamped directive.
  if ((keyword === 'hostname' || keyword === 'user') && /[\s/]/.test(value)) {
    throw refuse(line, keyword === 'user' ? 'User' : 'HostName', 'value must be a single token');
  }
  const pathDirective = PATH_DIRECTIVES[keyword];
  if (pathDirective) checkPathDirective(line, pathDirective, value, home);
}

function checkPathDirective(
  line: number,
  directive: { name: string; allowNone: boolean },
  value: string,
  home: string | null,
): void {
  const values = tokens(value);
  if (values.length === 0) throw refuse(line, directive.name, 'a path is required');
  for (const entry of values) {
    if (directive.allowNone && entry.toLowerCase() === 'none') continue;
    checkPath(line, directive.name, entry, home);
  }
}

export function validateSshConfigText(text: string, userId?: string): string {
  if (Buffer.byteLength(text, 'utf8') > SSH_CONFIG_MAX_BYTES) {
    throw new Error(`ssh config exceeds ${SSH_CONFIG_MAX_BYTES} bytes`);
  }
  const home = userId ? userSshDir(userId).home : null;
  const lines = text.split('\n');
  for (const [index, raw] of lines.entries()) {
    const line = index + 1;
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const match = /^([A-Za-z][A-Za-z0-9]*)\s*(?:=\s*|\s+)?(.*)$/.exec(trimmed);
    if (!match) continue;
    const keyword = (match[1] ?? '').toLowerCase();
    const value = (match[2] ?? '').trim();
    checkDirective(line, keyword, value, home);
  }
  return text.endsWith('\n') || text === '' ? text : `${text}\n`;
}
