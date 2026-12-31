/**
 * Extension walkthrough contributions (VS Code parity §14, PLAN 49):
 * parse, validate and evaluate `contributes.walkthroughs` from an
 * extension manifest — walkthroughs, their steps, step media,
 * completion events and `when` clauses — plus a cross-extension
 * registry, per-walkthrough progress, search, and the
 * open-on-install selection driven by the existing
 * `workbench.welcomePage.walkthroughs.openOnInstall` setting.
 * Pure, shared client/server; rendering the Getting Started editor
 * and persisting completion state remain.
 *
 * Fail-closed with named issues: a walkthrough or step missing its
 * id/title/description, a duplicate id, media that is not exactly
 * one of image/svg/markdown, a media path escaping the extension
 * folder, an unknown completion-event kind, or an unparseable
 * `when` clause is reported by name, never silently accepted or
 * dropped without a trace.
 */

export type WalkthroughMediaKind = 'image' | 'svg' | 'markdown';

export interface WalkthroughMedia {
  kind: WalkthroughMediaKind;
  /** Path relative to the extension folder. */
  path: string;
  altText?: string | undefined;
}

export interface WalkthroughStep {
  id: string;
  title: string;
  description: string;
  media?: WalkthroughMedia | undefined;
  completionEvents: string[];
  when?: string | undefined;
}

export interface ExtensionWalkthrough {
  extensionId: string;
  /** Walkthrough id as contributed, unique within the extension. */
  id: string;
  /** `extensionId#id`, the form `workbench.action.openWalkthrough` takes. */
  qualifiedId: string;
  title: string;
  description: string;
  icon?: string | undefined;
  when?: string | undefined;
  steps: WalkthroughStep[];
}

export type WalkthroughIssueCode =
  | 'not-an-array'
  | 'missing-id'
  | 'missing-title'
  | 'missing-description'
  | 'missing-steps'
  | 'duplicate-walkthrough-id'
  | 'duplicate-step-id'
  | 'invalid-media'
  | 'media-path-escapes-extension'
  | 'missing-media-alt-text'
  | 'unknown-completion-event'
  | 'invalid-when-clause';

export interface WalkthroughIssue {
  code: WalkthroughIssueCode;
  message: string;
  extensionId: string;
  walkthroughId?: string | undefined;
  stepId?: string | undefined;
}

export interface WalkthroughParseResult {
  walkthroughs: ExtensionWalkthrough[];
  issues: WalkthroughIssue[];
}

/** Completion-event prefixes VS Code defines for walkthrough steps. */
export const WALKTHROUGH_COMPLETION_EVENT_KINDS = [
  'onCommand',
  'onView',
  'onSettingChanged',
  'onContext',
  'onLink',
  'extensionInstalled',
] as const;

const COMPLETION_EVENT_PATTERN = new RegExp(
  `^(${WALKTHROUGH_COMPLETION_EVENT_KINDS.join('|')}):(.+)$`,
);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value : undefined;
}

/** A media/icon path stays inside the extension folder or is refused. */
function escapesExtension(path: string): boolean {
  if (path.startsWith('/') || path.startsWith('\\') || /^[a-z][a-z0-9+.-]*:/i.test(path)) {
    return true;
  }
  return path.split(/[\\/]/).some((segment) => segment === '..');
}

function parseMedia(
  raw: unknown,
  issue: (code: WalkthroughIssueCode, message: string) => void,
): WalkthroughMedia | undefined {
  if (raw === undefined) return undefined;
  if (!isRecord(raw)) {
    issue('invalid-media', 'Step media must be an object with one of image, svg or markdown.');
    return undefined;
  }
  const kinds = (['image', 'svg', 'markdown'] as const).filter(
    (kind) => nonEmptyString(raw[kind]) !== undefined,
  );
  if (kinds.length !== 1) {
    issue(
      'invalid-media',
      `Step media must name exactly one of image, svg or markdown; got ${kinds.length}.`,
    );
    return undefined;
  }
  const kind = kinds[0] as WalkthroughMediaKind;
  const path = nonEmptyString(raw[kind]) as string;
  if (escapesExtension(path)) {
    issue('media-path-escapes-extension', `Step media path escapes the extension folder: ${path}`);
    return undefined;
  }
  const altText = nonEmptyString(raw.altText);
  if (kind !== 'markdown' && altText === undefined) {
    issue('missing-media-alt-text', `Step ${kind} media needs altText: ${path}`);
    return undefined;
  }
  return { kind, path, altText };
}

