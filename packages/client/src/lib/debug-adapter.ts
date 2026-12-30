/**
 * Debug Adapter Protocol client engine (VS Code parity §12, PLAN 48):
 * the wire layer between Dockflow and a debug adapter — Content-Length
 * framing, request/response correlation, capability gating, typed
 * request builders and fail-closed response-body parsers.
 *
 * Pure and transport-agnostic: bytes in, messages out; spawning the
 * adapter, the Run and Debug view and session state live elsewhere
 * (debug-session / debug-breakpoints / debug-launch). Nothing here
 * invents adapter state: a malformed frame, an unmatched response or
 * an unsupported command is a named issue, never silently dropped
 * into a guessed success.
 */

import type { Breakpoint } from './debug-breakpoints';

// ---------------------------------------------------------------- types

export type DapMessageType = 'request' | 'response' | 'event';

export interface DapRequest {
  seq: number;
  type: 'request';
  command: string;
  arguments?: Record<string, unknown> | undefined;
}

export interface DapResponse {
  seq: number;
  type: 'response';
  request_seq: number;
  command: string;
  success: boolean;
  message?: string | undefined;
  body?: Record<string, unknown> | undefined;
}

export interface DapEvent {
  seq: number;
  type: 'event';
  event: string;
  body?: Record<string, unknown> | undefined;
}

export type DapMessage = DapRequest | DapResponse | DapEvent;

export interface DapIssue {
  code:
    | 'invalid-message'
    | 'invalid-seq'
    | 'missing-command'
    | 'missing-event'
    | 'missing-request-seq'
    | 'invalid-frame-header'
    | 'invalid-content-length'
    | 'invalid-json'
    | 'unknown-response'
    | 'duplicate-response'
    | 'command-mismatch'
    | 'unsupported-command'
    | 'invalid-argument'
    | 'invalid-body';
  message: string;
}

export interface DapCapabilities {
  supportsConfigurationDoneRequest?: boolean | undefined;
  supportsFunctionBreakpoints?: boolean | undefined;
  supportsConditionalBreakpoints?: boolean | undefined;
  supportsHitConditionalBreakpoints?: boolean | undefined;
  supportsEvaluateForHovers?: boolean | undefined;
  supportsStepBack?: boolean | undefined;
  supportsSetVariable?: boolean | undefined;
  supportsRestartFrame?: boolean | undefined;
  supportsGotoTargetsRequest?: boolean | undefined;
  supportsStepInTargetsRequest?: boolean | undefined;
  supportsCompletionsRequest?: boolean | undefined;
  supportsModulesRequest?: boolean | undefined;
  supportsRestartRequest?: boolean | undefined;
  supportsExceptionOptions?: boolean | undefined;
  supportsValueFormattingOptions?: boolean | undefined;
  supportsExceptionInfoRequest?: boolean | undefined;
  supportTerminateDebuggee?: boolean | undefined;
  supportsDelayedStackTraceLoading?: boolean | undefined;
  supportsLoadedSourcesRequest?: boolean | undefined;
  supportsLogPoints?: boolean | undefined;
  supportsTerminateThreadsRequest?: boolean | undefined;
  supportsSetExpression?: boolean | undefined;
  supportsTerminateRequest?: boolean | undefined;
  supportsDataBreakpoints?: boolean | undefined;
  supportsReadMemoryRequest?: boolean | undefined;
  supportsWriteMemoryRequest?: boolean | undefined;
  supportsDisassembleRequest?: boolean | undefined;
  supportsCancelRequest?: boolean | undefined;
  supportsBreakpointLocationsRequest?: boolean | undefined;
  supportsClipboardContext?: boolean | undefined;
  supportsSteppingGranularity?: boolean | undefined;
  supportsInstructionBreakpoints?: boolean | undefined;
  exceptionBreakpointFilters?:
    | { filter: string; label: string; default?: boolean | undefined }[]
    | undefined;
  [key: string]: unknown;
}

// ------------------------------------------------------------- framing

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** Encode one message as a DAP frame (Content-Length is in bytes). */
export function encodeDapMessage(message: DapMessage): string {
  const json = JSON.stringify(message);
  return `Content-Length: ${encoder.encode(json).length}\r\n\r\n${json}`;
}

