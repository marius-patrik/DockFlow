/**
 * Remote debugging (VS Code parity §12, PLAN 48): the attach-target
 * and path-mapping engine behind remote debugging — resolving an
 * `attach` configuration's address/port, validating its
 * `pathMappings` (plus the `localRoot`/`remoteRoot` shorthand), and
 * translating source paths between the remote machine and the local
 * workspace in both directions. Pure, shared client/server; opening
 * the socket and speaking to the adapter remain.
 *
 * Fail-closed with named issues: an attach config with no usable
 * port, a malformed address, a relative or unresolved (`${...}`)
 * mapping root, or two mappings that would translate the same root
 * to different places yields no config at all, never a half-resolved
 * one. A source path under no mapping is reported unmapped, never
 * guessed — opening the wrong local file for a remote stack frame is
 * worse than opening none. Attaching beyond loopback is a named
 * warning, not a refusal: inspector protocols are unauthenticated,
 * so the caller must surface that the endpoint is exposed.
 */

export interface RemotePathMapping {
  /** Root of the sources on this machine, e.g. `/home/me/app` or `C:\\app`. */
  localRoot: string;
  /** The same tree on the debuggee's machine, e.g. `/srv/app`. */
  remoteRoot: string;
}

export interface RemoteAttachConfig {
  /** Host the debuggee listens on; `localhost` when unspecified. */
  address: string;
  port: number;
  pathMappings: RemotePathMapping[];
  /** Re-attach automatically when the debuggee restarts. */
  restart: boolean;
  /** Attach timeout in milliseconds, when configured. */
  timeoutMs?: number | undefined;
  /** Whether the adapter should resolve source maps, when configured. */
  sourceMaps?: boolean | undefined;
}

