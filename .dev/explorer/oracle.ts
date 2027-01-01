/**
 * Exhaustive-explorer oracle (issue #1735, unit 4/4): pure classification
 * of everything a runner can observe in one explored state, into findings
 * (defects) and explicitly suppressed observations. No I/O, no Playwright:
 * the runner slice (`runner.ts`) adapts page events into `OracleEvent`s and
 * this module judges them, so every oracle class is unit-testable with
 * planted errors and replayable during shrinking.
 *
 * Fail-closed rules:
 * - Console `error` AND `warning` are findings. A warning the app chose to
 *   emit is a defect until fixed or allowlisted with a justification.
 * - `pageerror`, `unhandledrejection`, tRPC error payloads and the a11y
 *   invariants can NEVER be allowlisted (see `validateAllowlist`): there is
 *   no benign version of an uncaught exception or an unnamed button.
 * - Suppression is never silent: every suppressed event is returned with
 *   the allowlist entry id and its justification.
 * - A tRPC response body is parsed at ANY status. `httpBatchLink` answers
 *   a batch with HTTP 200 (or 207) even when individual procedures failed,
 *   so status alone cannot judge `/api/trpc`; the payload can. An
 *   unparseable tRPC body is itself a finding (contract broken).
 */

export type OracleFindingClass =
  | 'console-error'
  | 'console-warning'
  | 'pageerror'
  | 'unhandledrejection'
  | 'network-status'
  | 'request-failed'
  | 'trpc-error'
  | 'a11y-accessible-name'
  | 'a11y-focus-lost';

/** Classes an allowlist entry may ever suppress. Everything else is a defect. */
export type AllowlistableClass =
  'console-error' | 'console-warning' | 'network-status' | 'request-failed';

export type OracleEvent =
  | { kind: 'console'; level: string; text: string; location?: string }
  | { kind: 'pageerror'; message: string; stack?: string }
  | { kind: 'unhandledrejection'; reason: string; stack?: string }
  | {
      kind: 'response';
      url: string;
      status: number;
      method?: string;
      /** Response body text; the runner must supply it for tRPC URLs. */
      bodyText?: string;
    }
  | { kind: 'requestfailed'; url: string; failureText: string; method?: string };

export interface OracleFinding {
  class: OracleFindingClass;
  /**
   * Stable identity of "the same bug" across replays: class + normalised
   * detail with volatile parts (ids, numbers, query strings, ports)
   * removed. Shrinking requires the fingerprint to survive, so a shrink
   * that trades one bug for another is rejected.
   */
  fingerprint: string;
  detail: string;
  /** How many raw events collapsed into this finding (dedupe by fingerprint). */
  occurrences: number;
}

export interface SuppressedObservation {
  /** Allowlist entry id, or 'duplicate-of-network' / 'duplicate-of-trpc'. */
  suppressedBy: string;
  justification: string;
  summary: string;
}

export interface OracleVerdict {
  findings: OracleFinding[];
  suppressed: SuppressedObservation[];
  /** Events below the oracle's threshold (console log/info/debug, 2xx/3xx). */
  ignored: number;
}

export interface AllowlistEntry {
  id: string;
  /** Finding classes this entry may suppress. */
  classes: AllowlistableClass[];
  /**
   * Why this observation is provably not a Dockflow defect. Required and
   * non-trivial: an entry without a justification is rejected, so the
   * allowlist can never become a silent mute list.
   */
  justification: string;
  /** Match against the event summary text (console text / failure text). */
  pattern?: RegExp;
  /** Match against the request URL pathname (network classes). */
  pathPattern?: RegExp;
  /** Only these HTTP statuses (network-status class). */
  statuses?: number[];
  /** Only these HTTP methods, upper-case (network classes). */
  methods?: string[];
  /**
   * Only in these run environments. Dev-server noise (HMR) must not be
   * suppressed in the built sandbox the explorer certifies.
   */
  environments?: OracleEnvironment[];
}

export type OracleEnvironment = 'sandbox' | 'dev';

