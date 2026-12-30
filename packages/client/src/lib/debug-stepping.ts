/**
 * Debug stepping (VS Code parity §12, PLAN 45): the engine behind the
 * stepping commands — continue, pause, step over/into/out, step back
 * and reverse continue, restart frame, run-to-cursor (goto) and
 * step-into targets — decided from session phase and adapter
 * capabilities, plus the DAP request each command sends. Pure,
 * shared client/server; the floating toolbar and adapter transport
 * remain.
 *
 * Fail-closed with named refusals: a command the session phase or the
 * adapter cannot honour is refused with its reason, never sent and
 * silently dropped by the adapter. Step-into and goto targets are
 * validated with named issues before one is offered or chosen.
 */

export type DebugSessionPhase = 'not-started' | 'running' | 'stopped' | 'terminated';

export type SteppingCommand =
  | 'continue'
  | 'pause'
  | 'stepOver'
  | 'stepInto'
  | 'stepOut'
  | 'stepBack'
  | 'reverseContinue'
  | 'restartFrame'
  | 'goto'
  | 'stepIntoTarget';

/** Adapter capabilities that gate stepping commands (DAP names). */
export interface SteppingCapabilities {
  supportsStepBack?: boolean | undefined;
  supportsRestartFrame?: boolean | undefined;
  supportsGotoTargetsRequest?: boolean | undefined;
  supportsStepInTargetsRequest?: boolean | undefined;
}

export interface SteppingContext {
  phase: DebugSessionPhase;
  capabilities: SteppingCapabilities;
  /** Focused stack frame, when one is selected in the call stack. */
  frameId?: number | undefined;
}

export type SteppingRefusal =
  | 'session-not-active'
  | 'not-stopped'
  | 'not-running'
  | 'step-back-unsupported'
  | 'restart-frame-unsupported'
  | 'goto-unsupported'
  | 'step-into-targets-unsupported'
  | 'no-frame-selected'
  | 'invalid-thread'
  | 'invalid-target'
  | 'invalid-frame';

export interface SteppingAvailability {
  command: SteppingCommand;
  available: boolean;
  /** Named refusal when unavailable; absent when available. */
  reason?: SteppingRefusal | undefined;
}

const COMMANDS: SteppingCommand[] = [
  'continue',
  'pause',
  'stepOver',
  'stepInto',
  'stepOut',
  'stepBack',
  'reverseContinue',
  'restartFrame',
  'goto',
  'stepIntoTarget',
];

function refusalFor(command: SteppingCommand, context: SteppingContext): SteppingRefusal | null {
  if (context.phase === 'not-started' || context.phase === 'terminated') {
    return 'session-not-active';
  }
  if (command === 'pause') return context.phase === 'running' ? null : 'not-running';
  if (context.phase !== 'stopped') return 'not-stopped';
  const caps = context.capabilities;
  switch (command) {
    case 'stepBack':
    case 'reverseContinue':
      return caps.supportsStepBack ? null : 'step-back-unsupported';
    case 'restartFrame':
      if (!caps.supportsRestartFrame) return 'restart-frame-unsupported';
      return isPositiveId(context.frameId) ? null : 'no-frame-selected';
    case 'goto':
      return caps.supportsGotoTargetsRequest ? null : 'goto-unsupported';
    case 'stepIntoTarget':
      return caps.supportsStepInTargetsRequest ? null : 'step-into-targets-unsupported';
    default:
      return null;
  }
}

function isPositiveId(value: number | undefined): value is number {
  return value !== undefined && Number.isInteger(value) && value > 0;
}

/** Every stepping command with its availability, in toolbar order. */
export function availableSteppingCommands(context: SteppingContext): SteppingAvailability[] {
  return COMMANDS.map((command) => {
    const reason = refusalFor(command, context);
    return reason === null ? { command, available: true } : { command, available: false, reason };
  });
}

export type SteppingGranularity = 'statement' | 'line' | 'instruction';

export interface SteppingRequestOptions {
  threadId: number;
  /** DAP steppingGranularity for step over/into/out/back. */
  granularity?: SteppingGranularity | undefined;
  /** Apply to the focused thread only (DAP singleThread). */
  singleThread?: boolean | undefined;
  /** Goto / step-into target id, from the adapter's target list. */
  targetId?: number | undefined;
  /** Frame to restart, for restartFrame. */
  frameId?: number | undefined;
}

export type SteppingRequest =
  | { ok: true; command: string; arguments: Record<string, unknown> }
  | { ok: false; reason: SteppingRefusal };

const DAP_COMMAND: Record<SteppingCommand, string> = {
  continue: 'continue',
  pause: 'pause',
  stepOver: 'next',
  stepInto: 'stepIn',
  stepOut: 'stepOut',
  stepBack: 'stepBack',
  reverseContinue: 'reverseContinue',
  restartFrame: 'restartFrame',
  goto: 'goto',
  stepIntoTarget: 'stepIn',
};

/**
 * Build the DAP request for a stepping command, or refuse by name.
 * Availability is re-checked here so a stale toolbar state can never
 * send a command the session or adapter cannot honour.
 */
