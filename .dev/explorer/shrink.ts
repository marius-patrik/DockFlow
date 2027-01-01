/**
 * Explorer shrinking (issue #1735, unit 4/4): reduce a failing replay —
 * action path plus data/settings — to a 1-minimal case that still
 * reproduces the SAME oracle fingerprint.
 *
 * Method: classic ddmin (Zeller) over the action path, then reduction
 * passes over settings/data records, lists, strings and numbers, iterated
 * to a fixpoint, then an explicit 1-minimality proof pass that tries
 * removing every remaining action (and record key) one at a time. The
 * proof is reported, never assumed: if the test budget runs out first,
 * `provenOneMinimal` is false and the caller must say so.
 *
 * Fail-closed: the original case must reproduce before shrinking starts —
 * shrinking a non-reproducing case would manufacture a "minimal" case for
 * a bug that may not exist. Every candidate is judged by the caller's
 * predicate, which must require the target fingerprint (see
 * `fingerprintPredicate`), so a candidate that trades the bug for a
 * different one is rejected.
 */

export type ShrinkPredicate<T> = (candidate: T) => boolean | Promise<boolean>;

export interface ShrinkOptions<T> {
  /** Hard cap on predicate evaluations (replays are expensive). Default 500. */
  maxTests?: number;
  /** Cache key for a candidate; defaults to JSON.stringify. */
  keyOf?: (candidate: T) => string;
}

export interface ShrinkResult<T> {
  minimal: T;
  originalLength: number;
  minimalLength: number;
  /** Predicate evaluations actually run (cache hits excluded). */
  testsRun: number;
  cacheHits: number;
  /**
   * True only when the final proof pass verified that removing any single
   * remaining element stops reproduction. False when the budget ran out —
   * the result is then "smaller", not "minimal", and must be named so.
   */
  provenOneMinimal: boolean;
  budgetExhausted: boolean;
}

class Budget<C> {
  testsRun = 0;
  cacheHits = 0;
  exhausted = false;
  private cache = new Map<string, boolean>();

  constructor(
    private maxTests: number,
    private keyOf: (candidate: C) => string,
  ) {}

  async test(candidate: C, predicate: ShrinkPredicate<C>): Promise<boolean> {
    const key = this.keyOf(candidate);
    const cached = this.cache.get(key);
    if (cached !== undefined) {
      this.cacheHits++;
      return cached;
    }
    if (this.testsRun >= this.maxTests) {
      this.exhausted = true;
      return false;
    }
    this.testsRun++;
    const result = await predicate(candidate);
    this.cache.set(key, result);
    return result;
  }
}

function defaultKey(candidate: unknown): string {
  return JSON.stringify(candidate) ?? String(candidate);
}

/**
 * ddmin over a list. `test` must return true exactly when the candidate
 * still reproduces the target fingerprint. Deterministic: chunk order and
 * granularity schedule are fixed, so the same input shrinks identically.
 */
export async function shrinkList<T>(
  items: readonly T[],
  test: ShrinkPredicate<T[]>,
  options: ShrinkOptions<T[]> = {},
): Promise<ShrinkResult<T[]>> {
  const budget = new Budget(options.maxTests ?? 500, options.keyOf ?? defaultKey);
  const original = [...items];
  if (!(await budget.test(original, test)))
    throw new Error(
      'shrink: original case does not reproduce the target fingerprint; refusing to shrink',
    );

  let current = original;
  // ddmin: try removing chunks at increasing granularity. Removing a chunk
  // that keeps reproduction restarts at coarse granularity on the smaller
  // list; a full pass with no removal at granularity == length means every
  // single element was tried (the proof pass below re-verifies explicitly,
  // because budget exhaustion can cut ddmin short).
  let granularity = 2;
  while (current.length >= 2 && !budget.exhausted) {
    const chunkSize = Math.ceil(current.length / granularity);
    let reduced = false;
    for (let start = 0; start < current.length && !budget.exhausted; start += chunkSize) {
      const candidate = [...current.slice(0, start), ...current.slice(start + chunkSize)];
      if (candidate.length === current.length) continue;
      if (await budget.test(candidate, test)) {
        current = candidate;
        granularity = Math.max(granularity - 1, 2);
        reduced = true;
        break;
      }
    }
    if (!reduced) {
      if (granularity >= current.length) break;
      granularity = Math.min(granularity * 2, current.length);
    }
  }

  // Explicit 1-minimality proof: removing any single remaining element must
  // stop reproduction. If one removal still reproduces (possible when the
  // budget cut ddmin short, or the predicate is non-monotonic), take it and
  // restart the proof on the smaller list.
  let proven = false;
  proof: while (!budget.exhausted) {
    for (let i = 0; i < current.length; i++) {
      const candidate = [...current.slice(0, i), ...current.slice(i + 1)];
      if (await budget.test(candidate, test)) {
        current = candidate;
        continue proof;
      }
      if (budget.exhausted) break proof;
    }
    proven = true;
    break;
  }

  return {
    minimal: current,
    originalLength: original.length,
    minimalLength: current.length,
    testsRun: budget.testsRun,
    cacheHits: budget.cacheHits,
    provenOneMinimal: proven,
    budgetExhausted: budget.exhausted,
  };
}

