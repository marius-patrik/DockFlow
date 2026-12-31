/**
 * VS Code extensions parity (§14, PLAN row 49): the pure engine
 * behind the extension host model — `engines.vscode` compatibility,
 * activation events (explicit and the implicit ones VS Code
 * generates from contribution points), contribution-point inventory
 * with cross-extension conflicts, and the activation plan for one
 * host trigger.
 *
 * Pure and shared client/server. There is no extension host yet:
 * nothing here loads or runs extension code — it decides, from
 * manifest data alone, whether an extension may activate on this
 * host version, which trigger activates it, and which contributed
 * ids collide, so the host, CLI and MCP surfaces agree before any
 * code runs. Recommendations, updates, lifecycle and the detail
 * page have their own engines; this module only models the host
 * contract.
 *
 * Fail-closed with named issues: a malformed id or version, an
 * unsupported engine range, an unknown activation event or
 * contribution point, or a duplicate contributed id is reported by
 * name and that entry is dropped (or the extension refused), never
 * silently guessed at. Extension ids are case-insensitive
 * (`publisher.name`) and normalise to lowercase.
 */

export type ActivationEventKind =
  | 'startup'
  | 'startup-finished'
  | 'language'
  | 'command'
  | 'view'
  | 'uri'
  | 'webview-panel'
  | 'custom-editor'
  | 'task-type'
  | 'file-system'
  | 'terminal-profile'
  | 'notebook'
  | 'authentication'
  | 'walkthrough'
  | 'search'
  | 'chat-participant'
  | 'language-model-tool'
  | 'workspace-contains';

export interface ActivationEvent {
  kind: ActivationEventKind;
  /** Event argument (`python` for `onLanguage:python`); absent for bare events. */
  value?: string | undefined;
  /** True when generated from `contributes`, not declared in the manifest. */
  implicit: boolean;
}

/** A host occurrence that may activate extensions. */
export interface ActivationTrigger {
  kind: ActivationEventKind;
  value?: string | undefined;
  /** Workspace-relative paths, for `workspace-contains` glob matching. */
  workspaceFiles?: readonly string[] | undefined;
}

export interface ExtensionManifestInput {
  id: string;
  version?: string | undefined;
  /** `engines.vscode` range, e.g. `^1.80.0`. */
  enginesVscode?: string | undefined;
  /** Declared `activationEvents`; absent means implicit generation. */
  activationEvents?: readonly string[] | undefined;
  /** Contribution point → contributed ids (commands, views, …). */
  contributes?: Readonly<Record<string, readonly string[]>> | undefined;
  /** `extensionKind`: where the extension may run. */
  extensionKind?: readonly string[] | undefined;
  /** Node entry point (`main`); presence only, never loaded here. */
  main?: string | undefined;
  /** Web entry point (`browser`); presence only, never loaded here. */
  browser?: string | undefined;
}

export interface ExtensionHostIssue {
  code:
    | 'invalid-id'
    | 'invalid-version'
    | 'missing-engine-range'
    | 'unsupported-engine-range'
    | 'engine-incompatible'
    | 'unknown-activation-event'
    | 'duplicate-activation-event'
    | 'unknown-contribution-point'
    | 'duplicate-contribution'
    | 'contribution-conflict'
    | 'invalid-extension-kind'
    | 'missing-entry-point';
  message: string;
  entry?: string | undefined;
}

export interface ExtensionHostModel {
  id: string | undefined;
  version: string | undefined;
  enginesVscode: string | undefined;
  /** Declared events, or implicit ones when none were declared. */
  activationEvents: ActivationEvent[];
  /** Known contribution points with sorted, de-duplicated ids. */
  contributes: { point: string; ids: string[] }[];
  extensionKind: ('ui' | 'workspace')[];
  issues: ExtensionHostIssue[];
}

export interface ActivationDecision {
  id: string;
  decision: 'activate' | 'defer' | 'refuse';
  /** The event that matched, when activating. */
  event?: ActivationEvent | undefined;
  reason: string;
  issues: ExtensionHostIssue[];
}

