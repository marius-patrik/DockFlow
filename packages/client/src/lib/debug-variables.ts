/**
 * Debug variables/scopes depth (VS Code parity §12, PLAN row 45):
 * the full DAP `Scope`/`Variable` surface behind the Variables view
 * and the Call Stack paging/restart presentation, beyond the basic
 * session tree in the queued debug-session slice and the raw
 * `variables`/`scopes` argument builders in the queued DAP slice.
 *
 * Covered here, all pure and fail-closed with named issues:
 * - defensive normalisation of adapter scope/variable payloads,
 *   including `presentationHint` (scope kind; variable kind,
 *   attributes, visibility), named/indexed child counts and
 *   `memoryReference` — unknown hint values are dropped and named,
 *   never invented;
 * - scope rows in adapter order: expensive scopes stay collapsed
 *   and unfetched until expanded, others auto-expand;
 * - paged `variables` request plans from named/indexed counts
 *   (exact chunks when a count is known, a first page flagged
 *   `mayHaveMore` when it is not), plus duplicate-safe page merging;
 * - changed-value diffing between two snapshots of one container
 *   (the Variables view highlight);
 * - per-variable action availability (set value, copy value, copy
 *   as expression, add to watch, view memory, break on value
 *   change) gated on adapter capabilities and presentation
 *   attributes, each refusal named;
 * - `setVariable`/`setExpression` request building;
 * - call-stack page planning from `totalFrames` and frame-row
 *   presentation (label/subtle hints, restart gating).
 *
 * The Run and Debug view rendering and the adapter transport remain.
 */

export type ScopePresentationHint = 'arguments' | 'locals' | 'registers' | 'returnValue';

export type VariableKind =
  | 'property'
  | 'method'
  | 'class'
  | 'data'
  | 'event'
  | 'baseClass'
  | 'innerClass'
  | 'interface'
  | 'mostDerivedClass'
  | 'virtual'
  | 'dataBreakpoint';

export type VariableAttribute =
  | 'static'
  | 'constant'
  | 'readOnly'
  | 'rawString'
  | 'hasObjectId'
  | 'canHaveObjectId'
  | 'hasSideEffects'
  | 'hasDataBreakpoint';

export type VariableVisibility = 'public' | 'private' | 'protected' | 'internal' | 'final';

export interface VariablePresentationHint {
  kind?: VariableKind | undefined;
  attributes?: VariableAttribute[] | undefined;
  visibility?: VariableVisibility | undefined;
}

export interface DebugScopeDetail {
  name: string;
  variablesReference: number;
  expensive: boolean;
  namedVariables?: number | undefined;
  indexedVariables?: number | undefined;
  presentationHint?: ScopePresentationHint | undefined;
  sourcePath?: string | undefined;
  line?: number | undefined;
  column?: number | undefined;
  endLine?: number | undefined;
  endColumn?: number | undefined;
}

export interface DebugVariableDetail {
  name: string;
  value: string;
  type?: string | undefined;
  evaluateName?: string | undefined;
  /** > 0 when the variable has children the adapter can expand. */
  variablesReference: number;
  namedVariables?: number | undefined;
  indexedVariables?: number | undefined;
  memoryReference?: string | undefined;
  presentationHint?: VariablePresentationHint | undefined;
}

export interface DebugVariablesIssue {
  code:
    | 'not-an-array'
    | 'not-an-object'
    | 'missing-name'
    | 'missing-value'
    | 'invalid-variables-reference'
    | 'invalid-count'
    | 'unknown-presentation-hint'
    | 'duplicate-variable'
    | 'too-many-entries'
    | 'invalid-page-size'
    | 'invalid-frame-count';
  message: string;
}

/** One adapter response is capped; paging fetches the rest. */
export const MAX_DEBUG_ENTRIES = 1000;
export const MAX_VARIABLE_PAGE_SIZE = 1000;
export const MAX_SET_VALUE_LENGTH = 10_000;

