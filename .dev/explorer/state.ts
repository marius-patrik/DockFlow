/**
 * Abstract state for the exhaustive client explorer (issue #1735, unit 1/4).
 *
 * Pure and deterministic: no I/O, no clocks, no randomness. Two concrete
 * client states that agree on every field of this tuple are the same
 * abstract state; anything not in the tuple (free-text contents, timestamps,
 * pixel positions) is deliberately abstracted away by the caller, who maps
 * concrete observations into equivalence classes (`dataClass`,
 * `settingsClass`, viewport size) before handing states to the explorer.
 *
 * Canonicalisation rules (the identity contract):
 * - `contextKeys` is a finite map; entry order is irrelevant.
 * - `selection` is a set of selected ids; order and duplicates are
 *   irrelevant.
 * - `dialogStack` is a stack; order matters (top of stack last) and
 *   duplicates are kept.
 * - Every other field is compared exactly.
 *
 * Identity is the canonical serialisation, never the hash: the hash is a
 * short fingerprint for certificates and logs, and a hash collision must
 * not merge two distinct abstract states.
 */

/** A context-key value: the only shapes a when-clause may test. */
export type ContextValue = string | number | boolean | null;

/** Viewport size in CSS pixels; callers bucket concrete sizes if wanted. */
export interface Viewport {
  readonly width: number;
  readonly height: number;
}

/** The abstract state tuple the explorer proves frontier-empty over. */
export interface AbstractState {
  readonly panel: string;
  readonly profile: string;
  readonly contextKeys: Readonly<Record<string, ContextValue>>;
  readonly dialogStack: readonly string[];
  readonly focus: string | null;
  readonly selection: readonly string[];
  readonly dataClass: string;
  readonly settingsClass: string;
  readonly viewport: Viewport;
}

function requireName(field: string, value: string): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`abstract state: ${field} must be a non-empty string`);
  }
  return value;
}

function requireContextValue(key: string, value: ContextValue): ContextValue {
  if (
    value !== null &&
    typeof value !== 'string' &&
    typeof value !== 'boolean' &&
    !(typeof value === 'number' && Number.isFinite(value))
  ) {
    throw new Error(`abstract state: context key "${key}" has a non-finite or unsupported value`);
  }
  // -0 and 0 are the same abstract value; JSON would print both as 0 anyway.
  return value === 0 ? 0 : value;
}

function requireViewport(viewport: Viewport): Viewport {
  for (const [field, value] of [
    ['viewport.width', viewport.width],
    ['viewport.height', viewport.height],
  ] as const) {
    if (!Number.isInteger(value) || value <= 0) {
      throw new Error(`abstract state: ${field} must be a positive integer, got ${value}`);
    }
  }
  return { width: viewport.width, height: viewport.height };
}

/**
 * Normalise a state into canonical form: context keys sorted by name,
 * selection sorted and deduplicated, every field validated. Idempotent.
 * Throws (fail-closed) on malformed input rather than guessing.
 */
export function canonicalState(state: AbstractState): AbstractState {
  const contextKeys: Record<string, ContextValue> = {};
  for (const key of Object.keys(state.contextKeys).sort()) {
    requireName('context key name', key);
    const value = state.contextKeys[key];
    if (value === undefined) {
      throw new Error(`abstract state: context key "${key}" is present but undefined`);
    }
    contextKeys[key] = requireContextValue(key, value);
  }
  return {
    panel: requireName('panel', state.panel),
    profile: requireName('profile', state.profile),
    contextKeys,
    dialogStack: state.dialogStack.map((entry) => requireName('dialogStack entry', entry)),
    focus: state.focus === null ? null : requireName('focus', state.focus),
    selection: [...new Set(state.selection.map((id) => requireName('selection id', id)))].sort(),
    dataClass: requireName('dataClass', state.dataClass),
    settingsClass: requireName('settingsClass', state.settingsClass),
    viewport: requireViewport(state.viewport),
  };
}

/**
 * Canonical serialisation: a versioned JSON tuple in fixed field order.
 * Equal abstract states serialise identically regardless of how the caller
 * ordered context keys or selection; distinct states serialise distinctly.
 */
export function serializeState(state: AbstractState): string {
  const canonical = canonicalState(state);
  const tuple = [
    canonical.panel,
    canonical.profile,
    Object.entries(canonical.contextKeys),
    canonical.dialogStack,
    canonical.focus,
    canonical.selection,
    canonical.dataClass,
    canonical.settingsClass,
    [canonical.viewport.width, canonical.viewport.height],
  ];
  return `explorer-state/v1:${JSON.stringify(tuple)}`;
}

/** FNV-1a 64-bit over the UTF-8 bytes of `text`, as 16 lowercase hex digits. */
export function fnv1a64Hex(text: string): string {
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const mask = 0xffffffffffffffffn;
  for (const byte of new TextEncoder().encode(text)) {
    hash ^= BigInt(byte);
    hash = (hash * prime) & mask;
  }
  return hash.toString(16).padStart(16, '0');
}

/** Short deterministic fingerprint of an abstract state (not its identity). */
export function hashState(state: AbstractState): string {
  return fnv1a64Hex(serializeState(state));
}

/** Abstract-state equality: canonical serialisations match. */
export function statesEqual(a: AbstractState, b: AbstractState): boolean {
  return serializeState(a) === serializeState(b);
}