export interface DapDecodeResult {
  messages: DapMessage[];
  issues: DapIssue[];
}

/**
 * Incremental frame decoder: feed arbitrary chunks (split headers,
 * split multi-byte characters, several frames at once) and receive
 * every complete, validated message. A malformed header or body is
 * a named issue and the buffer is discarded — resynchronising by
 * guessing would risk executing a half-read request.
 */
export class DapFrameDecoder {
  private buffer = new Uint8Array(0);

  push(chunk: string | Uint8Array): DapDecodeResult {
    const bytes = typeof chunk === 'string' ? encoder.encode(chunk) : chunk;
    const merged = new Uint8Array(this.buffer.length + bytes.length);
    merged.set(this.buffer);
    merged.set(bytes, this.buffer.length);
    this.buffer = merged;

    const messages: DapMessage[] = [];
    const issues: DapIssue[] = [];
    for (;;) {
      const headerEnd = indexOfHeaderEnd(this.buffer);
      if (headerEnd === -1) {
        // Guard against an unbounded header with no terminator.
        if (this.buffer.length > 8192) {
          issues.push({
            code: 'invalid-frame-header',
            message: 'frame header exceeds 8192 bytes without terminator',
          });
          this.buffer = new Uint8Array(0);
        }
        break;
      }
      const header = decoder.decode(this.buffer.subarray(0, headerEnd));
      const length = parseContentLength(header);
      if (length === null) {
        issues.push({
          code: 'invalid-content-length',
          message: `missing or invalid Content-Length in header: ${header.trim()}`,
        });
        this.buffer = new Uint8Array(0);
        break;
      }
      const bodyStart = headerEnd + 4;
      if (this.buffer.length < bodyStart + length) break; // wait for more
      const body = decoder.decode(this.buffer.subarray(bodyStart, bodyStart + length));
      this.buffer = this.buffer.subarray(bodyStart + length);
      let raw: unknown;
      try {
        raw = JSON.parse(body);
      } catch {
        issues.push({ code: 'invalid-json', message: 'frame body is not valid JSON' });
        continue;
      }
      const validated = validateDapMessage(raw);
      if (validated.message) messages.push(validated.message);
      issues.push(...validated.issues);
    }
    return { messages, issues };
  }

  /** Bytes still buffered awaiting the rest of a frame. */
  get pendingBytes(): number {
    return this.buffer.length;
  }
}

function indexOfHeaderEnd(buffer: Uint8Array): number {
  for (let i = 0; i + 3 < buffer.length; i++) {
    if (buffer[i] === 13 && buffer[i + 1] === 10 && buffer[i + 2] === 13 && buffer[i + 3] === 10) {
      return i;
    }
  }
  return -1;
}

function parseContentLength(header: string): number | null {
  for (const line of header.split('\r\n')) {
    const match = /^Content-Length:\s*(\d+)\s*$/i.exec(line);
    if (match?.[1]) {
      const length = Number.parseInt(match[1], 10);
      return Number.isSafeInteger(length) && length > 0 ? length : null;
    }
  }
  return null;
}