const SCOPE_HINTS: readonly ScopePresentationHint[] = [
  'arguments',
  'locals',
  'registers',
  'returnValue',
];
const VARIABLE_KINDS: readonly VariableKind[] = [
  'property',
  'method',
  'class',
  'data',
  'event',
  'baseClass',
  'innerClass',
  'interface',
  'mostDerivedClass',
  'virtual',
  'dataBreakpoint',
];
const VARIABLE_ATTRIBUTES: readonly VariableAttribute[] = [
  'static',
  'constant',
  'readOnly',
  'rawString',
  'hasObjectId',
  'canHaveObjectId',
  'hasSideEffects',
  'hasDataBreakpoint',
];
const VARIABLE_VISIBILITIES: readonly VariableVisibility[] = [
  'public',
  'private',
  'protected',
  'internal',
  'final',
];

function isRecord(raw: unknown): raw is Record<string, unknown> {
  return typeof raw === 'object' && raw !== null && !Array.isArray(raw);
}

function nonEmptyString(raw: unknown): string | undefined {
  return typeof raw === 'string' && raw !== '' ? raw : undefined;
}

function childCount(
  raw: unknown,
  field: string,
  name: string,
  issues: DebugVariablesIssue[],
): number | undefined {
  if (raw === undefined) return undefined;
  if (typeof raw !== 'number' || !Number.isSafeInteger(raw) || raw < 0) {
    issues.push({
      code: 'invalid-count',
      message: `"${name}" ${field} must be a non-negative integer, got ${String(raw)}`,
    });
    return undefined;
  }
  return raw;
}

function positivePosition(raw: unknown): number | undefined {
  return typeof raw === 'number' && Number.isSafeInteger(raw) && raw >= 1 ? raw : undefined;
}

function parseVariableHint(
  raw: unknown,
  name: string,
  issues: DebugVariablesIssue[],
): VariablePresentationHint | undefined {
  if (raw === undefined) return undefined;
  if (!isRecord(raw)) {
    issues.push({
      code: 'unknown-presentation-hint',
      message: `"${name}" presentationHint is not an object`,
    });
    return undefined;
  }
  const hint: VariablePresentationHint = {};
  if (raw.kind !== undefined) {
    if (VARIABLE_KINDS.includes(raw.kind as VariableKind)) {
      hint.kind = raw.kind as VariableKind;
    } else {
      issues.push({
        code: 'unknown-presentation-hint',
        message: `"${name}" presentationHint kind is unknown: ${String(raw.kind)}`,
      });
    }
  }
  if (raw.attributes !== undefined) {
    const attributes: VariableAttribute[] = [];
    for (const attribute of Array.isArray(raw.attributes) ? raw.attributes : [raw.attributes]) {
      if (VARIABLE_ATTRIBUTES.includes(attribute as VariableAttribute)) {
        if (!attributes.includes(attribute as VariableAttribute)) {
          attributes.push(attribute as VariableAttribute);
        }
      } else {
        issues.push({
          code: 'unknown-presentation-hint',
          message: `"${name}" presentationHint attribute is unknown: ${String(attribute)}`,
        });
      }
    }
    if (attributes.length > 0) hint.attributes = attributes;
  }
  if (raw.visibility !== undefined) {
    if (VARIABLE_VISIBILITIES.includes(raw.visibility as VariableVisibility)) {
      hint.visibility = raw.visibility as VariableVisibility;
    } else {
      issues.push({
        code: 'unknown-presentation-hint',
        message: `"${name}" presentationHint visibility is unknown: ${String(raw.visibility)}`,
      });
    }
  }
  return Object.keys(hint).length > 0 ? hint : undefined;
}