export interface ContributionConflict {
  point: string;
  contributedId: string;
  /** Extension ids claiming the same contributed id, sorted. */
  extensionIds: string[];
}

/**
 * Contribution points VS Code defines. Inventory only: this module
 * registers ids, it does not implement any point's behaviour.
 */
export const CONTRIBUTION_POINTS = [
  'commands',
  'views',
  'viewsContainers',
  'menus',
  'languages',
  'grammars',
  'themes',
  'iconThemes',
  'productIconThemes',
  'snippets',
  'keybindings',
  'debuggers',
  'breakpoints',
  'tasks',
  'taskDefinitions',
  'formatters',
  'linters',
  'configuration',
  'configurationDefaults',
  'customEditors',
  'webviewPanels',
  'terminalProfiles',
  'notebooks',
  'authentication',
  'walkthroughs',
  'chatParticipants',
  'languageModelTools',
  'colors',
  'semanticTokenTypes',
  'semanticTokenModifiers',
  'semanticTokenScopes',
  'problemMatchers',
  'problemPatterns',
  'jsonValidation',
  'resourceLabelFormatters',
  'viewsWelcome',
  'submenus',
  'icons',
  'codeActions',
  'documentation',
  'notebookRenderer',
  'remoteHelp',
  'tunnel',
  'portsAttributes',
  'htmlLanguageParticipants',
  'typescriptServerPlugins',
  'markdown.markdownItPlugins',
  'markdown.previewStyles',
  'markdown.previewScripts',
] as const;

/**
 * Points where one contributed id may have exactly one owner across
 * all extensions; a second claim is a conflict. Points not listed
 * (menus, configuration, grammars, …) legitimately merge.
 */
const EXCLUSIVE_POINTS = new Set([
  'commands',
  'views',
  'viewsContainers',
  'languages',
  'themes',
  'iconThemes',
  'productIconThemes',
  'customEditors',
  'terminalProfiles',
  'notebooks',
  'authentication',
  'walkthroughs',
  'chatParticipants',
  'languageModelTools',
  'taskDefinitions',
]);

const SEGMENT = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const VERSION_CORE =
  /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;

export function normaliseHostExtensionId(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const text = raw.trim().toLowerCase();
  const dot = text.indexOf('.');
  if (dot <= 0 || dot !== text.lastIndexOf('.')) return undefined;
  if (!SEGMENT.test(text.slice(0, dot)) || !SEGMENT.test(text.slice(dot + 1))) return undefined;
  return text;
}

interface Semver {
  major: number;
  minor: number;
  patch: number;
  prerelease: string[];
}

function parseSemver(raw: string): Semver | undefined {
  const match = VERSION_CORE.exec(raw.trim());
  if (!match) return undefined;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ? match[4].split('.') : [],
  };
}

function comparePrerelease(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) {
    return a.length === b.length ? 0 : a.length === 0 ? 1 : -1;
  }
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const left = a[i];
    const right = b[i];
    if (left === undefined) return -1;
    if (right === undefined) return 1;
    if (left === right) continue;
    const leftNum = /^\d+$/.test(left) ? Number(left) : undefined;
    const rightNum = /^\d+$/.test(right) ? Number(right) : undefined;
    if (leftNum !== undefined && rightNum !== undefined) return leftNum < rightNum ? -1 : 1;
    if (leftNum !== undefined) return -1;
    if (rightNum !== undefined) return 1;
    return left < right ? -1 : 1;
  }
  return 0;
}

function compareSemver(a: Semver, b: Semver): number {
  for (const key of ['major', 'minor', 'patch'] as const) {
    if (a[key] !== b[key]) return a[key] < b[key] ? -1 : 1;
  }
  return comparePrerelease(a.prerelease, b.prerelease);
}

/**
 * One comparator of an `engines.vscode` range. Supports the forms
 * VS Code manifests use: `*`/`x`, partials (`1.x`, `1.80.x`, `1`,
 * `1.80`), exact, `^`, `~`, `>=`/`<=`/`>`/`<`/`=`. Anything else is
 * `undefined` (unsupported), never approximated.
 */