export interface RemoteDebugIssue {
  code:
    | 'not-an-object'
    | 'missing-port'
    | 'invalid-port'
    | 'invalid-address'
    | 'non-loopback-address'
    | 'invalid-path-mapping'
    | 'relative-root'
    | 'unresolved-variable'
    | 'ambiguous-mapping'
    | 'duplicate-mapping'
    | 'invalid-timeout'
    | 'invalid-option';
  severity: 'error' | 'warning';
  message: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const str = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;

/**
 * A lexically normalised absolute path: its root prefix (`/`, `C:/`,
 * `//server/share/`), the segments below it, and whether comparison
 * is case-insensitive (Windows drive and UNC paths).
 */
interface ParsedPath {
  prefix: string;
  segments: string[];
  windows: boolean;
}

function parseAbsolutePath(raw: string): ParsedPath | null {
  const slashed = raw.replace(/\\/g, '/');
  let prefix: string;
  let rest: string;
  let windows = false;
  const drive = /^([a-zA-Z]):(\/.*)?$/.exec(slashed);
  if (drive?.[1]) {
    windows = true;
    prefix = `${drive[1].toUpperCase()}:/`;
    rest = drive[2] ?? '/';
  } else if (slashed.startsWith('//')) {
    windows = true;
    const parts = slashed.slice(2).split('/').filter(Boolean);
    if (parts.length < 2) return null;
    prefix = `//${parts[0]}/${parts[1]}/`;
    rest = `/${parts.slice(2).join('/')}`;
  } else if (slashed.startsWith('/')) {
    prefix = '/';
    rest = slashed;
  } else {
    return null;
  }
  const segments: string[] = [];
  for (const segment of rest.split('/')) {
    if (segment === '' || segment === '.') continue;
    if (segment === '..') {
      // Never climb above the root prefix.
      segments.pop();
      continue;
    }
    segments.push(segment);
  }
  return { prefix, segments, windows };
}

/** Render a parsed path; Windows targets get backslash separators. */
function renderPath(path: ParsedPath): string {
  const joined = path.prefix + path.segments.join('/');
  return path.windows ? joined.replace(/\//g, '\\') : joined;
}

/** Normalise an absolute path lexically; null when it is not absolute. */
export function normalizeDebugPath(raw: string): string | null {
  const parsed = parseAbsolutePath(raw.trim());
  return parsed === null ? null : renderPath(parsed);
}

function comparisonKey(path: ParsedPath): string {
  const joined = path.prefix + path.segments.join('/');
  return path.windows ? joined.toLowerCase() : joined;
}

/** Whether an address names this machine (`localhost`, `127/8`, `::1`). */
export function isLoopbackAddress(address: string): boolean {
  const host = address
    .trim()
    .replace(/^\[(.*)\]$/, '$1')
    .toLowerCase();
  if (host === 'localhost' || host === '::1') return true;
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  return ipv4 !== null && Number(ipv4[1]) === 127;
}

/** `host:port` for display/dialling, bracketing IPv6 literals. */
export function remoteEndpoint(config: Pick<RemoteAttachConfig, 'address' | 'port'>): string {
  const host = config.address.replace(/^\[(.*)\]$/, '$1');
  return host.includes(':') ? `[${host}]:${config.port}` : `${host}:${config.port}`;
}

function readMapping(
  localRaw: unknown,
  remoteRaw: unknown,
  issues: RemoteDebugIssue[],
): RemotePathMapping | null {
  const localRoot = str(localRaw);
  const remoteRoot = str(remoteRaw);
  if (!localRoot || !remoteRoot) {
    issues.push({
      code: 'invalid-path-mapping',
      severity: 'error',
      message: 'path mapping needs both localRoot and remoteRoot',
    });
    return null;
  }
  for (const root of [localRoot, remoteRoot]) {
    if (root.includes('${')) {
      issues.push({
        code: 'unresolved-variable',
        severity: 'error',
        message: `path mapping root is not resolved: ${root}`,
      });
      return null;
    }
    if (parseAbsolutePath(root) === null) {
      issues.push({
        code: 'relative-root',
        severity: 'error',
        message: `path mapping root must be absolute: ${root}`,
      });
      return null;
    }
  }
  return {
    localRoot: normalizeDebugPath(localRoot) ?? localRoot,
    remoteRoot: normalizeDebugPath(remoteRoot) ?? remoteRoot,
  };
}

function readAddress(raw: Record<string, unknown>, issues: RemoteDebugIssue[]): string {
  const addressRaw = raw.address ?? raw.host;
  const address = str(addressRaw) ?? 'localhost';
  if (
    addressRaw !== undefined &&
    (!str(addressRaw) || /[\s/]/.test(address) || address.includes('://'))
  ) {
    issues.push({
      code: 'invalid-address',
      severity: 'error',
      message: `attach address is not a host name or IP literal: ${String(addressRaw)}`,
    });
  } else if (!isLoopbackAddress(address)) {
    issues.push({
      code: 'non-loopback-address',
      severity: 'warning',
      message: `attaching to ${address}: inspector protocols are unauthenticated, keep the port off untrusted networks`,
    });
  }
  return address;
}

function readPort(raw: Record<string, unknown>, issues: RemoteDebugIssue[]): number {
  if (raw.port === undefined) {
    issues.push({ code: 'missing-port', severity: 'error', message: 'remote attach needs a port' });
    return 0;
  }
  if (
    typeof raw.port !== 'number' ||
    !Number.isInteger(raw.port) ||
    raw.port < 1 ||
    raw.port > 65535
  ) {
    issues.push({
      code: 'invalid-port',
      severity: 'error',
      message: `attach port must be an integer in 1..65535: ${String(raw.port)}`,
    });
    return 0;
  }
  return raw.port;
}

function readMappings(
  raw: Record<string, unknown>,
  issues: RemoteDebugIssue[],
): RemotePathMapping[] {
  const mappings: RemotePathMapping[] = [];
  if (raw.localRoot !== undefined || raw.remoteRoot !== undefined) {
    const shorthand = readMapping(raw.localRoot, raw.remoteRoot, issues);
    if (shorthand) mappings.push(shorthand);
  }
  if (raw.pathMappings === undefined) return mappings;
  if (!Array.isArray(raw.pathMappings)) {
    issues.push({
      code: 'invalid-path-mapping',
      severity: 'error',
      message: 'pathMappings must be an array of {localRoot, remoteRoot}',
    });
    return mappings;
  }
  for (const entry of raw.pathMappings) {
    if (!isRecord(entry)) {
      issues.push({
        code: 'invalid-path-mapping',
        severity: 'error',
        message: 'pathMappings entry is not an object',
      });
      continue;
    }
    const mapping = readMapping(entry.localRoot, entry.remoteRoot, issues);
    if (mapping) mappings.push(mapping);
  }
  return mappings;
}

/** Drop exact duplicates (warning); same root to two places is an error. */
function dedupeMappings(
  mappings: RemotePathMapping[],
  issues: RemoteDebugIssue[],
): RemotePathMapping[] {
  const deduped: RemotePathMapping[] = [];
  const byLocal = new Map<string, string>();
  const byRemote = new Map<string, string>();
  for (const mapping of mappings) {
    const local = parseAbsolutePath(mapping.localRoot);
    const remote = parseAbsolutePath(mapping.remoteRoot);
    if (!local || !remote) continue;
    const localKey = comparisonKey(local);
    const remoteKey = comparisonKey(remote);
    if (byLocal.get(localKey) === remoteKey && byRemote.get(remoteKey) === localKey) {
      issues.push({
        code: 'duplicate-mapping',
        severity: 'warning',
        message: `duplicate path mapping ${mapping.localRoot} <-> ${mapping.remoteRoot} dropped`,
      });
      continue;
    }
    if (
      (byLocal.has(localKey) && byLocal.get(localKey) !== remoteKey) ||
      (byRemote.has(remoteKey) && byRemote.get(remoteKey) !== localKey)
    ) {
      issues.push({
        code: 'ambiguous-mapping',
        severity: 'error',
        message: `path mapping ${mapping.localRoot} <-> ${mapping.remoteRoot} conflicts with an earlier mapping for the same root`,
      });
      continue;
    }
    byLocal.set(localKey, remoteKey);
    byRemote.set(remoteKey, localKey);
    deduped.push(mapping);
  }
  return deduped;
}

function readBooleanOption(
  raw: Record<string, unknown>,
  key: 'restart' | 'sourceMaps',
  issues: RemoteDebugIssue[],
): boolean | undefined {
  if (raw[key] === undefined) return undefined;
  if (typeof raw[key] !== 'boolean') {
    issues.push({ code: 'invalid-option', severity: 'error', message: `${key} must be a boolean` });
    return undefined;
  }
  return raw[key];
}

function readTimeout(raw: Record<string, unknown>, issues: RemoteDebugIssue[]): number | undefined {
  if (raw.timeout === undefined) return undefined;
  if (
    typeof raw.timeout !== 'number' ||
    !Number.isFinite(raw.timeout) ||
    raw.timeout <= 0 ||
    raw.timeout > 600_000
  ) {
    issues.push({
      code: 'invalid-timeout',
      severity: 'error',
      message: `attach timeout must be milliseconds in 1..600000: ${String(raw.timeout)}`,
    });
    return undefined;
  }
  return raw.timeout;
}

/**
 * Parse the remote-attach part of a launch configuration. Any
 * error-severity issue means no config; warnings (duplicate mapping,
 * non-loopback address) still yield one.
 */
export function parseRemoteAttach(raw: unknown): {
  config: RemoteAttachConfig | null;
  issues: RemoteDebugIssue[];
} {
  if (!isRecord(raw)) {
    return {
      config: null,
      issues: [
        {
          code: 'not-an-object',
          severity: 'error',
          message: 'attach configuration is not an object',
        },
      ],
    };
  }
  const issues: RemoteDebugIssue[] = [];
  const address = readAddress(raw, issues);
  const port = readPort(raw, issues);
  const pathMappings = dedupeMappings(readMappings(raw, issues), issues);
  const timeoutMs = readTimeout(raw, issues);
  const restart = readBooleanOption(raw, 'restart', issues) ?? false;
  const sourceMaps = readBooleanOption(raw, 'sourceMaps', issues);
  if (issues.some((issue) => issue.severity === 'error')) return { config: null, issues };
  return { config: { address, port, pathMappings, restart, timeoutMs, sourceMaps }, issues };
}

export type RemotePathResult =
  | { mapped: string; mapping: RemotePathMapping }
  | { mapped: null; reason: 'unmapped' | 'relative-path' };

function mapPath(
  rawPath: string,
  mappings: RemotePathMapping[],
  direction: 'remote-to-local' | 'local-to-remote',
): RemotePathResult {
  const path = parseAbsolutePath(rawPath.trim());
  if (path === null) return { mapped: null, reason: 'relative-path' };
  let best: {
    mapping: RemotePathMapping;
    target: ParsedPath;
    remainder: string[];
    mappingDepth: number;
  } | null = null;
  for (const mapping of mappings) {
    const from = parseAbsolutePath(
      direction === 'remote-to-local' ? mapping.remoteRoot : mapping.localRoot,
    );
    const to = parseAbsolutePath(
      direction === 'remote-to-local' ? mapping.localRoot : mapping.remoteRoot,
    );
    if (!from || !to) continue;
    if (comparisonKey({ ...from, segments: [] }) !== comparisonKey({ ...path, segments: [] })) {
      continue;
    }
    if (from.segments.length > path.segments.length) continue;
    const head = path.segments.slice(0, from.segments.length);
    const matches = from.windows
      ? head.join('/').toLowerCase() === from.segments.join('/').toLowerCase()
      : head.join('/') === from.segments.join('/');
    if (!matches) continue;
    // Longest matching root wins, so nested mappings refine parents.
    if (best === null || from.segments.length > best.mappingDepth) {
      best = {
        mapping,
        target: to,
        remainder: path.segments.slice(from.segments.length),
        mappingDepth: from.segments.length,
      };
    }
  }
  if (best === null) return { mapped: null, reason: 'unmapped' };
  return {
    mapped: renderPath({ ...best.target, segments: [...best.target.segments, ...best.remainder] }),
    mapping: best.mapping,
  };
}

/** Translate a debuggee-side source path to the local workspace. */
export function mapRemotePathToLocal(
  remotePath: string,
  mappings: RemotePathMapping[],
): RemotePathResult {
  return mapPath(remotePath, mappings, 'remote-to-local');
}

/** Translate a local source path (e.g. a breakpoint) to the debuggee. */
export function mapLocalPathToRemote(
  localPath: string,
  mappings: RemotePathMapping[],
): RemotePathResult {
  return mapPath(localPath, mappings, 'local-to-remote');
}

/**
 * Translate a batch of source paths, partitioning the ones no mapping
 * covers so the caller can name them instead of dropping them.
 */
export function translateDebugSources(
  paths: string[],
  mappings: RemotePathMapping[],
  direction: 'remote-to-local' | 'local-to-remote',
): { translated: Array<{ from: string; to: string }>; unmapped: string[] } {
  const translated: Array<{ from: string; to: string }> = [];
  const unmapped: string[] = [];
  for (const path of paths) {
    const result = mapPath(path, mappings, direction);
    if (result.mapped === null) unmapped.push(path);
    else translated.push({ from: path, to: result.mapped });
  }
  return { translated, unmapped };
}

/**
 * Deterministic capped exponential backoff for `restart: true`
 * re-attach: attempt 1 waits `baseMs`, doubling to `maxMs`. Null for
 * a nonsensical attempt or window, never a silent zero-spin retry.
 */
export function reconnectDelayMs(
  attempt: number,
  options: { baseMs?: number; maxMs?: number } = {},
): number | null {
  const baseMs = options.baseMs ?? 250;
  const maxMs = options.maxMs ?? 5000;
  if (!Number.isInteger(attempt) || attempt < 1) return null;
  if (!(baseMs > 0) || !(maxMs >= baseMs)) return null;
  return Math.min(maxMs, baseMs * 2 ** (attempt - 1));
}