/** Normalise an adapter `scopes` response body list, fail-closed. */
export function normalizeDebugScopes(raw: unknown): {
  scopes: DebugScopeDetail[];
  issues: DebugVariablesIssue[];
} {
  if (!Array.isArray(raw)) {
    return {
      scopes: [],
      issues: [{ code: 'not-an-array', message: 'scopes payload is not an array' }],
    };
  }
  const issues: DebugVariablesIssue[] = [];
  const scopes: DebugScopeDetail[] = [];
  for (const entry of raw.slice(0, MAX_DEBUG_ENTRIES)) {
    if (!isRecord(entry)) {
      issues.push({ code: 'not-an-object', message: 'scope entry is not an object' });
      continue;
    }
    const name = nonEmptyString(entry.name);
    if (!name) {
      issues.push({ code: 'missing-name', message: 'scope entry has no name' });
      continue;
    }
    const reference = entry.variablesReference;
    if (typeof reference !== 'number' || !Number.isSafeInteger(reference) || reference < 1) {
      issues.push({
        code: 'invalid-variables-reference',
        message: `scope "${name}" variablesReference must be a positive integer, got ${String(reference)}`,
      });
      continue;
    }
    let presentationHint: ScopePresentationHint | undefined;
    if (entry.presentationHint !== undefined) {
      if (SCOPE_HINTS.includes(entry.presentationHint as ScopePresentationHint)) {
        presentationHint = entry.presentationHint as ScopePresentationHint;
      } else {
        issues.push({
          code: 'unknown-presentation-hint',
          message: `scope "${name}" presentationHint is unknown: ${String(entry.presentationHint)}`,
        });
      }
    }
    const sourcePath = isRecord(entry.source) ? nonEmptyString(entry.source.path) : undefined;
    scopes.push({
      name,
      variablesReference: reference,
      expensive: entry.expensive === true,
      namedVariables: childCount(entry.namedVariables, 'namedVariables', name, issues),
      indexedVariables: childCount(entry.indexedVariables, 'indexedVariables', name, issues),
      presentationHint,
      sourcePath,
      line: positivePosition(entry.line),
      column: positivePosition(entry.column),
      endLine: positivePosition(entry.endLine),
      endColumn: positivePosition(entry.endColumn),
    });
  }
  if (raw.length > MAX_DEBUG_ENTRIES) {
    issues.push({
      code: 'too-many-entries',
      message: `scopes payload has ${raw.length} entries, capped at ${MAX_DEBUG_ENTRIES}`,
    });
  }
  return { scopes, issues };
}

/** Normalise an adapter `variables` response body list, fail-closed. */
export function normalizeDebugVariables(raw: unknown): {
  variables: DebugVariableDetail[];
  issues: DebugVariablesIssue[];
} {
  if (!Array.isArray(raw)) {
    return {
      variables: [],
      issues: [{ code: 'not-an-array', message: 'variables payload is not an array' }],
    };
  }
  const issues: DebugVariablesIssue[] = [];
  const variables: DebugVariableDetail[] = [];
  const seen = new Set<string>();
  for (const entry of raw.slice(0, MAX_DEBUG_ENTRIES)) {
    if (!isRecord(entry)) {
      issues.push({ code: 'not-an-object', message: 'variable entry is not an object' });
      continue;
    }
    const name = nonEmptyString(entry.name);
    if (!name) {
      issues.push({ code: 'missing-name', message: 'variable entry has no name' });
      continue;
    }
    if (typeof entry.value !== 'string') {
      issues.push({ code: 'missing-value', message: `variable "${name}" has no string value` });
      continue;
    }
    const reference = entry.variablesReference ?? 0;
    if (typeof reference !== 'number' || !Number.isSafeInteger(reference) || reference < 0) {
      issues.push({
        code: 'invalid-variables-reference',
        message: `variable "${name}" variablesReference must be a non-negative integer, got ${String(reference)}`,
      });
      continue;
    }
    if (seen.has(name)) {
      issues.push({
        code: 'duplicate-variable',
        message: `duplicate variable "${name}" in one container; first kept`,
      });
      continue;
    }
    seen.add(name);
    variables.push({
      name,
      value: entry.value,
      type: nonEmptyString(entry.type),
      evaluateName: nonEmptyString(entry.evaluateName),
      variablesReference: reference,
      namedVariables: childCount(entry.namedVariables, 'namedVariables', name, issues),
      indexedVariables: childCount(entry.indexedVariables, 'indexedVariables', name, issues),
      memoryReference: nonEmptyString(entry.memoryReference),
      presentationHint: parseVariableHint(entry.presentationHint, name, issues),
    });
  }
  if (raw.length > MAX_DEBUG_ENTRIES) {
    issues.push({
      code: 'too-many-entries',
      message: `variables payload has ${raw.length} entries, capped at ${MAX_DEBUG_ENTRIES}`,
    });
  }
  return { variables, issues };
}

export interface DebugScopeRow {
  scope: DebugScopeDetail;
  /** Expensive scopes are fetched only when the user expands them. */
  autoExpand: boolean;
  fetchOnExpand: boolean;
  /** Named + indexed, only when the adapter reported both counts. */
  childCount: number | undefined;
}