function parseStep(
  raw: unknown,
  seenStepIds: Set<string>,
  issue: (code: WalkthroughIssueCode, message: string, stepId?: string) => void,
): WalkthroughStep | undefined {
  if (!isRecord(raw)) {
    issue('missing-id', 'Walkthrough step must be an object with an id.');
    return undefined;
  }
  const id = nonEmptyString(raw.id);
  if (id === undefined) {
    issue('missing-id', 'Walkthrough step is missing its id.');
    return undefined;
  }
  if (seenStepIds.has(id)) {
    issue('duplicate-step-id', `Duplicate walkthrough step id: ${id}`, id);
    return undefined;
  }
  const title = nonEmptyString(raw.title);
  if (title === undefined) {
    issue('missing-title', `Walkthrough step ${id} is missing its title.`, id);
    return undefined;
  }
  const description = nonEmptyString(raw.description);
  if (description === undefined) {
    issue('missing-description', `Walkthrough step ${id} is missing its description.`, id);
    return undefined;
  }
  seenStepIds.add(id);
  const completionEvents: string[] = [];
  if (Array.isArray(raw.completionEvents)) {
    for (const event of raw.completionEvents) {
      if (typeof event === 'string' && COMPLETION_EVENT_PATTERN.test(event)) {
        completionEvents.push(event);
      } else {
        issue(
          'unknown-completion-event',
          `Unknown walkthrough completion event: ${String(event)}`,
          id,
        );
      }
    }
  }
  const when = nonEmptyString(raw.when);
  if (when !== undefined && parseWhenClause(when) === undefined) {
    issue('invalid-when-clause', `Unparseable walkthrough step when clause: ${when}`, id);
  }
  const media = parseMedia(raw.media, (code, message) => issue(code, message, id));
  return { id, title, description, media, completionEvents, when };
}

function validatedIconAndWhen(
  raw: Record<string, unknown>,
  issue: (code: WalkthroughIssueCode, message: string) => void,
): { icon?: string | undefined; when?: string | undefined } {
  const icon = nonEmptyString(raw.icon);
  const iconEscapes = icon !== undefined && escapesExtension(icon);
  if (iconEscapes) {
    issue('media-path-escapes-extension', `Walkthrough icon escapes the extension folder: ${icon}`);
  }
  const when = nonEmptyString(raw.when);
  if (when !== undefined && parseWhenClause(when) === undefined) {
    issue('invalid-when-clause', `Unparseable walkthrough when clause: ${when}`);
  }
  return { icon: iconEscapes ? undefined : icon, when };
}

/**
 * Parse one extension's `contributes.walkthroughs` value. Invalid
 * walkthroughs/steps are excluded and named in `issues`; valid
 * siblings still register.
 */
