/**
 * Ink aliasing in separations (parity §8/§21): an Ink Manager style
 * mapping that prints one spot ink on another spot ink's plate, or on a
 * process plate (Cyan/Magenta/Yellow/Black), instead of its own plate.
 * Pure, shared client/server; the Ink Manager dialog remains.
 *
 * Fail-closed: a malformed, duplicate, self, process-source, unknown or
 * cyclic alias is reported by name in `issues` and ignored, so the ink
 * keeps its own plate rather than silently vanishing from separations.
 */

export const PROCESS_INKS = ['Cyan', 'Magenta', 'Yellow', 'Black'] as const;
export type ProcessInk = (typeof PROCESS_INKS)[number];

export interface InkAlias {
  /** Spot ink name as it appears in the document. */
  from: string;
  /** Spot ink name, or a process plate name, it prints as. */
  to: string;
}

export interface InkAliasIssue {
  code:
    | 'empty-alias'
    | 'duplicate-alias'
    | 'self-alias'
    | 'process-source'
    | 'unknown-source'
    | 'unknown-target'
    | 'alias-cycle';
  message: string;
}

export interface ResolvedInkPlate {
  name: string;
  kind: 'spot' | 'process';
  /** Spot inks printing on this plate, in document order. */
  sources: string[];
}

export interface InkAliasResolution {
  /** Every input spot ink -> the plate name it prints on. */
  mapping: Record<string, string>;
  /** Plates after aliasing: process plates first (CMYK order), then spot
   * plates in the order their first source appears. Plates with no
   * sources are omitted. */
  plates: ResolvedInkPlate[];
  issues: InkAliasIssue[];
}

const key = (name: string): string => name.trim().toLowerCase();

const canonicalProcess = new Map<string, ProcessInk>(PROCESS_INKS.map((name) => [key(name), name]));
const isProcess = (name: string): boolean => canonicalProcess.has(key(name));

function canonicalSpots(spotNames: readonly string[]): Map<string, string> {
  const spots = new Map<string, string>();
  for (const name of spotNames) {
    const trimmed = name.trim();
    if (trimmed && !spots.has(key(trimmed))) spots.set(key(trimmed), trimmed);
  }
  return spots;
}

/** Validated direct edges keyed by canonical source; bad aliases are
 * named in `issues` and dropped (first valid alias for an ink wins). */
function validatedEdges(
  spots: Map<string, string>,
  aliases: readonly InkAlias[],
  issues: InkAliasIssue[],
): Map<string, string> {
  const edges = new Map<string, string>();
  const reject = (code: InkAliasIssue['code'], message: string): void => {
    issues.push({ code, message });
  };
  for (const alias of aliases) {
    const from = alias.from.trim();
    const to = alias.to.trim();
    if (!from || !to) {
      reject('empty-alias', `Ink alias "${alias.from}" -> "${alias.to}" has an empty side`);
      continue;
    }
    if (isProcess(from)) {
      reject('process-source', `Process ink "${from}" cannot be aliased; only spot inks can`);
      continue;
    }
    const source = spots.get(key(from));
    if (!source) {
      reject('unknown-source', `Ink alias source "${from}" is not a spot ink in this document`);
      continue;
    }
    const target = canonicalProcess.get(key(to)) ?? spots.get(key(to));
    if (!target) {
      reject(
        'unknown-target',
        `Ink alias target "${to}" for "${source}" is not a spot or process ink`,
      );
      continue;
    }
    if (key(target) === key(source)) {
      reject('self-alias', `Ink "${source}" cannot alias to itself`);
      continue;
    }
    if (edges.has(source)) {
      reject(
        'duplicate-alias',
        `Ink "${source}" already aliases to "${edges.get(source)}"; "${target}" ignored`,
      );
      continue;
    }
    edges.set(source, target);
  }
  return edges;
}

/** Follow one chain; returns the final plate, or null on a cycle. */
function followChain(
  source: string,
  edges: Map<string, string>,
): { plate: string } | { cycle: string[] } {
  const chain: string[] = [source];
  let current = source;
  for (;;) {
    const next = edges.get(current);
    if (!next || isProcess(next)) return { plate: next ?? current };
    const at = chain.indexOf(next);
    if (at >= 0) return { cycle: chain.slice(at) };
    chain.push(next);
    current = next;
  }
}

function buildPlates(
  sources: Iterable<string>,
  mapping: Record<string, string>,
): ResolvedInkPlate[] {
  const plates: ResolvedInkPlate[] = [];
  const byName = new Map<string, ResolvedInkPlate>();
  const plateFor = (name: string): ResolvedInkPlate => {
    let plate = byName.get(name);
    if (!plate) {
      plate = { name, kind: isProcess(name) ? 'process' : 'spot', sources: [] };
      byName.set(name, plate);
      plates.push(plate);
    }
    return plate;
  };
  const ordered = [...sources];
  // Process plates first in CMYK order, then spot plates by first source.
  for (const process of PROCESS_INKS) {
    for (const source of ordered) {
      if (mapping[source] === process) plateFor(process).sources.push(source);
    }
  }
  for (const source of ordered) {
    const target = mapping[source] ?? source;
    if (!isProcess(target)) plateFor(target).sources.push(source);
  }
  return plates;
}

/**
 * Resolve `aliases` against the document's spot ink names. Matching is
 * case-insensitive and whitespace-trimmed; canonical document/process
 * casing wins in the output. Chains resolve transitively
 * (A -> B, B -> Magenta puts both A and B on Magenta).
 */
export function resolveInkAliases(
  spotNames: readonly string[],
  aliases: readonly InkAlias[] = [],
): InkAliasResolution {
  const issues: InkAliasIssue[] = [];
  const spots = canonicalSpots(spotNames);
  const edges = validatedEdges(spots, aliases, issues);
  const mapping: Record<string, string> = {};
  const reportedCycles = new Set<string>();
  for (const source of spots.values()) {
    const result = followChain(source, edges);
    if ('plate' in result) {
      mapping[source] = result.plate;
      continue;
    }
    // A cycle (or a chain into one) keeps the ink on its own plate.
    mapping[source] = source;
    const signature = [...result.cycle].sort().join('\n');
    if (!reportedCycles.has(signature)) {
      reportedCycles.add(signature);
      issues.push({
        code: 'alias-cycle',
        message: `Ink alias cycle ${[...result.cycle, result.cycle[0]].join(' -> ')}; each ink keeps its own plate`,
      });
    }
  }
  return { mapping, plates: buildPlates(spots.values(), mapping), issues };
}