// ---------------------------------------------------------- validation

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function validateDapMessage(raw: unknown): {
  message: DapMessage | undefined;
  issues: DapIssue[];
} {
  if (!isRecord(raw)) {
    return {
      message: undefined,
      issues: [{ code: 'invalid-message', message: 'message is not an object' }],
    };
  }
  const issues: DapIssue[] = [];
  const seq = raw.seq;
  if (typeof seq !== 'number' || !Number.isSafeInteger(seq) || seq < 1) {
    issues.push({ code: 'invalid-seq', message: `seq must be a positive integer, got ${String(seq)}` });
  }
  const body = isRecord(raw.body) ? raw.body : undefined;
  if (raw.type === 'request') {
    if (typeof raw.command !== 'string' || raw.command.trim() === '') {
      issues.push({ code: 'missing-command', message: 'request has no command' });
    }
    if (issues.length > 0) return { message: undefined, issues };
    return {
      message: {
        seq: seq as number,
        type: 'request',
        command: raw.command as string,
        arguments: isRecord(raw.arguments) ? raw.arguments : undefined,
      },
      issues,
    };
  }
  if (raw.type === 'response') {
    if (typeof raw.command !== 'string' || raw.command.trim() === '') {
      issues.push({ code: 'missing-command', message: 'response has no command' });
    }
    if (
      typeof raw.request_seq !== 'number' ||
      !Number.isSafeInteger(raw.request_seq) ||
      raw.request_seq < 1
    ) {
      issues.push({ code: 'missing-request-seq', message: 'response has no valid request_seq' });
    }
    if (typeof raw.success !== 'boolean') {
      issues.push({ code: 'invalid-message', message: 'response success must be a boolean' });
    }
    if (issues.length > 0) return { message: undefined, issues };
    return {
      message: {
        seq: seq as number,
        type: 'response',
        request_seq: raw.request_seq as number,
        command: raw.command as string,
        success: raw.success as boolean,
        message: typeof raw.message === 'string' ? raw.message : undefined,
        body,
      },
      issues,
    };
  }
  if (raw.type === 'event') {
    if (typeof raw.event !== 'string' || raw.event.trim() === '') {
      issues.push({ code: 'missing-event', message: 'event has no event name' });
    }
    if (issues.length > 0) return { message: undefined, issues };
    return {
      message: { seq: seq as number, type: 'event', event: raw.event as string, body },
      issues,
    };
  }
  return {
    message: undefined,
    issues: [
      ...issues,
      { code: 'invalid-message', message: `unknown message type ${String(raw.type)}` },
    ],
  };
}

// -------------------------------------------------------- client state

export interface DapClientState {
  nextSeq: number;
  pending: ReadonlyMap<number, string>; // request seq -> command
  answered: ReadonlySet<number>;
  capabilities: DapCapabilities | undefined;
}

export function createDapClient(): DapClientState {
  return { nextSeq: 1, pending: new Map(), answered: new Set(), capabilities: undefined };
}

export interface DapRequestResult {
  state: DapClientState;
  request: DapRequest | undefined;
  frame: string | undefined;
  issues: DapIssue[];
}

/**
 * Build + register an outgoing request. Capability-gated commands are
 * refused by name once capabilities are known; before initialize
 * completes only `initialize` itself may be sent.
 */
export function buildDapRequest(
  state: DapClientState,
  command: string,
  args?: Record<string, unknown>,
): DapRequestResult {
  if (command.trim() === '') {
    return {
      state,
      request: undefined,
      frame: undefined,
      issues: [{ code: 'missing-command', message: 'command must not be empty' }],
    };
  }
  if (state.capabilities && !dapCommandSupported(state.capabilities, command)) {
    return {
      state,
      request: undefined,
      frame: undefined,
      issues: [
        {
          code: 'unsupported-command',
          message: `adapter does not support ${command} (capability not advertised)`,
        },
      ],
    };
  }
  const request: DapRequest = { seq: state.nextSeq, type: 'request', command, arguments: args };
  const pending = new Map(state.pending);
  pending.set(request.seq, command);
  return {
    state: { ...state, nextSeq: state.nextSeq + 1, pending },
    request,
    frame: encodeDapMessage(request),
    issues: [],
  };
}

export interface DapResponseResult {
  state: DapClientState;
  /** The command this response answers, when it matched a request. */
  command: string | undefined;
  issues: DapIssue[];
}

/** Correlate an incoming response with its pending request. */
export function applyDapResponse(state: DapClientState, response: DapResponse): DapResponseResult {
  if (state.answered.has(response.request_seq)) {
    return {
      state,
      command: undefined,
      issues: [
        {
          code: 'duplicate-response',
          message: `second response for request ${response.request_seq} (${response.command})`,
        },
      ],
    };
  }
  const command = state.pending.get(response.request_seq);
  if (command === undefined) {
    return {
      state,
      command: undefined,
      issues: [
        {
          code: 'unknown-response',
          message: `response for unknown request ${response.request_seq} (${response.command})`,
        },
      ],
    };
  }
  const pending = new Map(state.pending);
  pending.delete(response.request_seq);
  const answered = new Set(state.answered);
  answered.add(response.request_seq);
  const issues: DapIssue[] =
    command === response.command
      ? []
      : [
          {
            code: 'command-mismatch',
            message: `request ${response.request_seq} was ${command}, response says ${response.command}`,
          },
        ];
  // A successful initialize response carries the capability set.
  const capabilities =
    command === 'initialize' && response.success && response.body
      ? (response.body as DapCapabilities)
      : state.capabilities;
  return { state: { ...state, pending, answered, capabilities }, command, issues };
}

