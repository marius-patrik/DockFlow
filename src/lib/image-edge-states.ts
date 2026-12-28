/**
 * Image slice 24 (§39): error, empty & edge states — pure catalogue +
 * decision engines. Server salvage/health decoding lives in
 * src/server/image-edge-states.ts; everything here is deterministic
 * data/math shared by panel, server verification and MCP catalogue.
 * Every refusal carries plain language plus actionable choices — never
 * a silent no-op.
 */

/** Split into declaration parts under ./image-edge-states/ so no single file is a god-file. */
export {
  EDGE_CASES,
  searchEdgeCases,
  edgeSummary,
  parsePsdHeader,
  diagnoseOpen,
  documentHealth,
  guardEdit,
  guardSelection,
  guardFilterOnLayer,
} from './image-edge-states/part-01';
export type {
  EdgeGroup,
  EdgeCase,
  PsdHeader,
  OpenDiagnosis,
  HealthLayer,
  HealthInput,
  HealthFinding,
  GuardDecision,
} from './image-edge-states/part-01';
export {
  guardBrush,
  historyEdge,
  saveFailurePlan,
  jobRetryPlan,
  offlineQueuePlan,
  conflictPlan,
} from './image-edge-states/part-02';
export type { QueuedOp, ConflictLayer } from './image-edge-states/part-02';