export interface OracleOptions {
  /** Extra allowlist entries, validated fail-closed before use. */
  allowlist?: AllowlistEntry[];
  /** Default 'sandbox' (built client); 'dev' additionally allows HMR noise. */
  environment?: OracleEnvironment;
  /** Path prefix of the tRPC endpoint. Default '/api/trpc'. */
  trpcPathPrefix?: string;
}

/**
 * The default allowlist. Every entry is narrow (anchored pattern, exact
 * path/status/method where applicable) and justified; anything broader
 * belongs in a fix, not here.
 */
export const DEFAULT_ALLOWLIST: AllowlistEntry[] = [
  {
    id: 'resize-observer-loop',
    classes: ['console-error', 'console-warning'],
    pattern: /^ResizeObserver loop (limit exceeded|completed with undelivered notifications)\.?$/,
    justification:
      'Chromium fires this when a ResizeObserver callback resizes in the same frame; ' +
      'the spec delivers the remaining notifications next frame and no app state is ' +
      'lost. It is a browser scheduling notice, not an app error. Any other ' +
      'ResizeObserver message still fails.',
  },
  {
    id: 'dev-server-hmr',
    classes: ['console-error', 'console-warning'],
    pattern: /^\[(vite|HMR)\]|rsbuild.*\bhmr\b/i,
    environments: ['dev'],
    justification:
      'Hot-module-reload chatter exists only against the dev server. The explorer ' +
      'certifies the built client in the sandbox, where this entry is inactive, so ' +
      'the same text in a sandbox run is still a finding.',
  },
  {
    id: 'favicon-404',
    classes: ['network-status'],
    pathPattern: /^\/favicon\.ico$/,
    statuses: [404],
    methods: ['GET'],
    justification:
      'The browser auto-requests /favicon.ico; the app never issues this request. ' +
      'Whether Dockflow ships an icon is a registry/branding check, not a runtime ' +
      'error. Only 404 is suppressed: a 500 here would still fail.',
  },
  {
    id: 'auth-session-probe-401',
    classes: ['network-status'],
    pathPattern: /^\/api\/auth\/get-session$/,
    statuses: [401],
    methods: ['GET'],
    justification:
      'The signed-out session probe is expected to answer 401; signed-in state is ' +
      'judged by the runner itself. Only this exact probe is suppressed — any other ' +
      '/api/auth/* failure, or a 500 from the probe, is a finding.',
  },
  {
    id: 'request-aborted',
    classes: ['request-failed'],
    pattern: /^(net::)?(ERR_ABORTED|NS_BINDING_ABORTED)$/,
    justification:
      'A fetch aborted because its component unmounted or a newer action superseded ' +
      'it is normal React lifecycle, and the superseding state is explored on its ' +
      'own. ERR_BLOCKED_BY_CLIENT is deliberately NOT allowlisted: the sandbox ' +
      'profile has no extensions, so a blocked request there means CSP/mixed-content.',
  },
];

const NEVER_ALLOWLISTABLE: OracleFindingClass[] = [
  'pageerror',
  'unhandledrejection',
  'trpc-error',
  'a11y-accessible-name',
  'a11y-focus-lost',
];

/**
 * Fail-closed allowlist validation. Throws on the first invalid entry:
 * a malformed allowlist must stop the run, never silently widen or narrow
 * what counts as a defect.
 */
export function validateAllowlist(entries: AllowlistEntry[]): void {
  const seen = new Set<string>();
  for (const entry of entries) {
    if (!entry.id.trim()) throw new Error('oracle allowlist: entry with empty id');
    if (seen.has(entry.id)) throw new Error(`oracle allowlist: duplicate id "${entry.id}"`);
    seen.add(entry.id);
    if (entry.justification.trim().length < 40)
      throw new Error(
        `oracle allowlist "${entry.id}": justification missing or too short — ` +
          'state why this observation is provably not a defect',
      );
    if (entry.classes.length === 0)
      throw new Error(`oracle allowlist "${entry.id}": no classes declared`);
    for (const cls of entry.classes)
      if (NEVER_ALLOWLISTABLE.includes(cls))
        throw new Error(`oracle allowlist "${entry.id}": class "${cls}" can never be allowlisted`);
    if (!entry.pattern && !entry.pathPattern)
      throw new Error(
        `oracle allowlist "${entry.id}": needs a pattern or pathPattern — ` +
          'an entry that matches everything in its classes is a mute button',
      );
    // A pattern that matches the empty string / arbitrary text is a mute button.
    if (entry.pattern && (entry.pattern.test('') || entry.pattern.test('unrelated failure text')))
      throw new Error(`oracle allowlist "${entry.id}": pattern is too broad`);
    if (entry.pathPattern?.test('/api/trpc/some.procedure'))
      throw new Error(`oracle allowlist "${entry.id}": pathPattern matches tRPC procedures`);
  }
}