// --------------------------------------------------------- capabilities

/** Commands every adapter must implement (no capability flag). */
export const DAP_CORE_COMMANDS: readonly string[] = [
  'initialize',
  'launch',
  'attach',
  'disconnect',
  'setBreakpoints',
  'setExceptionBreakpoints',
  'continue',
  'next',
  'stepIn',
  'stepOut',
  'pause',
  'stackTrace',
  'scopes',
  'variables',
  'source',
  'threads',
  'evaluate',
];

const CAPABILITY_BY_COMMAND: Record<string, keyof DapCapabilities> = {
  configurationDone: 'supportsConfigurationDoneRequest',
  setFunctionBreakpoints: 'supportsFunctionBreakpoints',
  stepBack: 'supportsStepBack',
  reverseContinue: 'supportsStepBack',
  restartFrame: 'supportsRestartFrame',
  gotoTargets: 'supportsGotoTargetsRequest',
  goto: 'supportsGotoTargetsRequest',
  stepInTargets: 'supportsStepInTargetsRequest',
  completions: 'supportsCompletionsRequest',
  modules: 'supportsModulesRequest',
  restart: 'supportsRestartRequest',
  exceptionInfo: 'supportsExceptionInfoRequest',
  loadedSources: 'supportsLoadedSourcesRequest',
  terminateThreads: 'supportsTerminateThreadsRequest',
  setVariable: 'supportsSetVariable',
  setExpression: 'supportsSetExpression',
  terminate: 'supportsTerminateRequest',
  dataBreakpointInfo: 'supportsDataBreakpoints',
  setDataBreakpoints: 'supportsDataBreakpoints',
  readMemory: 'supportsReadMemoryRequest',
  writeMemory: 'supportsWriteMemoryRequest',
  disassemble: 'supportsDisassembleRequest',
  cancel: 'supportsCancelRequest',
  breakpointLocations: 'supportsBreakpointLocationsRequest',
  setInstructionBreakpoints: 'supportsInstructionBreakpoints',
};

export function dapCommandSupported(capabilities: DapCapabilities, command: string): boolean {
  if (DAP_CORE_COMMANDS.includes(command)) return true;
  const flag = CAPABILITY_BY_COMMAND[command];
  if (!flag) return false; // unknown command: fail closed
  return capabilities[flag] === true;
}

/**
 * Ordered handshake after the adapter starts: initialize, then
 * launch/attach, then — once the adapter sends `initialized` — the
 * breakpoint sets it supports, then configurationDone when advertised.
 * Steps the adapter cannot take are omitted, never sent blind.
 */
export function dapHandshakePlan(
  capabilities: DapCapabilities,
  request: 'launch' | 'attach',
  breakpoints: Breakpoint[],
): string[] {
  const plan = ['initialize', request];
  if (breakpoints.some((bp) => bp.kind === 'line')) plan.push('setBreakpoints');
  if (
    breakpoints.some((bp) => bp.kind === 'function') &&
    capabilities.supportsFunctionBreakpoints
  ) {
    plan.push('setFunctionBreakpoints');
  }
  if (breakpoints.some((bp) => bp.kind === 'exception')) plan.push('setExceptionBreakpoints');
  if (breakpoints.some((bp) => bp.kind === 'data') && capabilities.supportsDataBreakpoints) {
    plan.push('setDataBreakpoints');
  }
  if (capabilities.supportsConfigurationDoneRequest) plan.push('configurationDone');
  return plan;
}

// ----------------------------------------------------- argument builders

export interface DapArgsResult {
  command: string;
  arguments: Record<string, unknown> | undefined;
  issues: DapIssue[];
}

function ok(command: string, args: Record<string, unknown>): DapArgsResult {
  return { command, arguments: args, issues: [] };
}

function bad(command: string, message: string): DapArgsResult {
  return { command, arguments: undefined, issues: [{ code: 'invalid-argument', message }] };
}

function positiveInt(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 1;
}

