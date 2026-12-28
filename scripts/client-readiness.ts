/**
 * Client handoff gate (PLAN TODO row 13): the client is handed to
 * Patrik for testing only when every exit criterion has positive
 * evidence — health, root, current version, signed-in session,
 * every implemented panel checked, clean console, latency in budget.
 * Missing evidence is a named blocker, never a silent pass.
 */
export interface ClientReadinessEvidence {
  healthOk: boolean;
  rootStatus: number;
  /** Version the served client reports, null when unmeasured. */
  version: string | null;
  /** Version dev should be serving, null when not pinned. */
  expectedVersion: string | null;
  signedIn: boolean;
  panelsChecked: number;
  panelsTotal: number;
  consoleErrors: number;
  /** Median interaction latency, null when unmeasured. */
  latencyMedianMs: number | null;
  latencyBudgetMs: number;
}

export interface ClientReadinessVerdict {
  ready: boolean;
  blockers: string[];
  summary: string;
}

export function clientReadinessVerdict(evidence: ClientReadinessEvidence): ClientReadinessVerdict {
  const blockers: string[] = [];
  if (!evidence.healthOk) blockers.push('health endpoint is not ok');
  if (evidence.rootStatus !== 200) {
    blockers.push(`root returned ${evidence.rootStatus}, expected 200`);
  }
  if (evidence.version === null) {
    blockers.push('served client version unmeasured');
  } else if (evidence.expectedVersion !== null && evidence.version !== evidence.expectedVersion) {
    blockers.push(
      `served version ${evidence.version} is not current dev ${evidence.expectedVersion}`,
    );
  }
  if (!evidence.signedIn) blockers.push('signed-in session unverified');
  if (evidence.panelsTotal <= 0 || evidence.panelsChecked < evidence.panelsTotal) {
    blockers.push(
      `panels checked ${evidence.panelsChecked}/${evidence.panelsTotal}, every implemented panel must render signed in`,
    );
  }
  if (evidence.consoleErrors > 0) {
    blockers.push(`${evidence.consoleErrors} console error(s) signed in`);
  }
  if (evidence.latencyMedianMs === null) {
    blockers.push('interaction latency unmeasured');
  } else if (evidence.latencyMedianMs > evidence.latencyBudgetMs) {
    blockers.push(
      `latency median ${evidence.latencyMedianMs}ms exceeds ${evidence.latencyBudgetMs}ms budget`,
    );
  }
  const ready = blockers.length === 0;
  return {
    ready,
    blockers,
    summary: ready
      ? `client ready for Patrik testing: version ${evidence.version}, panels ${evidence.panelsChecked}/${evidence.panelsTotal}, console clean, latency ${evidence.latencyMedianMs}ms within ${evidence.latencyBudgetMs}ms`
      : `client not ready: ${blockers.join('; ')}`,
  };
}
