/**
 * Image slice 24 (§39): error, empty & edge states — pure catalogue +
 * decision engines. Server salvage/health decoding lives in
 * src/server/image-edge-states.ts; everything here is deterministic
 * data/math shared by panel, server verification and MCP catalogue.
 * Every refusal carries plain language plus actionable choices — never
 * a silent no-op.
 */

export type {
  EdgeCase,
  EdgeGroup,
  GuardDecision,
  HealthFinding,
  HealthInput,
  HealthLayer,
  OpenDiagnosis,
  PsdHeader,
} from './image-edge-states/part-01';
/** Split into declaration parts under ./image-edge-states/ so no single file is a god-file. */
export {
  diagnoseOpen,
  documentHealth,
  EDGE_CASES,
  edgeSummary,
  guardEdit,
  guardFilterOnLayer,
  guardSelection,
  parsePsdHeader,
  searchEdgeCases,
} from './image-edge-states/part-01';
export type { ConflictLayer, QueuedOp } from './image-edge-states/part-02';
export {
  conflictPlan,
  guardBrush,
  historyEdge,
  jobRetryPlan,
  offlineQueuePlan,
  saveFailurePlan,
} from './image-edge-states/part-02';