/**
 * Build the shrink predicate from a replay function: a candidate counts
 * only when replaying it produces a finding with the target fingerprint.
 * Other findings (different bugs) do not count.
 */
export function fingerprintPredicate<C>(
  replay: (
    candidate: C,
  ) => Promise<readonly { fingerprint: string }[]> | readonly { fingerprint: string }[],
  targetFingerprint: string,
): ShrinkPredicate<C> {
  return async (candidate) => {
    const findings = await replay(candidate);
    return findings.some((finding) => finding.fingerprint === targetFingerprint);
  };
}

export interface ExplorerCase<A, D, S> {
  actions: A[];
  /** Generated data (records/files) the case starts from. */
  data: D;
  /** Non-default settings the case starts from. */
  settings: S;
}

export interface CaseReductionHooks {
  /**
   * Simpler candidates for one settings value, simplest first (e.g. the
   * schema default, then boundary values). The first candidate that still
   * reproduces wins. Removing the key entirely (back to default) is always
   * tried before these.
   */
  simplifySetting?: (key: string, value: unknown) => unknown[];
  /**
   * Simpler candidates for one data value, simplest first (empty string,
   * 0, empty list...). Removing the key / list element is always tried
   * before these.
   */
  simplifyDataValue?: (key: string, value: unknown) => unknown[];
}

export interface CaseShrinkResult<A, D, S> {
  minimal: ExplorerCase<A, D, S>;
  testsRun: number;
  cacheHits: number;
  provenOneMinimal: boolean;
  budgetExhausted: boolean;
  /** Human-readable log of each accepted reduction, in order. */
  reductions: string[];
}

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Built-in simplest-first candidates for a scalar/list value. */
export function defaultSimplifications(value: unknown): unknown[] {
  if (typeof value === 'string') {
    if (value.length === 0) return [];
    const candidates: unknown[] = ['', value.slice(0, Math.ceil(value.length / 2)), 'a'];
    return [...new Set(candidates)].filter((c) => c !== value);
  }
  if (typeof value === 'number') {
    if (value === 0) return [];
    return [...new Set([0, Math.trunc(value / 2), Math.sign(value)])].filter((c) => c !== value);
  }
  if (typeof value === 'boolean') return value ? [false] : [];
  if (Array.isArray(value)) return value.length > 0 ? [[]] : [];
  return [];
}

/**
 * Shrink a whole explorer case: ddmin the action path, then reduce
 * settings and data (record keys removed, values simplified, lists
 * ddmin'd), iterating until a full round accepts nothing. A final proof
 * pass re-checks every single action removal and every remaining
 * settings/data key removal against the final case.
 *
 * Data/settings are reduced structurally when they are records/lists;
 * other shapes are left to the hooks' value candidates at the top level
 * (record values). The predicate judges the whole case, so interactions
 * (this setting only matters with that action) are handled by iteration.
 */