export function buildSteppingRequest(
  command: SteppingCommand,
  context: SteppingContext,
  options: SteppingRequestOptions,
): SteppingRequest {
  const refusal = refusalFor(command, {
    ...context,
    frameId: options.frameId ?? context.frameId,
  });
  if (refusal !== null) return { ok: false, reason: refusal };
  if (command === 'restartFrame') {
    const frameId = options.frameId ?? context.frameId;
    if (!isPositiveId(frameId)) return { ok: false, reason: 'invalid-frame' };
    return { ok: true, command: DAP_COMMAND[command], arguments: { frameId } };
  }
  if (!isPositiveId(options.threadId)) return { ok: false, reason: 'invalid-thread' };
  const args: Record<string, unknown> = { threadId: options.threadId };
  if (command === 'goto' || command === 'stepIntoTarget') {
    if (!isPositiveId(options.targetId)) return { ok: false, reason: 'invalid-target' };
    args.targetId = options.targetId;
  }
  if (
    command === 'stepOver' ||
    command === 'stepInto' ||
    command === 'stepOut' ||
    command === 'stepBack'
  ) {
    if (options.granularity !== undefined) args.granularity = options.granularity;
  }
  if (options.singleThread !== undefined && command !== 'pause') {
    args.singleThread = options.singleThread;
  }
  return { ok: true, command: DAP_COMMAND[command], arguments: args };
}

/** One step-into target on the current line (DAP StepInTarget). */
export interface StepInTarget {
  id: number;
  label: string;
  line?: number | undefined;
  column?: number | undefined;
  endLine?: number | undefined;
  endColumn?: number | undefined;
}

/** One goto target in a source file (DAP GotoTarget). */
export interface GotoTarget {
  id: number;
  label: string;
  line: number;
  column?: number | undefined;
  instructionPointerReference?: string | undefined;
}

export interface SteppingTargetIssue {
  code: 'invalid-id' | 'duplicate-id' | 'empty-label' | 'invalid-line' | 'invalid-column';
  message: string;
  id?: number | undefined;
}

function validateTargets(
  targets: readonly {
    id: number;
    label: string;
    line?: number | undefined;
    column?: number | undefined;
  }[],
  lineRequired: boolean,
): SteppingTargetIssue[] {
  const issues: SteppingTargetIssue[] = [];
  const seen = new Set<number>();
  for (const target of targets) {
    if (!isPositiveId(target.id)) {
      issues.push({
        code: 'invalid-id',
        message: `Target id is not a positive integer: ${target.id}`,
      });
      continue;
    }
    if (seen.has(target.id)) {
      issues.push({
        code: 'duplicate-id',
        message: `Duplicate target id: ${target.id}`,
        id: target.id,
      });
    }
    seen.add(target.id);
    if (target.label.trim() === '') {
      issues.push({
        code: 'empty-label',
        message: `Target ${target.id} has no label`,
        id: target.id,
      });
    }
    if (
      (lineRequired && target.line === undefined) ||
      (target.line !== undefined && (!Number.isInteger(target.line) || target.line < 1))
    ) {
      issues.push({
        code: 'invalid-line',
        message: `Target ${target.id} has no valid 1-based line`,
        id: target.id,
      });
    }
    if (target.column !== undefined && (!Number.isInteger(target.column) || target.column < 1)) {
      issues.push({
        code: 'invalid-column',
        message: `Target ${target.id} has no valid 1-based column`,
        id: target.id,
      });
    }
  }
  return issues;
}

/** Validate adapter step-into targets; every problem is a named issue. */
export function validateStepInTargets(targets: StepInTarget[]): SteppingTargetIssue[] {
  return validateTargets(targets, false);
}

/** Validate adapter goto targets; every problem is a named issue. */
export function validateGotoTargets(targets: GotoTarget[]): SteppingTargetIssue[] {
  return validateTargets(targets, true);
}

/**
 * Step-into targets in picker order: source position first (targets
 * without a position keep adapter order after positioned ones), then
 * label. Invalid and duplicate-id targets are dropped, first wins.
 */
export function orderStepInTargets(targets: StepInTarget[]): StepInTarget[] {
  const invalid = new Set(
    validateStepInTargets(targets)
      .filter((issue) => issue.code !== 'duplicate-id')
      .map((issue) => issue.id),
  );
  const seen = new Set<number>();
  const kept = targets.filter((target) => {
    if (!isPositiveId(target.id) || invalid.has(target.id) || seen.has(target.id)) return false;
    seen.add(target.id);
    return true;
  });
  return kept
    .map((target, index) => ({ target, index }))
    .sort((a, b) => {
      const aLine = a.target.line ?? Number.MAX_SAFE_INTEGER;
      const bLine = b.target.line ?? Number.MAX_SAFE_INTEGER;
      return (
        aLine - bLine ||
        (a.target.column ?? 1) - (b.target.column ?? 1) ||
        a.target.label.localeCompare(b.target.label) ||
        a.index - b.index
      );
    })
    .map(({ target }) => target);
}

/**
 * The goto target for run-to-cursor: an exact line match, choosing
 * the first target at or after the cursor column, else the last one
 * before it. Null when the adapter offers no target on that line —
 * the caller refuses rather than jumping somewhere else.
 */
export function selectGotoTarget(
  targets: GotoTarget[],
  line: number,
  column = 1,
): GotoTarget | null {
  const invalid = new Set(validateGotoTargets(targets).map((issue) => issue.id));
  const onLine = targets
    .filter((target) => target.line === line && !invalid.has(target.id))
    .sort((a, b) => (a.column ?? 1) - (b.column ?? 1) || a.id - b.id);
  if (onLine.length === 0) return null;
  return (
    onLine.find((target) => (target.column ?? 1) >= column) ?? onLine[onLine.length - 1] ?? null
  );
}