/** Strip volatile parts so the same bug fingerprints identically on replay. */
export function normaliseDetail(detail: string): string {
  return detail
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '<uuid>')
    .replace(/\b[0-9a-f]{16,}\b/gi, '<hex>')
    .replace(/https?:\/\/[^\s'")]+/g, (url) => {
      try {
        const parsed = new URL(url);
        return `${parsed.origin.replace(/:\d+$/, '')}${parsed.pathname}`;
      } catch {
        return '<url>';
      }
    })
    .replace(/\?[^\s'")]*/g, '')
    .replace(/:\d+:\d+\b/g, ':<line>:<col>')
    .replace(/\b\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:?\d{2})?\b/g, '<time>')
    .replace(/\b\d+(\.\d+)?(ms|s)\b/g, '<duration>')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300);
}

function fingerprint(cls: OracleFindingClass, detail: string): string {
  const text = `${cls}\n${normaliseDetail(detail)}`;
  // FNV-1a 32-bit: deterministic across runs/machines, no crypto needed.
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `${cls}:${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

interface RawFinding {
  class: OracleFindingClass;
  detail: string;
  /** Index of the originating event, so findings report in event order. */
  order: number;
}

function pathnameOf(url: string): string {
  try {
    return new URL(url).pathname;
  } catch {
    return url.split('?')[0] ?? url;
  }
}

function allowlistMatch(
  entries: AllowlistEntry[],
  cls: AllowlistableClass,
  summary: string,
  event: { url?: string; status?: number; method?: string },
  environment: OracleEnvironment,
): AllowlistEntry | undefined {
  return entries.find((entry) => {
    if (!entry.classes.includes(cls)) return false;
    if (entry.environments && !entry.environments.includes(environment)) return false;
    if (entry.pattern && !entry.pattern.test(summary)) return false;
    if (entry.pathPattern && !entry.pathPattern.test(pathnameOf(event.url ?? ''))) return false;
    if (entry.statuses && (event.status === undefined || !entry.statuses.includes(event.status)))
      return false;
    if (entry.methods && !entry.methods.includes((event.method ?? 'GET').toUpperCase()))
      return false;
    return true;
  });
}

export interface TrpcProcedureError {
  /** Procedure path from the URL batch list, or the payload's data.path. */
  procedure: string;
  message: string;
  /** tRPC error code string (data.code), e.g. 'INTERNAL_SERVER_ERROR'. */
  code?: string;
  httpStatus?: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Extract per-procedure errors from a tRPC response body. Handles the
 * single shape `{result|error}` and the `httpBatchLink` batch shape
 * `[{result|error}, ...]` (procedure names come from the comma-separated
 * URL path, in order). Returns `null` when the body is not a tRPC payload
 * at all — the caller turns that into a malformed-payload finding rather
 * than guessing.
 */
export function parseTrpcErrors(
  url: string,
  bodyText: string,
  trpcPathPrefix = '/api/trpc',
): TrpcProcedureError[] | null {
  let body: unknown;
  try {
    body = JSON.parse(bodyText);
  } catch {
    return null;
  }
  const path = pathnameOf(url);
  const procedureList = path
    .slice(trpcPathPrefix.length)
    .replace(/^\//, '')
    .split(',')
    .map((name) => decodeURIComponent(name))
    .filter(Boolean);
  const items = Array.isArray(body) ? body : [body];
  if (items.length === 0) return null;
  const errors: TrpcProcedureError[] = [];
  for (const [index, item] of items.entries()) {
    if (!isRecord(item) || (!('result' in item) && !('error' in item))) return null;
    if (!('error' in item) || item.error === null || item.error === undefined) continue;
    const error = item.error;
    if (!isRecord(error)) return null;
    const data = isRecord(error.data) ? error.data : {};
    const procedure =
      (typeof data.path === 'string' && data.path) ||
      procedureList[index] ||
      `<batch index ${index}>`;
    errors.push({
      procedure,
      message:
        typeof error.message === 'string' ? error.message : JSON.stringify(error).slice(0, 200),
      ...(typeof data.code === 'string' ? { code: data.code } : {}),
      ...(typeof data.httpStatus === 'number' ? { httpStatus: data.httpStatus } : {}),
    });
  }
  return errors;
}

function isTrpcUrl(url: string, prefix: string): boolean {
  const path = pathnameOf(url);
  return path === prefix || path.startsWith(`${prefix}/`);
}

interface JudgeContext {
  allowlist: AllowlistEntry[];
  environment: OracleEnvironment;
  trpcPrefix: string;
  raw: RawFinding[];
  suppressed: SuppressedObservation[];
  networkStatuses: Set<number>;
  networkFailures: Set<string>;
  ignored: number;
}

type ResponseEvent = Extract<OracleEvent, { kind: 'response' }>;
type RequestFailedEvent = Extract<OracleEvent, { kind: 'requestfailed' }>;
type ConsoleEvent = Extract<OracleEvent, { kind: 'console' }>;

function judgeTrpcResponse(ctx: JudgeContext, order: number, event: ResponseEvent): void {
  if (event.bodyText === undefined) {
    // Runner contract breach: without the body a 200 batch can hide
    // per-procedure errors, so this must fail closed, not pass.
    ctx.raw.push({
      order,
      class: 'trpc-error',
      detail: `tRPC response body not captured for ${pathnameOf(event.url)} (status ${event.status}); runner must supply bodyText`,
    });
    return;
  }
  const errors = parseTrpcErrors(event.url, event.bodyText, ctx.trpcPrefix);
  if (errors === null) {
    ctx.raw.push({
      order,
      class: 'trpc-error',
      detail: `malformed tRPC payload from ${pathnameOf(event.url)} (status ${event.status}): ${event.bodyText.slice(0, 160)}`,
    });
    return;
  }
  for (const error of errors)
    ctx.raw.push({
      order,
      class: 'trpc-error',
      detail: `${error.procedure}: ${error.code ?? 'ERROR'} ${error.message}`,
    });
  if (errors.length > 0 && event.status >= 400)
    ctx.suppressed.push({
      suppressedBy: 'duplicate-of-trpc',
      justification:
        'The HTTP status and the tRPC error payload describe the same failure; ' +
        'the per-procedure payload is the precise finding, so the status is not ' +
        'double-counted.',
      summary: `${event.status} ${pathnameOf(event.url)}`,
    });
  else if (errors.length === 0 && event.status >= 400) {
    // Error status with a success-shaped payload is still a failure.
    ctx.networkStatuses.add(event.status);
    ctx.raw.push({
      order,
      class: 'network-status',
      detail: `${event.method ?? 'GET'} ${pathnameOf(event.url)} -> ${event.status} (tRPC payload carried no error)`,
    });
  }
}

function judgeResponse(ctx: JudgeContext, order: number, event: ResponseEvent): void {
  if (isTrpcUrl(event.url, ctx.trpcPrefix)) {
    judgeTrpcResponse(ctx, order, event);
    return;
  }
  if (event.status < 400) {
    ctx.ignored++;
    return;
  }
  const summary = `${event.method ?? 'GET'} ${pathnameOf(event.url)} -> ${event.status}`;
  const entry = allowlistMatch(
    ctx.allowlist,
    'network-status',
    summary,
    { url: event.url, status: event.status, ...(event.method ? { method: event.method } : {}) },
    ctx.environment,
  );
  if (entry) {
    ctx.suppressed.push({ suppressedBy: entry.id, justification: entry.justification, summary });
    return;
  }
  ctx.networkStatuses.add(event.status);
  ctx.raw.push({ order, class: 'network-status', detail: summary });
}

function judgeRequestFailed(ctx: JudgeContext, order: number, event: RequestFailedEvent): void {
  const summary = `${event.method ?? 'GET'} ${pathnameOf(event.url)} ${event.failureText}`;
  const entry = allowlistMatch(
    ctx.allowlist,
    'request-failed',
    event.failureText,
    { url: event.url, ...(event.method ? { method: event.method } : {}) },
    ctx.environment,
  );
  if (entry) {
    ctx.suppressed.push({ suppressedBy: entry.id, justification: entry.justification, summary });
    return;
  }
  ctx.networkFailures.add(event.failureText.replace(/^net::/, ''));
  ctx.raw.push({ order, class: 'request-failed', detail: summary });
}

function judgeConsole(ctx: JudgeContext, order: number, event: ConsoleEvent): void {
  const level = event.level.toLowerCase();
  if (level !== 'error' && level !== 'warning' && level !== 'warn') {
    ctx.ignored++;
    return;
  }
  const cls: AllowlistableClass = level === 'error' ? 'console-error' : 'console-warning';
  // Chromium mirrors every failed load into the console. When the network
  // class already owns that failure, the mirror is a duplicate; without a
  // matching network event it stands as its own finding.
  const resourceMirror =
    /^Failed to load resource: the server responded with a status of (\d{3})/.exec(event.text);
  const failureMirror = /net::(ERR_[A-Z_]+)/.exec(event.text);
  const isMirror =
    (resourceMirror !== null && ctx.networkStatuses.has(Number(resourceMirror[1]))) ||
    (failureMirror?.[1] !== undefined && ctx.networkFailures.has(failureMirror[1]));
  if (isMirror) {
    ctx.suppressed.push({
      suppressedBy: 'duplicate-of-network',
      justification:
        'Browser-generated mirror of a network failure already reported by the ' +
        'network classes; counting both would double-report one defect.',
      summary: event.text.slice(0, 200),
    });
    return;
  }
  const entry = allowlistMatch(ctx.allowlist, cls, event.text, {}, ctx.environment);
  if (entry) {
    ctx.suppressed.push({
      suppressedBy: entry.id,
      justification: entry.justification,
      summary: event.text.slice(0, 200),
    });
    return;
  }
  ctx.raw.push({ order, class: cls, detail: event.text });
}

/**
 * Judge one batch of observations (typically everything captured while
 * performing one action and settling). Findings are deduped by
 * fingerprint with occurrence counts and reported in event order.
 */
export function evaluateOracle(events: OracleEvent[], options: OracleOptions = {}): OracleVerdict {
  const allowlist = [...DEFAULT_ALLOWLIST, ...(options.allowlist ?? [])];
  validateAllowlist(allowlist);
  const ctx: JudgeContext = {
    allowlist,
    environment: options.environment ?? 'sandbox',
    trpcPrefix: options.trpcPathPrefix ?? '/api/trpc',
    raw: [],
    suppressed: [],
    networkStatuses: new Set(),
    networkFailures: new Set(),
    ignored: 0,
  };
  // Pass 1: network + tRPC, so console mirrors of a network failure can be
  // recognised as duplicates of a finding that already exists.
  for (const [order, event] of events.entries()) {
    if (event.kind === 'response') judgeResponse(ctx, order, event);
    else if (event.kind === 'requestfailed') judgeRequestFailed(ctx, order, event);
  }
  // Pass 2: console / pageerror / unhandledrejection.
  for (const [order, event] of events.entries()) {
    if (event.kind === 'pageerror')
      ctx.raw.push({ order, class: 'pageerror', detail: event.message });
    else if (event.kind === 'unhandledrejection')
      ctx.raw.push({ order, class: 'unhandledrejection', detail: event.reason });
    else if (event.kind === 'console') judgeConsole(ctx, order, event);
  }
  const byFingerprint = new Map<string, OracleFinding>();
  for (const finding of [...ctx.raw].sort((a, b) => a.order - b.order)) {
    const fp = fingerprint(finding.class, finding.detail);
    const existing = byFingerprint.get(fp);
    if (existing) existing.occurrences++;
    else
      byFingerprint.set(fp, {
        class: finding.class,
        fingerprint: fp,
        detail: finding.detail.slice(0, 500),
        occurrences: 1,
      });
  }
  return {
    findings: [...byFingerprint.values()],
    suppressed: ctx.suppressed,
    ignored: ctx.ignored,
  };
}

/** One node of the accessibility tree as the runner flattens it. */
export interface A11yNodeInfo {
  role: string;
  name?: string;
  disabled?: boolean;
  /** aria-hidden / inert subtree: not exposed to assistive tech or users. */
  hidden?: boolean;
  /** Path in the tree (role chain) for locating the element in a report. */
  path?: string;
}

/** Roles that must carry an accessible name to be operable at all. */
export const INTERACTIVE_ROLES = new Set([
  'button',
  'link',
  'textbox',
  'searchbox',
  'checkbox',
  'radio',
  'switch',
  'slider',
  'spinbutton',
  'combobox',
  'listbox',
  'menuitem',
  'menuitemcheckbox',
  'menuitemradio',
  'option',
  'tab',
  'treeitem',
]);

/**
 * A11y invariant 1: every interactive element has a non-empty accessible
 * name. Disabled elements count too — they are still announced, and an
 * unnamed disabled button is still unidentifiable. Hidden subtrees are
 * excluded because neither users nor assistive tech can reach them.
 */
export function checkAccessibleNames(nodes: A11yNodeInfo[]): OracleFinding[] {
  const findings: OracleFinding[] = [];
  for (const node of nodes) {
    if (node.hidden) continue;
    if (!INTERACTIVE_ROLES.has(node.role)) continue;
    if ((node.name ?? '').trim().length > 0) continue;
    const detail = `interactive element role="${node.role}" has no accessible name${node.path ? ` at ${node.path}` : ''}`;
    findings.push({
      class: 'a11y-accessible-name',
      fingerprint: fingerprint('a11y-accessible-name', detail),
      detail,
      occurrences: 1,
    });
  }
  return findings;
}

export interface FocusState {
  /** Stable identity of the focused element (role + name + nth), if any. */
  elementId?: string;
  role?: string;
  name?: string;
  /** False when the focused element was removed from the document. */
  connected?: boolean;
  /** True when focus sits inside an aria-hidden / inert subtree. */
  hidden?: boolean;
}

export interface FocusTransitionOptions {
  /**
   * The action intentionally returns focus to the document body (e.g. it
   * closed the dialog that owned focus and the invoker no longer exists).
   * Must carry a reason; an unexplained allowance is rejected.
   */
  allowFocusToBodyReason?: string;
}

/**
 * A11y invariant 2: focus is not lost. After an action, focus must not
 * silently drop to `<body>`, sit on a disconnected element, or hide inside
 * an aria-hidden/inert subtree — each strands keyboard users. Focus moving
 * between real elements, or starting from body, is fine.
 */
export function checkFocusTransition(
  before: FocusState | null,
  after: FocusState | null,
  options: FocusTransitionOptions = {},
): OracleFinding[] {
  const findings: OracleFinding[] = [];
  const push = (detail: string) =>
    findings.push({
      class: 'a11y-focus-lost',
      fingerprint: fingerprint('a11y-focus-lost', detail),
      detail,
      occurrences: 1,
    });
  if (after?.connected === false)
    push(`focus is on a disconnected element (${after.elementId ?? after.role ?? 'unknown'})`);
  if (after?.hidden)
    push(`focus is inside a hidden/inert subtree (${after.elementId ?? after.role ?? 'unknown'})`);
  const hadFocus = Boolean(before?.elementId || (before?.role && before.role !== 'body'));
  const hasFocus = Boolean(after?.elementId || (after?.role && after.role !== 'body'));
  if (hadFocus && !hasFocus && !options.allowFocusToBodyReason?.trim())
    push(
      `focus lost to document body after action (was ${before?.elementId ?? before?.role ?? 'unknown'})`,
    );
  return findings;
}