/** Scope rows in adapter order; expensive scopes start collapsed. */
export function debugScopeRows(scopes: DebugScopeDetail[]): DebugScopeRow[] {
  return scopes.map((scope) => ({
    scope,
    autoExpand: !scope.expensive,
    fetchOnExpand: scope.expensive,
    childCount:
      scope.namedVariables !== undefined && scope.indexedVariables !== undefined
        ? scope.namedVariables + scope.indexedVariables
        : undefined,
  }));
}

export interface VariableContainer {
  variablesReference: number;
  namedVariables?: number | undefined;
  indexedVariables?: number | undefined;
}

export interface VariablePageRequest {
  variablesReference: number;
  filter?: 'named' | 'indexed' | undefined;
  start: number;
  count: number;
  /** True when the child count is unknown and a full page means more may follow. */
  mayHaveMore: boolean;
}

/**
 * Plan the `variables` requests that load one container's children.
 * A known count becomes exact page chunks; an unknown count becomes
 * one first page the caller continues while pages come back full.
 * Both counts known as zero plans no request at all.
 */
export function variablePageRequests(
  container: VariableContainer,
  pageSize = 100,
): { requests: VariablePageRequest[]; issues: DebugVariablesIssue[] } {
  const issues: DebugVariablesIssue[] = [];
  if (!Number.isSafeInteger(container.variablesReference) || container.variablesReference < 1) {
    issues.push({
      code: 'invalid-variables-reference',
      message: `variablesReference must be a positive integer, got ${container.variablesReference}`,
    });
    return { requests: [], issues };
  }
  if (!Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > MAX_VARIABLE_PAGE_SIZE) {
    issues.push({
      code: 'invalid-page-size',
      message: `pageSize must be an integer in 1..${MAX_VARIABLE_PAGE_SIZE}, got ${pageSize}`,
    });
    return { requests: [], issues };
  }
  for (const [field, count] of [
    ['namedVariables', container.namedVariables],
    ['indexedVariables', container.indexedVariables],
  ] as const) {
    if (count !== undefined && (!Number.isSafeInteger(count) || count < 0)) {
      issues.push({
        code: 'invalid-count',
        message: `${field} must be a non-negative integer, got ${count}`,
      });
      return { requests: [], issues };
    }
  }
  const reference = container.variablesReference;
  if (container.namedVariables === undefined && container.indexedVariables === undefined) {
    return {
      requests: [{ variablesReference: reference, start: 0, count: pageSize, mayHaveMore: true }],
      issues,
    };
  }
  const requests: VariablePageRequest[] = [];
  for (const [filter, count] of [
    ['named', container.namedVariables],
    ['indexed', container.indexedVariables],
  ] as const) {
    if (count === undefined) {
      requests.push({
        variablesReference: reference,
        filter,
        start: 0,
        count: pageSize,
        mayHaveMore: true,
      });
      continue;
    }
    for (let start = 0; start < count; start += pageSize) {
      requests.push({
        variablesReference: reference,
        filter,
        start,
        count: Math.min(pageSize, count - start),
        mayHaveMore: false,
      });
    }
  }
  return { requests, issues };
}

/** Append a fetched page; a name already present is kept once, named. */
export function mergeVariablePage(
  existing: DebugVariableDetail[],
  page: DebugVariableDetail[],
): { variables: DebugVariableDetail[]; duplicateNames: string[] } {
  const seen = new Set(existing.map((variable) => variable.name));
  const variables = [...existing];
  const duplicateNames: string[] = [];
  for (const variable of page) {
    if (seen.has(variable.name)) {
      duplicateNames.push(variable.name);
      continue;
    }
    seen.add(variable.name);
    variables.push(variable);
  }
  return { variables, duplicateNames };
}

export interface VariableDiffRow {
  name: string;
  status: 'unchanged' | 'changed' | 'added' | 'removed';
  previousValue?: string | undefined;
  value?: string | undefined;
}

/**
 * Diff two snapshots of one container for the changed-value
 * highlight: next order first, removed names last in previous order.
 * A type change counts as changed even when the value text matches.
 */
export function diffDebugVariables(
  previous: DebugVariableDetail[],
  next: DebugVariableDetail[],
): VariableDiffRow[] {
  const before = new Map(previous.map((variable) => [variable.name, variable]));
  const rows: VariableDiffRow[] = next.map((variable) => {
    const old = before.get(variable.name);
    if (!old) return { name: variable.name, status: 'added', value: variable.value };
    const changed = old.value !== variable.value || old.type !== variable.type;
    return {
      name: variable.name,
      status: changed ? 'changed' : 'unchanged',
      previousValue: old.value,
      value: variable.value,
    };
  });
  const nextNames = new Set(next.map((variable) => variable.name));
  for (const variable of previous) {
    if (!nextNames.has(variable.name)) {
      rows.push({ name: variable.name, status: 'removed', previousValue: variable.value });
    }
  }
  return rows;
}