function satisfiesComparator(host: Semver, raw: string): boolean | undefined {
  const text = raw.trim();
  if (text === '' || text === '*' || text === 'x' || text === 'X') return true;
  const match =
    /^(\^|~|>=|<=|>|<|=)?\s*(\d+)(?:\.(\d+|x|X|\*))?(?:\.(\d+|x|X|\*))?(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/.exec(
      text,
    );
  if (!match) return undefined;
  const [, op, majorText, minorText, patchText, prerelease] = match;
  const wildcard = (part: string | undefined) =>
    part === undefined || part === 'x' || part === 'X' || part === '*';
  const base: Semver = {
    major: Number(majorText),
    minor: wildcard(minorText) ? 0 : Number(minorText),
    patch: wildcard(patchText) ? 0 : Number(patchText),
    prerelease: prerelease ? prerelease.split('.') : [],
  };
  const cmp = compareSemver(host, base);
  if (op === '^') {
    // Caret: compatible within the left-most non-zero component;
    // VS Code 1.x manifests mean >= base and same major.
    const ceiling: Semver =
      base.major > 0
        ? { major: base.major + 1, minor: 0, patch: 0, prerelease: [] }
        : base.minor > 0
          ? { major: 0, minor: base.minor + 1, patch: 0, prerelease: [] }
          : { major: 0, minor: 0, patch: base.patch + 1, prerelease: [] };
    return cmp >= 0 && compareSemver(host, ceiling) < 0;
  }
  if (op === '~') {
    const ceiling: Semver = wildcard(minorText)
      ? { major: base.major + 1, minor: 0, patch: 0, prerelease: [] }
      : { major: base.major, minor: base.minor + 1, patch: 0, prerelease: [] };
    return cmp >= 0 && compareSemver(host, ceiling) < 0;
  }
  if (op === '>=') return cmp >= 0;
  if (op === '<=') return cmp <= 0;
  if (op === '>') return cmp > 0;
  if (op === '<') return cmp < 0;
  // Exact or partial: unspecified components are wildcards.
  if (host.major !== base.major) return false;
  if (wildcard(minorText)) return true;
  if (host.minor !== base.minor) return false;
  if (wildcard(patchText)) return true;
  return cmp === 0;
}

/**
 * Whether `hostVersion` satisfies an `engines.vscode` range
 * (space-separated comparators AND, `||` separates alternatives,
 * `a - b` is an inclusive hyphen range). `undefined` when the host
 * version or any comparator is malformed/unsupported.
 */
export function satisfiesEngineRange(hostVersion: string, range: string): boolean | undefined {
  const host = parseSemver(hostVersion);
  if (!host || typeof range !== 'string' || range.trim() === '') return undefined;
  const alternatives = range.split('||');
  if (alternatives.some((alternative) => alternative.trim() === '')) return undefined;
  let sawUnsupported = false;
  for (const alternative of alternatives) {
    const text = alternative.trim();
    if (text === '') return undefined;
    const hyphen = /^(\S+)\s+-\s+(\S+)$/.exec(text);
    const comparators = hyphen ? [`>=${hyphen[1]}`, `<=${hyphen[2]}`] : text.split(/\s+/);
    let all = true;
    for (const comparator of comparators) {
      const result = satisfiesComparator(host, comparator);
      if (result === undefined) {
        sawUnsupported = true;
        all = false;
        break;
      }
      if (!result) all = false;
    }
    if (all) return true;
  }
  return sawUnsupported ? undefined : false;
}

const EVENT_PREFIXES: [string, ActivationEventKind][] = [
  ['onLanguage:', 'language'],
  ['onCommand:', 'command'],
  ['onView:', 'view'],
  ['onWebviewPanel:', 'webview-panel'],
  ['onCustomEditor:', 'custom-editor'],
  ['onTaskType:', 'task-type'],
  ['onFileSystem:', 'file-system'],
  ['onTerminalProfile:', 'terminal-profile'],
  ['onNotebook:', 'notebook'],
  ['onAuthenticationRequest:', 'authentication'],
  ['onWalkthrough:', 'walkthrough'],
  ['onSearch:', 'search'],
  ['onChatParticipant:', 'chat-participant'],
  ['onLanguageModelTool:', 'language-model-tool'],
  ['workspaceContains:', 'workspace-contains'],
];

/** Parse one declared activation event; `undefined` when unknown/malformed. */
export function parseActivationEvent(raw: unknown): ActivationEvent | undefined {
  if (typeof raw !== 'string') return undefined;
  const text = raw.trim();
  if (text === '*') return { kind: 'startup', implicit: false };
  if (text === 'onStartupFinished') return { kind: 'startup-finished', implicit: false };
  if (text === 'onUri') return { kind: 'uri', implicit: false };
  for (const [prefix, kind] of EVENT_PREFIXES) {
    if (text.startsWith(prefix)) {
      const value = text.slice(prefix.length).trim();
      return value === '' ? undefined : { kind, value, implicit: false };
    }
  }
  return undefined;
}

/**
 * Implicit activation events VS Code generates from contribution
 * points when a manifest declares none: one per contributed
 * command, view, language, custom editor, notebook, terminal
 * profile, authentication provider, walkthrough, chat participant
 * and language-model tool.
 */
const IMPLICIT_SOURCES: [string, ActivationEventKind][] = [
  ['commands', 'command'],
  ['views', 'view'],
  ['languages', 'language'],
  ['customEditors', 'custom-editor'],
  ['notebooks', 'notebook'],
  ['terminalProfiles', 'terminal-profile'],
  ['authentication', 'authentication'],
  ['walkthroughs', 'walkthrough'],
  ['chatParticipants', 'chat-participant'],
  ['languageModelTools', 'language-model-tool'],
];

function implicitEvents(contributes: { point: string; ids: string[] }[]): ActivationEvent[] {
  const byPoint = new Map(contributes.map((entry) => [entry.point, entry.ids]));
  const events: ActivationEvent[] = [];
  for (const [point, kind] of IMPLICIT_SOURCES) {
    for (const id of byPoint.get(point) ?? []) {
      events.push({ kind, value: id, implicit: true });
    }
  }
  return events;
}

/** Glob match for `workspaceContains:` (`**`, `*`, `?`; `/`-separated). */
export function workspaceContainsMatch(pattern: string, path: string): boolean {
  const escapeRegExp = (text: string) => text.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  const segments = pattern.split('/');
  let source = '';
  segments.forEach((segment, index) => {
    if (segment === '**') {
      // Zero or more whole segments, including its trailing slash.
      source += index === segments.length - 1 ? '(?:[^/]+/)*[^/]*' : '(?:[^/]+/)*';
      return;
    }
    if (index > 0 && segments[index - 1] !== '**') source += '/';
    source += escapeRegExp(segment).replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]');
  });
  return new RegExp(`^${source}$`).test(path.replace(/^\.\//, ''));
}

function eventMatches(event: ActivationEvent, trigger: ActivationTrigger): boolean {
  if (event.kind === 'workspace-contains') {
    return (trigger.workspaceFiles ?? []).some((file) =>
      workspaceContainsMatch(event.value ?? '', file),
    );
  }
  if (event.kind !== trigger.kind) return false;
  if (event.value === undefined || trigger.value === undefined) {
    return event.value === trigger.value;
  }
  // Language ids and contributed ids match case-sensitively in VS
  // Code, except language ids which the host lowercases.
  return event.kind === 'language'
    ? event.value.toLowerCase() === trigger.value.toLowerCase()
    : event.value === trigger.value;
}

type ContributionInventory = { point: string; ids: string[] }[];

function inventoryContributes(
  input: ExtensionManifestInput,
  issues: ExtensionHostIssue[],
): ContributionInventory {
  const known = new Set<string>(CONTRIBUTION_POINTS);
  const contributes: ContributionInventory = [];
  for (const point of Object.keys(input.contributes ?? {}).sort()) {
    if (!known.has(point)) {
      issues.push({
        code: 'unknown-contribution-point',
        message: `Contribution point "${point}" is not a VS Code contribution point.`,
        entry: point,
      });
      continue;
    }
    const ids: string[] = [];
    const seen = new Set<string>();
    for (const raw of input.contributes?.[point] ?? []) {
      const contributed = typeof raw === 'string' ? raw.trim() : '';
      if (contributed === '') continue;
      if (seen.has(contributed)) {
        issues.push({
          code: 'duplicate-contribution',
          message: `Contribution "${contributed}" is declared twice under "${point}".`,
          entry: contributed,
        });
        continue;
      }
      seen.add(contributed);
      ids.push(contributed);
    }
    contributes.push({ point, ids: ids.sort() });
  }
  return contributes;
}

function declaredEvents(
  rawEvents: readonly string[],
  issues: ExtensionHostIssue[],
): ActivationEvent[] {
  const events: ActivationEvent[] = [];
  const seen = new Set<string>();
  for (const raw of rawEvents) {
    const event = parseActivationEvent(raw);
    if (!event) {
      issues.push({
        code: 'unknown-activation-event',
        message: `Activation event "${raw}" is not a known VS Code activation event.`,
        entry: raw,
      });
      continue;
    }
    const key = `${event.kind}:${event.value ?? ''}`;
    if (seen.has(key)) {
      issues.push({
        code: 'duplicate-activation-event',
        message: `Activation event "${raw}" is declared twice.`,
        entry: raw,
      });
      continue;
    }
    seen.add(key);
    events.push(event);
  }
  return events;
}

/** Validate one manifest into the canonical host model. */
export function buildExtensionHostModel(input: ExtensionManifestInput): ExtensionHostModel {
  const issues: ExtensionHostIssue[] = [];
  const id = normaliseHostExtensionId(input.id);
  if (!id) {
    issues.push({
      code: 'invalid-id',
      message: `Extension id "${input.id}" is not a valid publisher.name id.`,
      entry: input.id,
    });
  }
  let version: string | undefined;
  if (input.version !== undefined) {
    if (parseSemver(input.version)) version = input.version.trim();
    else {
      issues.push({
        code: 'invalid-version',
        message: `Version "${input.version}" is not valid semver.`,
        entry: input.version,
      });
    }
  }
  let enginesVscode: string | undefined;
  if (input.enginesVscode === undefined || input.enginesVscode.trim() === '') {
    issues.push({
      code: 'missing-engine-range',
      message: 'Manifest declares no engines.vscode range; the host cannot verify compatibility.',
    });
  } else {
    enginesVscode = input.enginesVscode.trim();
  }
  const contributes = inventoryContributes(input, issues);
  const activationEvents =
    input.activationEvents === undefined
      ? implicitEvents(contributes)
      : declaredEvents(input.activationEvents, issues);
  const extensionKind: ('ui' | 'workspace')[] = [];
  for (const raw of input.extensionKind ?? []) {
    if (raw === 'ui' || raw === 'workspace') {
      if (!extensionKind.includes(raw)) extensionKind.push(raw);
    } else {
      issues.push({
        code: 'invalid-extension-kind',
        message: `extensionKind "${raw}" is neither "ui" nor "workspace".`,
        entry: raw,
      });
    }
  }
  // A manifest with contributions but no entry point is declarative
  // (themes, grammars, snippets) and legitimate; one that declares
  // activation events runs code and must name its entry.
  const declaresActivation = (input.activationEvents?.length ?? 0) > 0;
  if (declaresActivation && !input.main?.trim() && !input.browser?.trim()) {
    issues.push({
      code: 'missing-entry-point',
      message: 'Manifest declares activation events but neither "main" nor "browser" entry point.',
    });
  }
  if (
    extensionKind.includes('ui') &&
    extensionKind.length === 1 &&
    !input.browser?.trim() &&
    input.main?.trim()
  ) {
    issues.push({
      code: 'missing-entry-point',
      message:
        'UI-only extension (extensionKind ["ui"]) has a "main" entry but no "browser" entry.',
    });
  }
  return { id, version, enginesVscode, activationEvents, contributes, extensionKind, issues };
}

/** Cross-extension conflicts on exclusive contribution points. */
export function findContributionConflicts(
  manifests: readonly ExtensionManifestInput[],
): ContributionConflict[] {
  const owners = new Map<string, Set<string>>();
  for (const manifest of manifests) {
    const model = buildExtensionHostModel(manifest);
    if (!model.id) continue;
    for (const { point, ids } of model.contributes) {
      if (!EXCLUSIVE_POINTS.has(point)) continue;
      for (const contributedId of ids) {
        const key = `${point}\0${contributedId}`;
        const set = owners.get(key) ?? new Set<string>();
        set.add(model.id);
        owners.set(key, set);
      }
    }
  }
  const conflicts: ContributionConflict[] = [];
  for (const [key, extensionIds] of owners) {
    if (extensionIds.size < 2) continue;
    const [point, contributedId] = key.split('\0');
    conflicts.push({
      point: point ?? '',
      contributedId: contributedId ?? '',
      extensionIds: [...extensionIds].sort(),
    });
  }
  return conflicts.sort(
    (a, b) => a.point.localeCompare(b.point) || a.contributedId.localeCompare(b.contributedId),
  );
}

/**
 * Activation plan for one trigger: each extension activates (an
 * event matched and the engine range admits this host), defers
 * (compatible, no event matched), or is refused (invalid id,
 * missing/unsupported/incompatible engine range, or no entry point
 * for declared activation). Eager `*` extensions sort first, then
 * `onStartupFinished`, then the rest, each by id.
 */
export function planExtensionActivation(
  manifests: readonly ExtensionManifestInput[],
  hostVersion: string,
  trigger: ActivationTrigger,
): { decisions: ActivationDecision[]; conflicts: ContributionConflict[] } {
  const decisions: ActivationDecision[] = [];
  for (const manifest of manifests) {
    const model = buildExtensionHostModel(manifest);
    const label = model.id ?? manifest.id;
    const refuse = (reason: string, extra: ExtensionHostIssue[] = []) =>
      decisions.push({
        id: label,
        decision: 'refuse',
        reason,
        issues: [...model.issues, ...extra],
      });
    if (!model.id) {
      refuse('Extension id is malformed; the host will not load it.');
      continue;
    }
    if (!model.enginesVscode) {
      refuse('No engines.vscode range declared; compatibility cannot be verified.');
      continue;
    }
    const compatible = satisfiesEngineRange(hostVersion, model.enginesVscode);
    if (compatible === undefined) {
      refuse(`Engine range "${model.enginesVscode}" is not a supported range.`, [
        {
          code: 'unsupported-engine-range',
          message: `engines.vscode "${model.enginesVscode}" uses an unsupported range form.`,
          entry: model.enginesVscode,
        },
      ]);
      continue;
    }
    if (!compatible) {
      refuse(`Requires VS Code ${model.enginesVscode}; this host is ${hostVersion}.`, [
        {
          code: 'engine-incompatible',
          message: `engines.vscode "${model.enginesVscode}" does not admit host ${hostVersion}.`,
          entry: model.enginesVscode,
        },
      ]);
      continue;
    }
    if (model.issues.some((issue) => issue.code === 'missing-entry-point')) {
      refuse('Declares activation but names no entry point to run.');
      continue;
    }
    const event = model.activationEvents.find((candidate) => eventMatches(candidate, trigger));
    if (event) {
      decisions.push({
        id: label,
        decision: 'activate',
        event,
        reason: event.implicit
          ? `Implicit activation from contributed ${event.kind} "${event.value ?? ''}".`
          : `Activation event ${event.kind}${event.value ? `:${event.value}` : ''} matched.`,
        issues: model.issues,
      });
    } else {
      decisions.push({
        id: label,
        decision: 'defer',
        reason: 'Compatible, but no activation event matched this trigger.',
        issues: model.issues,
      });
    }
  }
  const rank = (decision: ActivationDecision) =>
    decision.decision !== 'activate'
      ? 3
      : decision.event?.kind === 'startup'
        ? 0
        : decision.event?.kind === 'startup-finished'
          ? 1
          : 2;
  decisions.sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id));
  return { decisions, conflicts: findContributionConflicts(manifests) };
}