export function parseWalkthroughContributions(
  extensionId: string,
  contributes: unknown,
): WalkthroughParseResult {
  const issues: WalkthroughIssue[] = [];
  const walkthroughs: ExtensionWalkthrough[] = [];
  if (contributes === undefined) return { walkthroughs, issues };
  if (!Array.isArray(contributes)) {
    issues.push({
      code: 'not-an-array',
      message: `contributes.walkthroughs of ${extensionId} must be an array.`,
      extensionId,
    });
    return { walkthroughs, issues };
  }
  const seenIds = new Set<string>();
  for (const raw of contributes) {
    if (!isRecord(raw)) {
      issues.push({
        code: 'missing-id',
        message: `Walkthrough contributed by ${extensionId} must be an object with an id.`,
        extensionId,
      });
      continue;
    }
    const id = nonEmptyString(raw.id);
    if (id === undefined) {
      issues.push({
        code: 'missing-id',
        message: `Walkthrough contributed by ${extensionId} is missing its id.`,
        extensionId,
      });
      continue;
    }
    const issue = (code: WalkthroughIssueCode, message: string, stepId?: string) => {
      issues.push({ code, message, extensionId, walkthroughId: id, stepId });
    };
    if (seenIds.has(id)) {
      issue('duplicate-walkthrough-id', `Duplicate walkthrough id in ${extensionId}: ${id}`);
      continue;
    }
    const title = nonEmptyString(raw.title);
    if (title === undefined) {
      issue('missing-title', `Walkthrough ${id} is missing its title.`);
      continue;
    }
    const description = nonEmptyString(raw.description);
    if (description === undefined) {
      issue('missing-description', `Walkthrough ${id} is missing its description.`);
      continue;
    }
    if (!Array.isArray(raw.steps) || raw.steps.length === 0) {
      issue('missing-steps', `Walkthrough ${id} contributes no steps.`);
      continue;
    }
    seenIds.add(id);
    const seenStepIds = new Set<string>();
    const steps: WalkthroughStep[] = [];
    for (const rawStep of raw.steps) {
      const step = parseStep(rawStep, seenStepIds, issue);
      if (step !== undefined) steps.push(step);
    }
    if (steps.length === 0) {
      issue('missing-steps', `Walkthrough ${id} has no valid steps.`);
      continue;
    }
    const { icon, when } = validatedIconAndWhen(raw, issue);
    walkthroughs.push({
      extensionId,
      id,
      qualifiedId: `${extensionId}#${id}`,
      title,
      description,
      icon,
      when,
      steps,
    });
  }
  return { walkthroughs, issues };
}

export interface WalkthroughRegistry {
  walkthroughs: ExtensionWalkthrough[];
  byQualifiedId: Map<string, ExtensionWalkthrough>;
  issues: WalkthroughIssue[];
}

/** Merge every extension's contributions; first registration of a qualified id wins. */
export function buildWalkthroughRegistry(
  contributions: ReadonlyArray<{ extensionId: string; contributes: unknown }>,
): WalkthroughRegistry {
  const walkthroughs: ExtensionWalkthrough[] = [];
  const byQualifiedId = new Map<string, ExtensionWalkthrough>();
  const issues: WalkthroughIssue[] = [];
  for (const { extensionId, contributes } of contributions) {
    const parsed = parseWalkthroughContributions(extensionId, contributes);
    issues.push(...parsed.issues);
    for (const walkthrough of parsed.walkthroughs) {
      if (byQualifiedId.has(walkthrough.qualifiedId)) {
        issues.push({
          code: 'duplicate-walkthrough-id',
          message: `Walkthrough already registered: ${walkthrough.qualifiedId}`,
          extensionId,
          walkthroughId: walkthrough.id,
        });
        continue;
      }
      byQualifiedId.set(walkthrough.qualifiedId, walkthrough);
      walkthroughs.push(walkthrough);
    }
  }
  return { walkthroughs, byQualifiedId, issues };
}

/**
 * The `when` subset walkthroughs use: context keys, `!key`,
 * `key == 'value'` / `key != 'value'`, combined with `&&`, `||`
 * and parentheses. Returns undefined for anything outside it, so
 * callers fail closed instead of guessing.
 */
export type WhenClause =
  | { kind: 'key'; key: string; negated: boolean }
  | { kind: 'equals'; key: string; value: string; negated: boolean }
  | { kind: 'and' | 'or'; left: WhenClause; right: WhenClause };

const WHEN_TOKEN = /\s*(?:(&&|\|\||\(|\)|==|!=|!)|([A-Za-z0-9_.\-:]+)|'([^']*)'|"([^"]*)")/y;

