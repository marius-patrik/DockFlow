/**
 * Registry accounting for the exhaustive explorer (issue #1735, unit 1/4).
 *
 * Every canonical registry entry (panel, command, keybinding, setting,
 * ...) ends an exploration in exactly one of three buckets:
 * - exercised: an explored transition carried its registry id;
 * - proven-unreachable: never exercised, and its when-clause is
 *   unsatisfiable by exhaustive enumeration over the context keys
 *   (see `when.ts`) — a defect to report item by item, never auto-delete;
 * - unreached: never exercised and not proven unreachable. The satisfying
 *   witness (or the `unknown` budget verdict) is attached so the next
 *   exploration knows what to aim at. Unreached is a failure of the
 *   exploration, not of the entry.
 *
 * Separately, controls observed in the live client that map to no
 * registry entry are unregistered-control findings: the action space is
 * derived from the registries, so a control outside them is a hole in
 * the proof, reported by name.
 */
import {
  type ContextDomains,
  checkSatisfiable,
  type Satisfiability,
  type WhenClause,
} from './when';

/** One canonical registry entry the explorer must account for. */
export interface RegistryEntry {
  readonly id: string;
  /** Registry the entry came from, e.g. 'panel', 'command', 'keybinding'. */
  readonly kind: string;
  /** When-clause gating reachability; absent means always reachable. */
  readonly when?: WhenClause;
  /** Exhaustive context-key domains declared by the owning registry. */
  readonly contextDomains?: ContextDomains;
}

export interface ProvenUnreachable {
  readonly id: string;
  readonly kind: string;
  readonly proof: {
    readonly keys: readonly string[];
    readonly assignmentsChecked: number;
  };
}

export interface Unreached {
  readonly id: string;
  readonly kind: string;
  /** Why it is not proven unreachable: a witness, or a budget `unknown`. */
  readonly satisfiability: Satisfiability;
}

export interface RegistryAccounting {
  /** Exercised entry ids, sorted. */
  readonly exercised: readonly string[];
  readonly provenUnreachable: readonly ProvenUnreachable[];
  readonly unreached: readonly Unreached[];
  /**
   * Registry ids exercised by transitions but absent from the registry:
   * the provider acted outside the canonical action space.
   */
  readonly exercisedUnregistered: readonly string[];
}

export interface AccountingOptions {
  /** Brute-force budget per entry when deciding reachability. */
  readonly satisfiabilityBudget?: number;
}

/**
 * Classify every registry entry against the registry ids an exploration
 * exercised. Throws (fail-closed) on duplicate or malformed entry ids:
 * accounting over a registry with duplicate ids proves nothing.
 */
export function accountRegistry(
  entries: Iterable<RegistryEntry>,
  exercisedRegistryIds: Iterable<string>,
  options: AccountingOptions = {},
): RegistryAccounting {
  const byId = new Map<string, RegistryEntry>();
  for (const entry of entries) {
    if (typeof entry.id !== 'string' || entry.id.length === 0) {
      throw new Error('registry accounting: entry id must be a non-empty string');
    }
    if (byId.has(entry.id)) {
      throw new Error(`registry accounting: duplicate registry entry id "${entry.id}"`);
    }
    byId.set(entry.id, entry);
  }
  const exercisedSet = new Set(exercisedRegistryIds);

  const exercised: string[] = [];
  const provenUnreachable: ProvenUnreachable[] = [];
  const unreached: Unreached[] = [];
  for (const id of [...byId.keys()].sort()) {
    const entry = byId.get(id) as RegistryEntry;
    if (exercisedSet.has(id)) {
      exercised.push(id);
      continue;
    }
    const satisfiability = checkSatisfiable(entry.when ?? { kind: 'always' }, {
      ...(entry.contextDomains !== undefined ? { domains: entry.contextDomains } : {}),
      ...(options.satisfiabilityBudget !== undefined
        ? { budget: options.satisfiabilityBudget }
        : {}),
    });
    if (satisfiability.status === 'unsatisfiable') {
      provenUnreachable.push({
        id,
        kind: entry.kind,
        proof: {
          keys: satisfiability.keys,
          assignmentsChecked: satisfiability.assignmentsChecked,
        },
      });
    } else {
      unreached.push({ id, kind: entry.kind, satisfiability });
    }
  }
  return {
    exercised,
    provenUnreachable,
    unreached,
    exercisedUnregistered: [...exercisedSet].filter((id) => !byId.has(id)).sort(),
  };
}

/** A control observed in the live client (accessibility tree / DOM). */
export interface ObservedControl {
  readonly id: string;
  /** Registry entry this control maps to; null/absent if it maps to none. */
  readonly registryId?: string | null;
  /** Panel the control was observed in, for the finding report. */
  readonly panel?: string;
}

export interface UnregisteredControlFinding {
  readonly controlId: string;
  /** The dangling registry id it claimed, or null if it claimed none. */
  readonly claimedRegistryId: string | null;
  readonly observations: number;
  /** Panels it was observed in, sorted and deduplicated. */
  readonly panels: readonly string[];
}

/**
 * Findings for observed controls that map to no registry entry: either
 * they claim no registry id, or the id they claim does not exist.
 * Aggregated by control id and sorted, so the report is deterministic.
 */
export function findUnregisteredControls(
  observed: Iterable<ObservedControl>,
  entries: Iterable<RegistryEntry>,
): UnregisteredControlFinding[] {
  const registeredIds = new Set<string>();
  for (const entry of entries) registeredIds.add(entry.id);
  const findings = new Map<
    string,
    { claimedRegistryId: string | null; observations: number; panels: Set<string> }
  >();
  for (const control of observed) {
    if (typeof control.id !== 'string' || control.id.length === 0) {
      throw new Error('unregistered controls: control id must be a non-empty string');
    }
    const claimed = control.registryId ?? null;
    if (claimed !== null && registeredIds.has(claimed)) continue;
    const existing = findings.get(control.id);
    if (existing !== undefined && existing.claimedRegistryId !== claimed) {
      throw new Error(
        `unregistered controls: control "${control.id}" claimed both ` +
          `"${existing.claimedRegistryId}" and "${claimed}"`,
      );
    }
    const finding = existing ?? {
      claimedRegistryId: claimed,
      observations: 0,
      panels: new Set<string>(),
    };
    finding.observations += 1;
    if (control.panel !== undefined) finding.panels.add(control.panel);
    findings.set(control.id, finding);
  }
  return [...findings.keys()].sort().map((controlId) => {
    const finding = findings.get(controlId) as {
      claimedRegistryId: string | null;
      observations: number;
      panels: Set<string>;
    };
    return {
      controlId,
      claimedRegistryId: finding.claimedRegistryId,
      observations: finding.observations,
      panels: [...finding.panels].sort(),
    };
  });
}