export async function shrinkCase<A, D, S>(
  explorerCase: ExplorerCase<A, D, S>,
  test: ShrinkPredicate<ExplorerCase<A, D, S>>,
  options: ShrinkOptions<ExplorerCase<A, D, S>> & { hooks?: CaseReductionHooks } = {},
): Promise<CaseShrinkResult<A, D, S>> {
  const budget = new Budget(options.maxTests ?? 1000, options.keyOf ?? defaultKey);
  const reductions: string[] = [];
  let current: ExplorerCase<A, D, S> = {
    actions: [...explorerCase.actions],
    data: explorerCase.data,
    settings: explorerCase.settings,
  };
  if (!(await budget.test(current, test)))
    throw new Error(
      'shrink: original case does not reproduce the target fingerprint; refusing to shrink',
    );

  const tryCase = async (candidate: ExplorerCase<A, D, S>, label: string): Promise<boolean> => {
    if (budget.exhausted) return false;
    if (await budget.test(candidate, test)) {
      current = candidate;
      reductions.push(label);
      return true;
    }
    return false;
  };

  // Reduce one record field (settings or data): key removal first, then
  // hook candidates, then built-in simplifications. Returns true on change.
  const reduceRecordField = async (field: 'settings' | 'data', key: string): Promise<boolean> => {
    const record = current[field];
    if (!isRecord(record) || !(key in record)) return false;
    const without: UnknownRecord = { ...record };
    delete without[key];
    if (await tryCase({ ...current, [field]: without }, `${field}: remove "${key}"`)) return true;
    const simplify =
      field === 'settings' ? options.hooks?.simplifySetting : options.hooks?.simplifyDataValue;
    const candidates = [
      ...(simplify?.(key, record[key]) ?? []),
      ...defaultSimplifications(record[key]),
    ];
    for (const value of candidates) {
      if (JSON.stringify(value) === JSON.stringify(record[key])) continue;
      if (
        await tryCase(
          { ...current, [field]: { ...record, [key]: value } },
          `${field}: simplify "${key}" to ${JSON.stringify(value)}`,
        )
      )
        return true;
    }
    // List values get full ddmin, not just emptying.
    const value = record[key];
    if (Array.isArray(value) && value.length > 1) {
      const shrunk = await shrinkList(
        value,
        async (candidate) => {
          const whole = { ...current, [field]: { ...record, [key]: candidate } };
          return budget.test(whole, test);
        },
        { maxTests: Number.MAX_SAFE_INTEGER },
      ).catch(() => null);
      if (shrunk && shrunk.minimal.length < value.length) {
        current = { ...current, [field]: { ...record, [key]: shrunk.minimal } };
        reductions.push(`${field}: ddmin "${key}" ${value.length} -> ${shrunk.minimal.length}`);
        return true;
      }
    }
    return false;
  };

  let changedInRound = true;
  while (changedInRound && !budget.exhausted) {
    changedInRound = false;

    // 1. Action path ddmin against the current data/settings.
    if (current.actions.length > 0) {
      const before = current.actions.length;
      const snapshot = current;
      const shrunk = await shrinkList(
        snapshot.actions,
        (candidate) => budget.test({ ...snapshot, actions: candidate }, test),
        { maxTests: Number.MAX_SAFE_INTEGER },
      );
      if (shrunk.minimal.length < before) {
        current = { ...current, actions: shrunk.minimal };
        reductions.push(`actions: ddmin ${before} -> ${shrunk.minimal.length}`);
        changedInRound = true;
      }
    }

    // 2. Settings, then data: one field at a time, deterministic key order.
    for (const field of ['settings', 'data'] as const) {
      const record = current[field];
      if (!isRecord(record)) continue;
      for (const key of Object.keys(record).sort()) {
        if (await reduceRecordField(field, key)) changedInRound = true;
        if (budget.exhausted) break;
      }
    }
  }

  const proven = await proveCaseOneMinimal(current, budget, test);

  return {
    minimal: current,
    testsRun: budget.testsRun,
    cacheHits: budget.cacheHits,
    provenOneMinimal: proven,
    budgetExhausted: budget.exhausted,
    reductions,
  };
}

/**
 * Final 1-minimality proof over the whole case: every single action
 * removal and every remaining settings/data key removal must stop
 * reproduction. (Value simplification is greedy, not proven minimal — the
 * proof covers removals, which is what 1-minimal means here.)
 */
async function proveCaseOneMinimal<A, D, S>(
  current: ExplorerCase<A, D, S>,
  budget: Budget<ExplorerCase<A, D, S>>,
  test: ShrinkPredicate<ExplorerCase<A, D, S>>,
): Promise<boolean> {
  if (budget.exhausted) return false;
  for (let i = 0; i < current.actions.length; i++) {
    const candidate = {
      ...current,
      actions: [...current.actions.slice(0, i), ...current.actions.slice(i + 1)],
    };
    if (await budget.test(candidate, test)) return false;
  }
  for (const field of ['settings', 'data'] as const) {
    const record = current[field];
    if (!isRecord(record)) continue;
    for (const key of Object.keys(record)) {
      const without: UnknownRecord = { ...record };
      delete without[key];
      if (await budget.test({ ...current, [field]: without }, test)) return false;
    }
  }
  return !budget.exhausted;
}