export interface DebugVariableCapabilities {
  supportsSetVariable?: boolean | undefined;
  supportsSetExpression?: boolean | undefined;
  supportsReadMemory?: boolean | undefined;
  supportsDataBreakpoints?: boolean | undefined;
  supportsRestartFrame?: boolean | undefined;
}

export type VariableActionId =
  | 'setValue'
  | 'copyValue'
  | 'copyAsExpression'
  | 'addToWatch'
  | 'viewMemory'
  | 'breakOnValueChange';

export type VariableActionRefusal =
  | 'set-variable-unsupported'
  | 'read-only'
  | 'missing-container'
  | 'no-evaluate-name'
  | 'no-memory-reference'
  | 'read-memory-unsupported'
  | 'no-data-breakpoint'
  | 'data-breakpoints-unsupported';

export interface VariableAction {
  id: VariableActionId;
  enabled: boolean;
  reason?: VariableActionRefusal | undefined;
}

function isReadOnly(variable: DebugVariableDetail): boolean {
  const attributes = variable.presentationHint?.attributes ?? [];
  return attributes.includes('readOnly') || attributes.includes('constant');
}

/**
 * Which Variables-view actions one variable offers. `containerReference`
 * is the variablesReference the variable was fetched under, needed by
 * `setVariable`; `setExpression` instead needs an evaluateName.
 */
export function debugVariableActions(
  variable: DebugVariableDetail,
  capabilities: DebugVariableCapabilities,
  containerReference?: number,
): VariableAction[] {
  const setValue: VariableAction = (() => {
    if (!capabilities.supportsSetVariable && !capabilities.supportsSetExpression) {
      return { id: 'setValue', enabled: false, reason: 'set-variable-unsupported' };
    }
    if (isReadOnly(variable)) return { id: 'setValue', enabled: false, reason: 'read-only' };
    const viaVariable =
      capabilities.supportsSetVariable === true &&
      containerReference !== undefined &&
      Number.isSafeInteger(containerReference) &&
      containerReference >= 1;
    const viaExpression =
      capabilities.supportsSetExpression === true && variable.evaluateName !== undefined;
    if (viaVariable || viaExpression) return { id: 'setValue', enabled: true };
    return {
      id: 'setValue',
      enabled: false,
      reason: capabilities.supportsSetVariable ? 'missing-container' : 'no-evaluate-name',
    };
  })();
  const expressionAction = (id: 'copyAsExpression' | 'addToWatch'): VariableAction =>
    variable.evaluateName
      ? { id, enabled: true }
      : { id, enabled: false, reason: 'no-evaluate-name' };
  return [
    setValue,
    { id: 'copyValue', enabled: true },
    expressionAction('copyAsExpression'),
    expressionAction('addToWatch'),
    !variable.memoryReference
      ? { id: 'viewMemory', enabled: false, reason: 'no-memory-reference' }
      : capabilities.supportsReadMemory
        ? { id: 'viewMemory', enabled: true }
        : { id: 'viewMemory', enabled: false, reason: 'read-memory-unsupported' },
    !(variable.presentationHint?.attributes ?? []).includes('hasDataBreakpoint')
      ? { id: 'breakOnValueChange', enabled: false, reason: 'no-data-breakpoint' }
      : capabilities.supportsDataBreakpoints
        ? { id: 'breakOnValueChange', enabled: true }
        : { id: 'breakOnValueChange', enabled: false, reason: 'data-breakpoints-unsupported' },
  ];
}

export type SetVariablePlan =
  | {
      ok: true;
      command: 'setVariable';
      arguments: { variablesReference: number; name: string; value: string };
    }
  | {
      ok: true;
      command: 'setExpression';
      arguments: { expression: string; value: string; frameId?: number | undefined };
    }
  | {
      ok: false;
      reason: VariableActionRefusal | 'empty-value' | 'value-too-long';
      message: string;
    };