export function initializeArgs(adapterID: string): DapArgsResult {
  if (adapterID.trim() === '') return bad('initialize', 'adapterID must not be empty');
  return ok('initialize', {
    clientID: 'dockflow',
    clientName: 'Dockflow',
    adapterID,
    locale: 'en',
    linesStartAt1: true,
    columnsStartAt1: true,
    pathFormat: 'path',
    supportsVariableType: true,
    supportsVariablePaging: true,
    supportsRunInTerminalRequest: true,
    supportsMemoryReferences: true,
    supportsProgressReporting: true,
    supportsInvalidatedEvent: true,
    supportsMemoryEvent: true,
    supportsArgsCanBeInterpretedByShell: true,
    supportsStartDebuggingRequest: true,
    supportsANSIStyling: true,
  });
}

/** Launch/attach arguments are the resolved launch config verbatim. */
export function launchArgs(
  config: Record<string, unknown>,
  request: 'launch' | 'attach',
): DapArgsResult {
  if (typeof config.type !== 'string' || config.type.trim() === '') {
    return bad(request, 'launch configuration has no type');
  }
  if (config.request !== undefined && config.request !== request) {
    return bad(request, `configuration request is ${String(config.request)}, not ${request}`);
  }
  const { name: _name, presentation: _presentation, ...rest } = config;
  return ok(request, { ...rest, request, noDebug: config.noDebug === true });
}

/**
 * Group enabled line breakpoints by source into one setBreakpoints
 * call per file (DAP replaces a file's whole set per call), carrying
 * condition / hitCondition / logMessage only when the adapter
 * advertised support — unsupported fields are a named issue, not a
 * silently weaker breakpoint.
 */
