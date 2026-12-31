/**
 * When-clauses over context keys, and brute-force satisfiability.
 *
 * A registry entry (command, keybinding, menu item, ...) is reachable only
 * if its when-clause can hold in some abstract state. `checkSatisfiable`
 * decides that by exhaustive enumeration over the referenced context keys:
 * either a satisfying assignment (witness), a proof that none exists
 * (every assignment checked, count reported), or an explicit `unknown`
 * when the assignment space exceeds the caller's budget. `unknown` is
 * never reported as unreachable: proven-unreachable requires the full
 * enumeration to have run.
 *
 * Candidate values per key: if the caller supplies an exhaustive domain
 * for the key, exactly those values are enumerated. Otherwise the
 * candidates are the equivalence classes this clause language can
 * distinguish: every constant the clause compares the key against, a
 * truthy value equal to none of them, `false`, `null`, and absence.
 * That covers every distinguishable case for truthiness + equality
 * tests, so an unsatisfiable verdict without domains is still a proof.
 */
import type { ContextValue } from './state';

export type WhenClause =
  | { readonly kind: 'always' }
  | { readonly kind: 'key'; readonly key: string; readonly equals?: ContextValue }
  | { readonly kind: 'all'; readonly clauses: readonly WhenClause[] }
  | { readonly kind: 'any'; readonly clauses: readonly WhenClause[] }
  | { readonly kind: 'not'; readonly clause: WhenClause };

/** Exhaustive possible values per context key, as declared by a registry. */
export type ContextDomains = Readonly<Record<string, readonly ContextValue[]>>;

export type Satisfiability =
  | {
      readonly status: 'satisfiable';
      readonly witness: Readonly<Record<string, ContextValue>>;
      readonly assignmentsChecked: number;
    }
  | {
      readonly status: 'unsatisfiable';
      readonly keys: readonly string[];
      readonly assignmentsChecked: number;
    }
  | {
      readonly status: 'unknown';
      readonly keys: readonly string[];
      readonly assignmentsRequired: number;
      readonly budget: number;
    };

/** Evaluate a when-clause against a state's context keys. */
export function evaluateWhen(
  clause: WhenClause,
  contextKeys: Readonly<Record<string, ContextValue>>,
): boolean {
  switch (clause.kind) {
    case 'always':
      return true;
    case 'key': {
      const value = contextKeys[clause.key];
      if ('equals' in clause && clause.equals !== undefined) return value === clause.equals;
      return (
        value !== undefined && value !== null && value !== false && value !== '' && value !== 0
      );
    }
    case 'all':
      return clause.clauses.every((child) => evaluateWhen(child, contextKeys));
    case 'any':
      return clause.clauses.some((child) => evaluateWhen(child, contextKeys));
    case 'not':
      return !evaluateWhen(clause.clause, contextKeys);
  }
}

/** Context keys a clause references, sorted and deduplicated. */
export function referencedKeys(clause: WhenClause): string[] {
  const keys = new Set<string>();
  const visit = (node: WhenClause): void => {
    switch (node.kind) {
      case 'always':
        return;
      case 'key':
        keys.add(node.key);
        return;
      case 'all':
      case 'any':
        for (const child of node.clauses) visit(child);
        return;
      case 'not':
        visit(node.clause);
        return;
    }
  };
  visit(clause);
  return [...keys].sort();
}

/** Constants the clause compares `key` against, in first-seen order. */
function comparedConstants(clause: WhenClause, key: string): ContextValue[] {
  const constants: ContextValue[] = [];
  const visit = (node: WhenClause): void => {
    switch (node.kind) {
      case 'always':
        return;
      case 'key':
        if (node.key === key && 'equals' in node && node.equals !== undefined) {
          if (!constants.some((existing) => existing === node.equals)) {
            constants.push(node.equals);
          }
        }
        return;
      case 'all':
      case 'any':
        for (const child of node.clauses) visit(child);
        return;
      case 'not':
        visit(node.clause);
        return;
    }
  };
  visit(clause);
  return constants;
}

/** `undefined` in a candidate list means "key absent from the state". */
type Candidate = ContextValue | undefined;

function candidatesFor(
  clause: WhenClause,
  key: string,
  domains: ContextDomains | undefined,
): Candidate[] {
  const domain = domains?.[key];
  if (domain !== undefined) {
    if (domain.length === 0) {
      throw new Error(`when-clause: declared domain for "${key}" is empty`);
    }
    return [...new Set(domain)];
  }
  const constants = comparedConstants(clause, key);
  let sentinel = '\u0000other';
  while (constants.some((constant) => constant === sentinel)) sentinel += '\u0000';
  const candidates: Candidate[] = [...constants, sentinel, true, false, null, undefined];
  return candidates.filter((candidate, index) => candidates.indexOf(candidate) === index);
}

export interface SatisfiabilityOptions {
  readonly domains?: ContextDomains;
  /** Maximum assignments to enumerate before returning `unknown`. */
  readonly budget?: number;
}

export const DEFAULT_SATISFIABILITY_BUDGET = 65_536;

/**
 * Decide a when-clause by brute force over its referenced context keys.
 * Enumeration order is deterministic: keys sorted, candidates in declared
 * or derived order, last key varying fastest.
 */
export function checkSatisfiable(
  clause: WhenClause,
  options: SatisfiabilityOptions = {},
): Satisfiability {
  const budget = options.budget ?? DEFAULT_SATISFIABILITY_BUDGET;
  if (!Number.isInteger(budget) || budget <= 0) {
    throw new Error(`when-clause: budget must be a positive integer, got ${budget}`);
  }
  const keys = referencedKeys(clause);
  const candidateLists = keys.map((key) => candidatesFor(clause, key, options.domains));
  const assignmentsRequired = candidateLists.reduce((total, list) => total * list.length, 1);
  if (assignmentsRequired > budget) {
    return { status: 'unknown', keys, assignmentsRequired, budget };
  }
  const assignment: Record<string, ContextValue> = {};
  let assignmentsChecked = 0;
  const search = (depth: number): boolean => {
    if (depth === keys.length) {
      assignmentsChecked += 1;
      return evaluateWhen(clause, assignment);
    }
    const key = keys[depth] as string;
    for (const candidate of candidateLists[depth] as Candidate[]) {
      if (candidate === undefined) delete assignment[key];
      else assignment[key] = candidate;
      if (search(depth + 1)) return true;
    }
    delete assignment[key];
    return false;
  };
  if (search(0)) {
    return { status: 'satisfiable', witness: { ...assignment }, assignmentsChecked };
  }
  return { status: 'unsatisfiable', keys, assignmentsChecked };
}