/**
 * Build the set-value request for one variable, preferring
 * `setVariable` (container + name) and falling back to
 * `setExpression` (evaluateName) exactly when the adapter and the
 * variable allow it; every other path refuses by name.
 */
export function planSetVariable(
  variable: DebugVariableDetail,
  newValue: string,
  capabilities: DebugVariableCapabilities,
  options: { containerReference?: number | undefined; frameId?: number | undefined } = {},
): SetVariablePlan {
  if (newValue.trim() === '') {
    return { ok: false, reason: 'empty-value', message: 'new value must not be empty' };
  }
  if (newValue.length > MAX_SET_VALUE_LENGTH) {
    return {
      ok: false,
      reason: 'value-too-long',
      message: `new value exceeds ${MAX_SET_VALUE_LENGTH} characters`,
    };
  }
  const action = debugVariableActions(variable, capabilities, options.containerReference).find(
    (entry) => entry.id === 'setValue',
  );
  if (!action?.enabled) {
    const reason = action?.reason ?? 'set-variable-unsupported';
    return { ok: false, reason, message: `cannot set "${variable.name}": ${reason}` };
  }
  if (
    capabilities.supportsSetVariable &&
    options.containerReference !== undefined &&
    options.containerReference >= 1
  ) {
    return {
      ok: true,
      command: 'setVariable',
      arguments: {
        variablesReference: options.containerReference,
        name: variable.name,
        value: newValue,
      },
    };
  }
  return {
    ok: true,
    command: 'setExpression',
    arguments: {
      expression: variable.evaluateName as string,
      value: newValue,
      frameId: options.frameId,
    },
  };
}

export interface StackTracePagePlan {
  /** Next `startFrame` to request, null when nothing more to load. */
  nextStartFrame: number | null;
  levels: number;
  hasMore: boolean;
  issues: DebugVariablesIssue[];
}

/**
 * Plan the next Call Stack page. With `totalFrames` known the plan
 * is exact; without it a short last page ends the stack and a full
 * page means one more request decides.
 */
export function stackTracePagePlan(input: {
  loadedFrames: number;
  lastPageSize: number;
  totalFrames?: number | undefined;
  pageSize?: number | undefined;
}): StackTracePagePlan {
  const pageSize = input.pageSize ?? 20;
  const issues: DebugVariablesIssue[] = [];
  for (const [field, value] of [
    ['loadedFrames', input.loadedFrames],
    ['lastPageSize', input.lastPageSize],
    ['totalFrames', input.totalFrames],
    ['pageSize', pageSize],
  ] as const) {
    const floor = field === 'pageSize' ? 1 : 0;
    if (value !== undefined && (!Number.isSafeInteger(value) || value < floor)) {
      issues.push({
        code: 'invalid-frame-count',
        message: `${field} must be an integer >= ${floor}, got ${value}`,
      });
    }
  }
  if (issues.length > 0) return { nextStartFrame: null, levels: 0, hasMore: false, issues };
  const hasMore =
    input.totalFrames !== undefined
      ? input.loadedFrames < input.totalFrames
      : input.lastPageSize >= pageSize;
  if (!hasMore) return { nextStartFrame: null, levels: 0, hasMore: false, issues };
  const remaining =
    input.totalFrames !== undefined ? input.totalFrames - input.loadedFrames : pageSize;
  return {
    nextStartFrame: input.loadedFrames,
    levels: Math.min(pageSize, remaining),
    hasMore: true,
    issues,
  };
}

export interface DebugFramePresentation {
  /** Label frames are separators; subtle frames render de-emphasised. */
  selectable: boolean;
  deemphasized: boolean;
  restartable: boolean;
  locationLabel: string;
}

/** Call Stack row presentation for one frame. */
export function debugFramePresentation(
  frame: {
    name: string;
    sourcePath?: string | undefined;
    line: number;
    column: number;
    presentationHint?: 'normal' | 'label' | 'subtle' | undefined;
    canRestart?: boolean | undefined;
  },
  capabilities: DebugVariableCapabilities,
): DebugFramePresentation {
  return {
    selectable: frame.presentationHint !== 'label',
    deemphasized: frame.presentationHint === 'label' || frame.presentationHint === 'subtle',
    restartable: frame.canRestart === true && capabilities.supportsRestartFrame === true,
    locationLabel: frame.sourcePath
      ? `${frame.sourcePath}:${frame.line}:${frame.column}`
      : frame.name,
  };
}