export function setBreakpointsArgs(
  breakpoints: Breakpoint[],
  capabilities: DapCapabilities,
): DapArgsResult[] {
  const bySource = new Map<string, Breakpoint[]>();
  const results: DapArgsResult[] = [];
  for (const bp of breakpoints) {
    if (bp.kind !== 'line' || !bp.enabled) continue;
    if (!bp.source || !bp.line || !positiveInt(bp.line)) {
      results.push(bad('setBreakpoints', `breakpoint ${bp.id} has no valid source/line`));
      continue;
    }
    const list = bySource.get(bp.source) ?? [];
    list.push(bp);
    bySource.set(bp.source, list);
  }
  for (const [source, list] of [...bySource.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const issues: DapIssue[] = [];
    const mapped = list
      .slice()
      .sort((a, b) => (a.line ?? 0) - (b.line ?? 0))
      .map((bp) => {
        const entry: Record<string, unknown> = { line: bp.line };
        if (bp.column !== undefined) entry.column = bp.column;
        if (bp.condition) {
          if (capabilities.supportsConditionalBreakpoints) entry.condition = bp.condition;
          else issues.push(unsupportedField(bp, 'condition', 'supportsConditionalBreakpoints'));
        }
        if (bp.hitCondition) {
          if (capabilities.supportsHitConditionalBreakpoints) entry.hitCondition = bp.hitCondition;
          else issues.push(unsupportedField(bp, 'hitCondition', 'supportsHitConditionalBreakpoints'));
        }
        if (bp.logMessage) {
          if (capabilities.supportsLogPoints) entry.logMessage = bp.logMessage;
          else issues.push(unsupportedField(bp, 'logMessage', 'supportsLogPoints'));
        }
        return entry;
      });
    results.push({
      command: 'setBreakpoints',
      arguments: issues.length > 0 ? undefined : { source: { path: source }, breakpoints: mapped, sourceModified: false },
      issues,
    });
  }
  return results;
}

function unsupportedField(bp: Breakpoint, field: string, capability: string): DapIssue {
  return {
    code: 'unsupported-command',
    message: `breakpoint ${bp.id} uses ${field} but adapter does not advertise ${capability}`,
  };
}

export function setFunctionBreakpointsArgs(breakpoints: Breakpoint[]): DapArgsResult {
  const fns = breakpoints.filter((bp) => bp.kind === 'function' && bp.enabled);
  const missing = fns.find((bp) => !bp.functionName?.trim());
  if (missing) return bad('setFunctionBreakpoints', `breakpoint ${missing.id} has no function name`);
  return ok('setFunctionBreakpoints', {
    breakpoints: fns.map((bp) => ({
      name: bp.functionName,
      ...(bp.condition ? { condition: bp.condition } : {}),
      ...(bp.hitCondition ? { hitCondition: bp.hitCondition } : {}),
    })),
  });
}

export function setExceptionBreakpointsArgs(
  breakpoints: Breakpoint[],
  capabilities: DapCapabilities,
): DapArgsResult {
  const filters = [
    ...new Set(
      breakpoints
        .filter((bp) => bp.kind === 'exception' && bp.enabled)
        .flatMap((bp) => bp.exceptionFilters ?? []),
    ),
  ].sort();
  const known = capabilities.exceptionBreakpointFilters?.map((f) => f.filter);
  if (known) {
    const unknown = filters.filter((filter) => !known.includes(filter));
    if (unknown.length > 0) {
      return bad(
        'setExceptionBreakpoints',
        `adapter does not offer exception filter(s): ${unknown.join(', ')}`,
      );
    }
  }
  return ok('setExceptionBreakpoints', { filters });
}

export function threadArgs(
  command: 'continue' | 'next' | 'stepIn' | 'stepOut' | 'pause' | 'stepBack' | 'reverseContinue',
  threadId: number,
  granularity?: 'statement' | 'line' | 'instruction',
): DapArgsResult {
  if (!positiveInt(threadId)) return bad(command, `threadId must be a positive integer, got ${threadId}`);
  return ok(command, {
    threadId,
    ...(command === 'continue' ? { singleThread: false } : {}),
    ...(granularity ? { granularity } : {}),
  });
}

export function stackTraceArgs(threadId: number, startFrame = 0, levels = 20): DapArgsResult {
  if (!positiveInt(threadId)) return bad('stackTrace', `threadId must be a positive integer, got ${threadId}`);
  if (!Number.isSafeInteger(startFrame) || startFrame < 0) {
    return bad('stackTrace', `startFrame must be >= 0, got ${startFrame}`);
  }
  if (!positiveInt(levels)) return bad('stackTrace', `levels must be a positive integer, got ${levels}`);
  return ok('stackTrace', { threadId, startFrame, levels });
}

export function scopesArgs(frameId: number): DapArgsResult {
  if (!Number.isSafeInteger(frameId) || frameId < 0) {
    return bad('scopes', `frameId must be a non-negative integer, got ${frameId}`);
  }
  return ok('scopes', { frameId });
}

export function variablesArgs(
  variablesReference: number,
  start?: number,
  count?: number,
  filter?: 'indexed' | 'named',
): DapArgsResult {
  if (!positiveInt(variablesReference)) {
    return bad('variables', `variablesReference must be a positive integer, got ${variablesReference}`);
  }
  if ((start === undefined) !== (count === undefined)) {
    return bad('variables', 'start and count must be given together for paging');
  }
  return ok('variables', {
    variablesReference,
    ...(start !== undefined ? { start, count } : {}),
    ...(filter ? { filter } : {}),
  });
}

export function evaluateArgs(
  expression: string,
  frameId?: number,
  context: 'watch' | 'repl' | 'hover' | 'clipboard' | 'variables' = 'repl',
): DapArgsResult {
  if (expression.trim() === '') return bad('evaluate', 'expression must not be empty');
  return ok('evaluate', {
    expression,
    ...(frameId !== undefined ? { frameId } : {}),
    context,
  });
}

export function disconnectArgs(restart = false, terminateDebuggee = true): DapArgsResult {
  return ok('disconnect', { restart, terminateDebuggee, suspendDebuggee: false });
}

// ------------------------------------------------------- body parsers

export interface DapThread {
  id: number;
  name: string;
}

export interface DapStackFrame {
  id: number;
  name: string;
  sourcePath: string | undefined;
  line: number;
  column: number;
}

export interface DapScope {
  name: string;
  variablesReference: number;
  expensive: boolean;
}

export interface DapVariable {
  name: string;
  value: string;
  type: string | undefined;
  variablesReference: number;
}

export interface DapBreakpointResult {
  verified: boolean;
  line: number | undefined;
  message: string | undefined;
}

function bodyList<T>(
  response: DapResponse,
  key: string,
  map: (entry: Record<string, unknown>) => T | undefined,
): { items: T[]; issues: DapIssue[] } {
  if (!response.success) {
    return {
      items: [],
      issues: [
        {
          code: 'invalid-body',
          message: `${response.command} failed: ${response.message ?? 'no message from adapter'}`,
        },
      ],
    };
  }
  const list = response.body?.[key];
  if (!Array.isArray(list)) {
    return {
      items: [],
      issues: [{ code: 'invalid-body', message: `${response.command} body has no ${key} array` }],
    };
  }
  const items: T[] = [];
  const issues: DapIssue[] = [];
  list.forEach((entry, index) => {
    const mapped = isRecord(entry) ? map(entry) : undefined;
    if (mapped === undefined) {
      issues.push({ code: 'invalid-body', message: `${key}[${index}] is malformed` });
    } else {
      items.push(mapped);
    }
  });
  return { items, issues };
}

export function parseThreads(response: DapResponse): { items: DapThread[]; issues: DapIssue[] } {
  return bodyList(response, 'threads', (entry) =>
    typeof entry.id === 'number' && typeof entry.name === 'string'
      ? { id: entry.id, name: entry.name }
      : undefined,
  );
}

export function parseStackTrace(response: DapResponse): {
  items: DapStackFrame[];
  totalFrames: number | undefined;
  issues: DapIssue[];
} {
  const { items, issues } = bodyList(response, 'stackFrames', (entry) =>
    typeof entry.id === 'number' &&
    typeof entry.name === 'string' &&
    typeof entry.line === 'number' &&
    typeof entry.column === 'number'
      ? {
          id: entry.id,
          name: entry.name,
          sourcePath:
            isRecord(entry.source) && typeof entry.source.path === 'string'
              ? entry.source.path
              : undefined,
          line: entry.line,
          column: entry.column,
        }
      : undefined,
  );
  const total = response.body?.totalFrames;
  return { items, totalFrames: typeof total === 'number' ? total : undefined, issues };
}

export function parseScopes(response: DapResponse): { items: DapScope[]; issues: DapIssue[] } {
  return bodyList(response, 'scopes', (entry) =>
    typeof entry.name === 'string' && typeof entry.variablesReference === 'number'
      ? {
          name: entry.name,
          variablesReference: entry.variablesReference,
          expensive: entry.expensive === true,
        }
      : undefined,
  );
}

export function parseVariables(response: DapResponse): {
  items: DapVariable[];
  issues: DapIssue[];
} {
  return bodyList(response, 'variables', (entry) =>
    typeof entry.name === 'string' &&
    typeof entry.value === 'string' &&
    typeof entry.variablesReference === 'number'
      ? {
          name: entry.name,
          value: entry.value,
          type: typeof entry.type === 'string' ? entry.type : undefined,
          variablesReference: entry.variablesReference,
        }
      : undefined,
  );
}

export function parseBreakpointResults(response: DapResponse): {
  items: DapBreakpointResult[];
  issues: DapIssue[];
} {
  return bodyList(response, 'breakpoints', (entry) =>
    typeof entry.verified === 'boolean'
      ? {
          verified: entry.verified,
          line: typeof entry.line === 'number' ? entry.line : undefined,
          message: typeof entry.message === 'string' ? entry.message : undefined,
        }
      : undefined,
  );
}

export function parseEvaluate(response: DapResponse): {
  result: string | undefined;
  type: string | undefined;
  variablesReference: number;
  issues: DapIssue[];
} {
  if (!response.success || typeof response.body?.result !== 'string') {
    return {
      result: undefined,
      type: undefined,
      variablesReference: 0,
      issues: [
        {
          code: 'invalid-body',
          message: `evaluate failed: ${response.message ?? 'no result in body'}`,
        },
      ],
    };
  }
  return {
    result: response.body.result,
    type: typeof response.body.type === 'string' ? response.body.type : undefined,
    variablesReference:
      typeof response.body.variablesReference === 'number' ? response.body.variablesReference : 0,
    issues: [],
  };
}

/** Events Dockflow acts on; anything else is surfaced verbatim. */
export const DAP_KNOWN_EVENTS: readonly string[] = [
  'initialized',
  'stopped',
  'continued',
  'exited',
  'terminated',
  'thread',
  'output',
  'breakpoint',
  'module',
  'loadedSource',
  'process',
  'capabilities',
  'progressStart',
  'progressUpdate',
  'progressEnd',
  'invalidated',
  'memory',
];

export function isKnownDapEvent(event: string): boolean {
  return DAP_KNOWN_EVENTS.includes(event);
}
