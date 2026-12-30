/**
 * Debug breakpoint sync (VS Code parity §12, PLAN 45): the round trip
 * between the breakpoint model in `debug-breakpoints.ts` and a debug
 * adapter. VS Code sends one `setBreakpoints` request per source file
 * carrying every enabled line breakpoint in that file, and the adapter
 * answers positionally: each result is verified or not, may report a
 * different (moved) line than requested, and may carry a message
 * explaining an unverified breakpoint. This module plans those
 * per-source requests, reconciles the positional answers back onto
 * breakpoint ids, and applies adapter-moved lines to the model so the
 * gutter shows where the breakpoint actually landed. Pure; sending
 * the requests over DAP and rendering gutter state remain with the
 * adapter client and the editor.
 *
 * Fail-closed with named issues: invalid, disabled and non-line
 * breakpoints are never sent (each skip is named), a source whose
 * breakpoints were all removed still gets an empty request so the
 * adapter clears its stale set, answers from an older sync generation
 * are refused as stale, and a result count that does not match the
 * request applies nothing rather than guessing positions.
 */

import type { Breakpoint } from '@dockflow/plugin-code/functions/debug-breakpoints';
import { validateBreakpoints } from './validate-breakpoints';

/** One breakpoint as sent to the adapter (DAP SourceBreakpoint shape). */
export interface SyncBreakpoint {
  line: number;
  column?: number | undefined;
  condition?: string | undefined;
  hitCondition?: string | undefined;
  logMessage?: string | undefined;
}

/** One per-source `setBreakpoints` request, ids parallel to breakpoints. */
export interface BreakpointSyncRequest {
  source: string;
  breakpointIds: string[];
  breakpoints: SyncBreakpoint[];
}

export type BreakpointSkipReason = 'disabled' | 'not-line' | 'invalid';

export interface BreakpointSyncSkip {
  id: string;
  reason: BreakpointSkipReason;
}

export interface BreakpointSyncIssue {
  code:
    | 'invalid-breakpoint'
    | 'stale-generation'
    | 'unknown-source'
    | 'result-count-mismatch'
    | 'invalid-result-line'
    | 'duplicate-adapter-id';
  message: string;
  id?: string | undefined;
}

export interface BreakpointSyncPlan {
  /** Monotonic sync generation; answers must carry the same value. */
  generation: number;
  requests: BreakpointSyncRequest[];
  skipped: BreakpointSyncSkip[];
  issues: BreakpointSyncIssue[];
}

/**
 * Plan per-source sync requests for the enabled line breakpoints.
 * `previouslySyncedSources` names files an earlier sync sent
 * breakpoints for; any of them with nothing left to send still gets
 * an empty request, which is how the adapter is told to clear them.
 */
export function planBreakpointSync(
  breakpoints: Breakpoint[],
  generation: number,
  previouslySyncedSources: readonly string[] = [],
): BreakpointSyncPlan {
  const invalidIds = new Set(
    validateBreakpoints(breakpoints)
      .map((issue) => issue.id)
      .filter((id): id is string => id !== undefined),
  );
  const issues: BreakpointSyncIssue[] = [...invalidIds].map((id) => ({
    code: 'invalid-breakpoint',
    message: `Breakpoint ${id} failed validation and was not sent to the adapter`,
    id,
  }));
  const skipped: BreakpointSyncSkip[] = [];
  const bySource = new Map<string, { bp: Breakpoint }[]>();
  for (const bp of breakpoints) {
    if (invalidIds.has(bp.id)) {
      skipped.push({ id: bp.id, reason: 'invalid' });
      continue;
    }
    if (bp.kind !== 'line') {
      skipped.push({ id: bp.id, reason: 'not-line' });
      continue;
    }
    if (!bp.enabled) {
      skipped.push({ id: bp.id, reason: 'disabled' });
      continue;
    }
    // Validation guarantees source and line for a valid line breakpoint.
    const source = bp.source as string;
    const group = bySource.get(source) ?? [];
    group.push({ bp });
    bySource.set(source, group);
  }
  for (const source of previouslySyncedSources) {
    if (!bySource.has(source)) bySource.set(source, []);
  }
  const requests = [...bySource.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([source, group]) => {
      const sorted = group
        .map(({ bp }) => bp)
        .sort(
          (a, b) =>
            (a.line as number) - (b.line as number) ||
            (a.column ?? 0) - (b.column ?? 0) ||
            a.id.localeCompare(b.id),
        );
      return {
        source,
        breakpointIds: sorted.map((bp) => bp.id),
        breakpoints: sorted.map((bp) => ({
          line: bp.line as number,
          ...(bp.column !== undefined ? { column: bp.column } : {}),
          ...(bp.condition !== undefined ? { condition: bp.condition } : {}),
          ...(bp.hitCondition !== undefined ? { hitCondition: bp.hitCondition } : {}),
          ...(bp.logMessage !== undefined ? { logMessage: bp.logMessage } : {}),
        })),
      };
    });
  return { generation, requests, skipped, issues };
}

/** One positional adapter answer (DAP Breakpoint shape, reduced). */
export interface AdapterBreakpointResult {
  verified: boolean;
  /** Adapter-assigned id, when it reports one. */
  id?: number | undefined;
  line?: number | undefined;
  column?: number | undefined;
  /** Why an unverified breakpoint did not bind, shown in the gutter. */
  message?: string | undefined;
  /** 'pending' = may still bind once code loads; 'failed' = will not. */
  reason?: 'pending' | 'failed' | undefined;
}

export type BreakpointSyncState = 'verified' | 'moved' | 'unverified' | 'pending';