export function parseWhenClause(source: string): WhenClause | undefined {
  const tokens: string[] = [];
  let index = 0;
  while (index < source.length) {
    WHEN_TOKEN.lastIndex = index;
    const match = WHEN_TOKEN.exec(source);
    if (match === null || match.index !== index) return undefined;
    index = WHEN_TOKEN.lastIndex;
    const [, operator, word, singleQuoted, doubleQuoted] = match;
    if (operator !== undefined) tokens.push(operator);
    else if (word !== undefined) tokens.push(word);
    else tokens.push(`'${singleQuoted ?? doubleQuoted ?? ''}'`);
  }
  let position = 0;
  const peek = () => tokens[position];
  const parsePrimary = (): WhenClause | undefined => {
    let negated = false;
    if (peek() === '!') {
      negated = true;
      position += 1;
    }
    const token = peek();
    if (token === '(') {
      if (negated) return undefined;
      position += 1;
      const inner = parseOr();
      if (inner === undefined || peek() !== ')') return undefined;
      position += 1;
      return inner;
    }
    if (
      token === undefined ||
      token.startsWith("'") ||
      ['&&', '||', ')', '==', '!='].includes(token)
    ) {
      return undefined;
    }
    position += 1;
    const operator = peek();
    if (operator === '==' || operator === '!=') {
      if (negated) return undefined;
      position += 1;
      const value = peek();
      if (value === undefined || !value.startsWith("'")) return undefined;
      position += 1;
      return { kind: 'equals', key: token, value: value.slice(1, -1), negated: operator === '!=' };
    }
    return { kind: 'key', key: token, negated };
  };
  const parseAnd = (): WhenClause | undefined => {
    let left = parsePrimary();
    while (left !== undefined && peek() === '&&') {
      position += 1;
      const right = parsePrimary();
      if (right === undefined) return undefined;
      left = { kind: 'and', left, right };
    }
    return left;
  };
  const parseOr = (): WhenClause | undefined => {
    let left = parseAnd();
    while (left !== undefined && peek() === '||') {
      position += 1;
      const right = parseAnd();
      if (right === undefined) return undefined;
      left = { kind: 'or', left, right };
    }
    return left;
  };
  const clause = parseOr();
  return clause !== undefined && position === tokens.length ? clause : undefined;
}

export function evaluateWhenClause(
  clause: WhenClause,
  context: Readonly<Record<string, unknown>>,
): boolean {
  switch (clause.kind) {
    case 'key': {
      const value = Boolean(context[clause.key]);
      return clause.negated ? !value : value;
    }
    case 'equals': {
      const equal = String(context[clause.key] ?? '') === clause.value;
      return clause.negated ? !equal : equal;
    }
    case 'and':
      return evaluateWhenClause(clause.left, context) && evaluateWhenClause(clause.right, context);
    case 'or':
      return evaluateWhenClause(clause.left, context) || evaluateWhenClause(clause.right, context);
  }
}

/** Absent `when` passes; an unparseable one fails closed (hidden). */
export function walkthroughWhenPasses(
  when: string | undefined,
  context: Readonly<Record<string, unknown>>,
): boolean {
  if (when === undefined) return true;
  const clause = parseWhenClause(when);
  return clause !== undefined && evaluateWhenClause(clause, context);
}

export interface WalkthroughProgressState {
  /** Step ids the user completed explicitly, per qualified walkthrough id. */
  completedStepIds?: Readonly<Record<string, readonly string[]>> | undefined;
  /** Fired completion events, e.g. `onCommand:workbench.action.files.save`. */
  firedEvents?: readonly string[] | undefined;
  context?: Readonly<Record<string, unknown>> | undefined;
  installedExtensionIds?: readonly string[] | undefined;
}

export type WalkthroughStepStatus = 'complete' | 'incomplete' | 'hidden';

export interface WalkthroughEvaluation {
  qualifiedId: string;
  visible: boolean;
  steps: Array<{ stepId: string; status: WalkthroughStepStatus }>;
  completed: number;
  total: number;
  /** 0-100 over visible steps; a walkthrough with none visible is 100. */
  percent: number;
  nextStepId?: string | undefined;
  isComplete: boolean;
}