export interface BreakpointSyncEntry {
  breakpointId: string;
  source: string;
  state: BreakpointSyncState;
  requestedLine: number;
  /** Line the adapter bound to; present for verified/moved entries. */
  actualLine?: number | undefined;
  actualColumn?: number | undefined;
  /** Signed distance the adapter moved the breakpoint; 0 unless moved. */
  movedBy: number;
  adapterId?: number | undefined;
  message?: string | undefined;
}

export interface BreakpointSyncSummary {
  verified: number;
  moved: number;
  unverified: number;
  pending: number;
}

export interface BreakpointReconciliation {
  status: 'applied' | 'stale-generation' | 'unknown-source' | 'result-count-mismatch';
  source: string;
  generation: number;
  entries: BreakpointSyncEntry[];
  summary: BreakpointSyncSummary;
  issues: BreakpointSyncIssue[];
}

function emptySummary(): BreakpointSyncSummary {
  return { verified: 0, moved: 0, unverified: 0, pending: 0 };
}

function refused(
  status: BreakpointReconciliation['status'],
  source: string,
  generation: number,
  issue: BreakpointSyncIssue,
): BreakpointReconciliation {
  return { status, source, generation, entries: [], summary: emptySummary(), issues: [issue] };
}

/**
 * Reconcile one source's positional adapter results against the plan
 * that produced the request. Refusals (stale generation, unknown
 * source, count mismatch) apply nothing and say why by name.
 */
export function reconcileBreakpointSync(
  plan: BreakpointSyncPlan,
  source: string,
  results: readonly AdapterBreakpointResult[],
  generation: number,
): BreakpointReconciliation {
  if (generation !== plan.generation) {
    return refused('stale-generation', source, generation, {
      code: 'stale-generation',
      message: `Breakpoint results for ${source} are from generation ${generation}, plan is ${plan.generation}`,
    });
  }
  const request = plan.requests.find((entry) => entry.source === source);
  if (!request) {
    return refused('unknown-source', source, generation, {
      code: 'unknown-source',
      message: `No breakpoint sync request was planned for ${source}`,
    });
  }
  if (results.length !== request.breakpoints.length) {
    return refused('result-count-mismatch', source, generation, {
      code: 'result-count-mismatch',
      message: `Adapter returned ${results.length} breakpoint results for ${source}, ${request.breakpoints.length} were sent`,
    });
  }
  const issues: BreakpointSyncIssue[] = [];
  const seenAdapterIds = new Set<number>();
  const entries = request.breakpoints.map((sent, index) => {
    const breakpointId = request.breakpointIds[index] as string;
    const result = results[index] as AdapterBreakpointResult;
    const entry: BreakpointSyncEntry = {
      breakpointId,
      source,
      state: 'unverified',
      requestedLine: sent.line,
      movedBy: 0,
      ...(result.id !== undefined ? { adapterId: result.id } : {}),
      ...(result.message !== undefined ? { message: result.message } : {}),
    };
    if (result.id !== undefined) {
      if (seenAdapterIds.has(result.id)) {
        issues.push({
          code: 'duplicate-adapter-id',
          message: `Adapter reused breakpoint id ${result.id} in ${source}`,
          id: breakpointId,
        });
      }
      seenAdapterIds.add(result.id);
    }
    if (!result.verified) {
      entry.state = result.reason === 'pending' ? 'pending' : 'unverified';
      return entry;
    }
    const actualLine = result.line ?? sent.line;
    if (!Number.isInteger(actualLine) || actualLine < 1) {
      issues.push({
        code: 'invalid-result-line',
        message: `Adapter verified breakpoint ${breakpointId} at invalid line ${String(result.line)}`,
        id: breakpointId,
      });
      return entry;
    }
    entry.actualLine = actualLine;
    if (result.column !== undefined) entry.actualColumn = result.column;
    entry.movedBy = actualLine - sent.line;
    entry.state = entry.movedBy === 0 ? 'verified' : 'moved';
    return entry;
  });
  const summary = emptySummary();
  for (const entry of entries) summary[entry.state] += 1;
  return { status: 'applied', source, generation, entries, summary, issues };
}

/**
 * Apply adapter-moved lines back onto the breakpoint model. Only
 * verified/moved entries change a breakpoint; unverified and pending
 * breakpoints keep their requested line so the user still sees (and
 * can fix) what they set. Input is not mutated.
 */
export function applyBreakpointReconciliation(
  breakpoints: Breakpoint[],
  reconciliation: BreakpointReconciliation,
): { breakpoints: Breakpoint[]; movedIds: string[] } {
  const moved = new Map(
    reconciliation.entries
      .filter((entry) => entry.state === 'moved' && entry.actualLine !== undefined)
      .map((entry) => [entry.breakpointId, entry]),
  );
  const movedIds: string[] = [];
  const next = breakpoints.map((bp) => {
    const entry = moved.get(bp.id);
    if (!entry || bp.source !== entry.source) return bp;
    movedIds.push(bp.id);
    return {
      ...bp,
      line: entry.actualLine as number,
      ...(entry.actualColumn !== undefined ? { column: entry.actualColumn } : {}),
    };
  });
  return { breakpoints: next, movedIds };
}

/** Aggregate per-source reconciliations into one gutter/status summary. */
export function summarizeBreakpointSync(
  reconciliations: readonly BreakpointReconciliation[],
): BreakpointSyncSummary & { refused: number } {
  const total = { ...emptySummary(), refused: 0 };
  for (const reconciliation of reconciliations) {
    if (reconciliation.status !== 'applied') {
      total.refused += 1;
      continue;
    }
    total.verified += reconciliation.summary.verified;
    total.moved += reconciliation.summary.moved;
    total.unverified += reconciliation.summary.unverified;
    total.pending += reconciliation.summary.pending;
  }
  return total;
}