function eventFired(
  event: string,
  fired: ReadonlySet<string>,
  state: WalkthroughProgressState,
): boolean {
  if (fired.has(event)) return true;
  const match = COMPLETION_EVENT_PATTERN.exec(event);
  if (match === null) return false;
  const [, kind, argument] = match;
  if (kind === 'extensionInstalled') {
    return (state.installedExtensionIds ?? []).includes(argument as string);
  }
  if (kind === 'onContext') {
    return Boolean(state.context?.[argument as string]);
  }
  return false;
}

export function evaluateWalkthrough(
  walkthrough: ExtensionWalkthrough,
  state: WalkthroughProgressState = {},
): WalkthroughEvaluation {
  const context = state.context ?? {};
  const visible = walkthroughWhenPasses(walkthrough.when, context);
  const explicit = new Set(state.completedStepIds?.[walkthrough.qualifiedId] ?? []);
  const fired = new Set(state.firedEvents ?? []);
  const steps = walkthrough.steps.map((step) => {
    if (!visible || !walkthroughWhenPasses(step.when, context)) {
      return { stepId: step.id, status: 'hidden' as const };
    }
    const complete =
      explicit.has(step.id) ||
      step.completionEvents.some((event) => eventFired(event, fired, state));
    return { stepId: step.id, status: complete ? ('complete' as const) : ('incomplete' as const) };
  });
  const counted = steps.filter((step) => step.status !== 'hidden');
  const completed = counted.filter((step) => step.status === 'complete').length;
  const total = counted.length;
  const next = counted.find((step) => step.status === 'incomplete');
  return {
    qualifiedId: walkthrough.qualifiedId,
    visible,
    steps,
    completed,
    total,
    percent: total === 0 ? 100 : Math.round((completed / total) * 100),
    nextStepId: next?.stepId,
    isComplete: total > 0 && completed === total,
  };
}

/**
 * Which of a freshly installed extension's walkthroughs open
 * automatically: only when `workbench.welcomePage.walkthroughs.
 * openOnInstall` allows it, the walkthrough's `when` passes, and
 * it has not been seen before.
 */
export function selectWalkthroughsToOpenOnInstall(
  registry: WalkthroughRegistry,
  options: {
    extensionId: string;
    openOnInstall: boolean;
    seenQualifiedIds?: readonly string[] | undefined;
    context?: Readonly<Record<string, unknown>> | undefined;
  },
): string[] {
  if (!options.openOnInstall) return [];
  const seen = new Set(options.seenQualifiedIds ?? []);
  return registry.walkthroughs
    .filter(
      (walkthrough) =>
        walkthrough.extensionId === options.extensionId &&
        !seen.has(walkthrough.qualifiedId) &&
        walkthroughWhenPasses(walkthrough.when, options.context ?? {}),
    )
    .map((walkthrough) => walkthrough.qualifiedId);
}

/** Token search over title, description and step titles; title hits rank first. */
export function searchWalkthroughs(
  registry: WalkthroughRegistry,
  query: string,
  context: Readonly<Record<string, unknown>> = {},
): ExtensionWalkthrough[] {
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
  const visible = registry.walkthroughs.filter((walkthrough) =>
    walkthroughWhenPasses(walkthrough.when, context),
  );
  if (tokens.length === 0) return visible;
  const scored: Array<{ walkthrough: ExtensionWalkthrough; score: number }> = [];
  for (const walkthrough of visible) {
    const title = walkthrough.title.toLowerCase();
    const haystack = [
      title,
      walkthrough.description.toLowerCase(),
      walkthrough.extensionId.toLowerCase(),
      ...walkthrough.steps.map((step) => step.title.toLowerCase()),
    ].join('\n');
    if (!tokens.every((token) => haystack.includes(token))) continue;
    scored.push({
      walkthrough,
      score: tokens.filter((token) => title.includes(token)).length,
    });
  }
  return scored
    .sort((a, b) => b.score - a.score || a.walkthrough.title.localeCompare(b.walkthrough.title))
    .map((entry) => entry.walkthrough);
}
