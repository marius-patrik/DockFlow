/**
 * Debug disassembly (VS Code parity §12, PLAN 45): the model behind
 * VS Code's Disassembly view — the instructions a debug adapter
 * returns for DAP `disassemble`, the instruction breakpoints set in
 * its gutter (`setInstructionBreakpoints`), and the rows the view
 * renders around the current instruction. Pure, shared client/server;
 * sending the DAP requests and rendering the view remain. The queued
 * session/adapter/toolbar/commands slices cover lifecycle, wire
 * framing, stepping buttons and command dispatch; none of them model
 * disassembled instructions or instruction breakpoints.
 *
 * Fail-closed with named issues: an instruction with no parseable
 * address or no text is reported and dropped, never rendered at a
 * guessed address; a disassemble or instruction-breakpoint request
 * the adapter never declared support for is refused by name, never
 * sent; duplicate instruction breakpoints at one address collapse to
 * the first, with the duplicate named.
 */

/** DAP `DisassembledInstruction.presentationHint`. */
export type InstructionPresentationHint = 'normal' | 'invalid';

export interface DisassembledInstruction {
  /** Adapter address string as sent, e.g. '0x00007ff612340000'. */
  address: string;
  /** Parsed address; the identity rows and breakpoints key on. */
  addressValue: bigint;
  /** Raw bytes, e.g. '48 89 d8'; absent when the adapter omits them. */
  instructionBytes?: string | undefined;
  /** Instruction text, e.g. 'mov rax, rbx'. */
  instruction: string;
  /** Symbol the instruction belongs to, when resolved. */
  symbol?: string | undefined;
  /** Source path the instruction maps back to, when known. */
  sourcePath?: string | undefined;
  /** DAP sourceReference for adapter-served source; 0/absent = none. */
  sourceReference?: number | undefined;
  /** 1-based source line/column the instruction maps to. */
  line?: number | undefined;
  column?: number | undefined;
  endLine?: number | undefined;
  endColumn?: number | undefined;
  presentationHint: InstructionPresentationHint;
}

export interface DisassemblyIssue {
  code:
    | 'not-a-list'
    | 'not-an-object'
    | 'missing-address'
    | 'invalid-address'
    | 'missing-instruction'
    | 'duplicate-address'
    | 'invalid-line'
    | 'invalid-source-reference'
    | 'truncated';
  message: string;
  /** Index in the adapter payload, when the issue is per-entry. */
  index?: number | undefined;
}

/** Hard cap on one disassembly payload; the view pages by request. */
export const MAX_DISASSEMBLED_INSTRUCTIONS = 4096;
/** Hard cap on one `disassemble` request's instructionCount. */
export const MAX_DISASSEMBLE_COUNT = 1024;

const MAX_ADDRESS = (1n << 64n) - 1n;

/**
 * Parse a DAP instruction address: `0x` hex or decimal, unsigned,
 * at most 64 bits. Null for anything else — never a guessed address.
 */
export function parseInstructionAddress(text: string): bigint | null {
  const trimmed = text.trim();
  let value: bigint;
  if (/^0[xX][0-9a-fA-F]+$/.test(trimmed)) {
    value = BigInt(trimmed);
  } else if (/^\d+$/.test(trimmed)) {
    value = BigInt(trimmed);
  } else {
    return null;
  }
  return value <= MAX_ADDRESS ? value : null;
}

/** Canonical `0x…` rendering, zero-padded to `width` hex digits. */
export function formatInstructionAddress(value: bigint, width = 0): string {
  if (value < 0n || value > MAX_ADDRESS) return '0x0';
  return `0x${value.toString(16).padStart(Math.max(0, width), '0')}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value : undefined;
}

function optionalPositiveInt(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 ? value : undefined;
}

/**
 * Normalise an adapter `disassemble` response body defensively:
 * junk entries are dropped with a named issue, unknown keys are
 * ignored, order is the adapter's (address order is its contract),
 * and the payload cap is honoured with a `truncated` issue.
 */
export function normalizeDisassembly(raw: unknown): {
  instructions: DisassembledInstruction[];
  issues: DisassemblyIssue[];
} {
  const issues: DisassemblyIssue[] = [];
  const list = isRecord(raw) ? raw.instructions : raw;
  if (!Array.isArray(list)) {
    return {
      instructions: [],
      issues: [{ code: 'not-a-list', message: 'Disassembly payload has no instructions list' }],
    };
  }
  const instructions: DisassembledInstruction[] = [];
  const seen = new Set<bigint>();
  for (let index = 0; index < list.length; index++) {
    if (instructions.length >= MAX_DISASSEMBLED_INSTRUCTIONS) {
      issues.push({
        code: 'truncated',
        message: `Disassembly payload truncated at ${MAX_DISASSEMBLED_INSTRUCTIONS} instructions`,
        index,
      });
      break;
    }
    const entry: unknown = list[index];
    if (!isRecord(entry)) {
      issues.push({
        code: 'not-an-object',
        message: `Instruction ${index} is not an object`,
        index,
      });
      continue;
    }
    const address = optionalString(entry.address);
    if (address === undefined) {
      issues.push({
        code: 'missing-address',
        message: `Instruction ${index} has no address`,
        index,
      });
      continue;
    }
    const addressValue = parseInstructionAddress(address);
    if (addressValue === null) {
      issues.push({
        code: 'invalid-address',
        message: `Instruction ${index} address does not parse: ${address}`,
        index,
      });
      continue;
    }
    const instruction = optionalString(entry.instruction);
    if (instruction === undefined) {
      issues.push({
        code: 'missing-instruction',
        message: `Instruction ${index} at ${address} has no text`,
        index,
      });
      continue;
    }
    if (seen.has(addressValue)) {
      issues.push({
        code: 'duplicate-address',
        message: `Duplicate instruction address: ${address}`,
        index,
      });
      continue;
    }
    seen.add(addressValue);
    const line = optionalPositiveInt(entry.line);
    if (entry.line !== undefined && line === undefined) {
      issues.push({
        code: 'invalid-line',
        message: `Instruction ${index} at ${address} has no valid 1-based line`,
        index,
      });
    }
    const location = isRecord(entry.location) ? entry.location : undefined;
    const sourceReference = optionalPositiveInt(location?.sourceReference);
    if (
      location?.sourceReference !== undefined &&
      location.sourceReference !== 0 &&
      sourceReference === undefined
    ) {
      issues.push({
        code: 'invalid-source-reference',
        message: `Instruction ${index} at ${address} has an invalid sourceReference`,
        index,
      });
    }
    instructions.push({
      address,
      addressValue,
      instructionBytes: optionalString(entry.instructionBytes),
      instruction,
      symbol: optionalString(entry.symbol),
      sourcePath: optionalString(location?.path),
      sourceReference,
      line,
      column: optionalPositiveInt(entry.column),
      endLine: optionalPositiveInt(entry.endLine),
      endColumn: optionalPositiveInt(entry.endColumn),
      presentationHint: entry.presentationHint === 'invalid' ? 'invalid' : 'normal',
    });
  }
  return { instructions, issues };
}

export interface DisassemblyCapabilities {
  supportsDisassembleRequest?: boolean | undefined;
  supportsInstructionBreakpoints?: boolean | undefined;
  /** DAP `supportsConditionalBreakpoints`-style gate for conditions. */
  supportsConditionalInstructionBreakpoints?: boolean | undefined;
}

export interface DisassembleRequest {
  /** DAP memoryReference: usually the current frame's instruction pointer. */
  memoryReference: string;
  /** Byte offset from memoryReference; may be negative. */
  offset?: number | undefined;
  /** Instruction offset from memoryReference; may be negative. */
  instructionOffset?: number | undefined;
  instructionCount: number;
  resolveSymbols?: boolean | undefined;
}

export type DisassemblePlan =
  | {
      ok: true;
      command: 'disassemble';
      arguments: {
        memoryReference: string;
        offset?: number;
        instructionOffset?: number;
        instructionCount: number;
        resolveSymbols?: boolean;
      };
    }
  | {
      ok: false;
      reason:
        | 'unsupported'
        | 'missing-memory-reference'
        | 'invalid-instruction-count'
        | 'invalid-offset';
      message: string;
    };

/** Plan a DAP `disassemble` request; refused by name when unsupported. */
export function planDisassemble(
  request: DisassembleRequest,
  capabilities: DisassemblyCapabilities,
): DisassemblePlan {
  if (!capabilities.supportsDisassembleRequest) {
    return {
      ok: false,
      reason: 'unsupported',
      message: 'Adapter does not declare supportsDisassembleRequest',
    };
  }
  if (!request.memoryReference?.trim()) {
    return {
      ok: false,
      reason: 'missing-memory-reference',
      message: 'Disassemble needs a memoryReference',
    };
  }
  if (
    !Number.isInteger(request.instructionCount) ||
    request.instructionCount < 1 ||
    request.instructionCount > MAX_DISASSEMBLE_COUNT
  ) {
    return {
      ok: false,
      reason: 'invalid-instruction-count',
      message: `instructionCount must be 1..${MAX_DISASSEMBLE_COUNT}, got ${request.instructionCount}`,
    };
  }
  for (const [name, value] of [
    ['offset', request.offset],
    ['instructionOffset', request.instructionOffset],
  ] as const) {
    if (value !== undefined && !Number.isInteger(value)) {
      return { ok: false, reason: 'invalid-offset', message: `${name} must be an integer` };
    }
  }
  return {
    ok: true,
    command: 'disassemble',
    arguments: {
      memoryReference: request.memoryReference,
      ...(request.offset !== undefined ? { offset: request.offset } : {}),
      ...(request.instructionOffset !== undefined
        ? { instructionOffset: request.instructionOffset }
        : {}),
      instructionCount: request.instructionCount,
      ...(request.resolveSymbols !== undefined ? { resolveSymbols: request.resolveSymbols } : {}),
    },
  };
}

export interface InstructionBreakpoint {
  id: string;
  /** Address string the breakpoint is set at (DAP instructionReference). */
  instructionReference: string;
  /** Byte offset from instructionReference. */
  offset?: number | undefined;
  enabled: boolean;
  condition?: string | undefined;
  hitCondition?: string | undefined;
}

export interface InstructionBreakpointIssue {
  code:
    | 'missing-id'
    | 'duplicate-id'
    | 'invalid-address'
    | 'duplicate-address'
    | 'invalid-offset'
    | 'condition-unsupported';
  message: string;
  id?: string | undefined;
}

/** Effective address of an instruction breakpoint; null when unparseable. */
export function instructionBreakpointAddress(bp: InstructionBreakpoint): bigint | null {
  const base = parseInstructionAddress(bp.instructionReference ?? '');
  if (base === null) return null;
  const offset = bp.offset ?? 0;
  if (!Number.isInteger(offset)) return null;
  const value = base + BigInt(offset);
  return value >= 0n && value <= MAX_ADDRESS ? value : null;
}

/** Validate an instruction-breakpoint set; every problem is named. */
export function validateInstructionBreakpoints(
  breakpoints: InstructionBreakpoint[],
  capabilities: DisassemblyCapabilities = {},
): InstructionBreakpointIssue[] {
  const issues: InstructionBreakpointIssue[] = [];
  const ids = new Set<string>();
  const addresses = new Set<bigint>();
  for (const bp of breakpoints) {
    if (!bp.id) {
      issues.push({ code: 'missing-id', message: 'Instruction breakpoint has no id' });
      continue;
    }
    if (ids.has(bp.id)) {
      issues.push({
        code: 'duplicate-id',
        message: `Duplicate instruction breakpoint id: ${bp.id}`,
        id: bp.id,
      });
    }
    ids.add(bp.id);
    if (bp.offset !== undefined && !Number.isInteger(bp.offset)) {
      issues.push({
        code: 'invalid-offset',
        message: `Instruction breakpoint ${bp.id} offset is not an integer`,
        id: bp.id,
      });
      continue;
    }
    const address = instructionBreakpointAddress(bp);
    if (address === null) {
      issues.push({
        code: 'invalid-address',
        message: `Instruction breakpoint ${bp.id} address does not parse: ${bp.instructionReference}`,
        id: bp.id,
      });
      continue;
    }
    if (addresses.has(address)) {
      issues.push({
        code: 'duplicate-address',
        message: `Duplicate instruction breakpoint at ${formatInstructionAddress(address)}`,
        id: bp.id,
      });
    }
    addresses.add(address);
    if (
      (bp.condition !== undefined || bp.hitCondition !== undefined) &&
      !capabilities.supportsConditionalInstructionBreakpoints
    ) {
      issues.push({
        code: 'condition-unsupported',
        message: `Instruction breakpoint ${bp.id} is conditional but the adapter does not declare support`,
        id: bp.id,
      });
    }
  }
  return issues;
}

export type SetInstructionBreakpointsPlan =
  | {
      ok: true;
      command: 'setInstructionBreakpoints';
      arguments: {
        breakpoints: {
          instructionReference: string;
          offset?: number;
          condition?: string;
          hitCondition?: string;
        }[];
      };
      /** Ids sent, positional with the adapter's answer. */
      sentIds: string[];
    }
  | {
      ok: false;
      reason: 'unsupported' | 'invalid';
      message: string;
      issues: InstructionBreakpointIssue[];
    };

/**
 * Plan DAP `setInstructionBreakpoints`: enabled breakpoints only,
 * in list order (the adapter answers positionally). An invalid set
 * is refused whole, never partially armed.
 */
export function planSetInstructionBreakpoints(
  breakpoints: InstructionBreakpoint[],
  capabilities: DisassemblyCapabilities,
): SetInstructionBreakpointsPlan {
  if (!capabilities.supportsInstructionBreakpoints) {
    return {
      ok: false,
      reason: 'unsupported',
      message: 'Adapter does not declare supportsInstructionBreakpoints',
      issues: [],
    };
  }
  const issues = validateInstructionBreakpoints(breakpoints, capabilities);
  if (issues.length > 0) {
    return {
      ok: false,
      reason: 'invalid',
      message: `Instruction breakpoint set is invalid: ${issues[0]?.message}`,
      issues,
    };
  }
  const enabled = breakpoints.filter((bp) => bp.enabled);
  return {
    ok: true,
    command: 'setInstructionBreakpoints',
    arguments: {
      breakpoints: enabled.map((bp) => ({
        instructionReference: bp.instructionReference,
        ...(bp.offset !== undefined ? { offset: bp.offset } : {}),
        ...(bp.condition !== undefined ? { condition: bp.condition } : {}),
        ...(bp.hitCondition !== undefined ? { hitCondition: bp.hitCondition } : {}),
      })),
    },
    sentIds: enabled.map((bp) => bp.id),
  };
}

/**
 * Gutter toggle at an address: removes the breakpoint already there
 * (address identity, so '0x10' and '16' are one), otherwise appends
 * an enabled one. An unparseable address changes nothing.
 */
export function toggleInstructionBreakpoint(
  breakpoints: InstructionBreakpoint[],
  address: string,
  makeId: (address: bigint) => string,
): { breakpoints: InstructionBreakpoint[]; action: 'added' | 'removed' | 'refused' } {
  const value = parseInstructionAddress(address);
  if (value === null) return { breakpoints, action: 'refused' };
  const existing = breakpoints.find((bp) => instructionBreakpointAddress(bp) === value);
  if (existing) {
    return { breakpoints: breakpoints.filter((bp) => bp !== existing), action: 'removed' };
  }
  return {
    breakpoints: [
      ...breakpoints,
      { id: makeId(value), instructionReference: formatInstructionAddress(value), enabled: true },
    ],
    action: 'added',
  };
}

export interface DisassemblyRow {
  address: string;
  addressValue: bigint;
  /** `0x…  bytes  symbol: instruction` label for the view row. */
  label: string;
  isCurrent: boolean;
  hasBreakpoint: boolean;
  breakpointEnabled: boolean;
  presentationHint: InstructionPresentationHint;
  /** `path:line` the row maps back to, when the adapter said so. */
  sourceLabel?: string | undefined;
}

/**
 * Rows for the Disassembly view: current-instruction and breakpoint
 * gutter state resolved by parsed address, labels composed once so
 * rendering never re-derives them.
 */
export function disassemblyRows(
  instructions: DisassembledInstruction[],
  options: {
    currentAddress?: string | undefined;
    breakpoints?: InstructionBreakpoint[] | undefined;
    showBytes?: boolean | undefined;
  } = {},
): DisassemblyRow[] {
  const current =
    options.currentAddress !== undefined ? parseInstructionAddress(options.currentAddress) : null;
  const byAddress = new Map<bigint, InstructionBreakpoint>();
  for (const bp of options.breakpoints ?? []) {
    const address = instructionBreakpointAddress(bp);
    if (address !== null && !byAddress.has(address)) byAddress.set(address, bp);
  }
  const width = instructions.reduce(
    (max, instruction) => Math.max(max, instruction.addressValue.toString(16).length),
    0,
  );
  return instructions.map((instruction) => {
    const bp = byAddress.get(instruction.addressValue);
    const parts = [formatInstructionAddress(instruction.addressValue, width)];
    if (options.showBytes && instruction.instructionBytes) parts.push(instruction.instructionBytes);
    parts.push(
      instruction.symbol
        ? `${instruction.symbol}: ${instruction.instruction}`
        : instruction.instruction,
    );
    return {
      address: instruction.address,
      addressValue: instruction.addressValue,
      label: parts.join('  '),
      isCurrent: current !== null && instruction.addressValue === current,
      hasBreakpoint: bp !== undefined,
      breakpointEnabled: bp?.enabled ?? false,
      presentationHint: instruction.presentationHint,
      sourceLabel:
        instruction.sourcePath !== undefined
          ? instruction.line !== undefined
            ? `${instruction.sourcePath}:${instruction.line}`
            : instruction.sourcePath
          : undefined,
    };
  });
}

/**
 * The window of instructions shown around the current one when the
 * view opens or steps: `before` rows above, `after` below, clamped
 * at the payload edges. Null when the current address is absent —
 * the caller re-requests disassembly instead of guessing a window.
 */
export function disassemblyWindow(
  instructions: DisassembledInstruction[],
  currentAddress: string,
  before: number,
  after: number,
): DisassembledInstruction[] | null {
  const current = parseInstructionAddress(currentAddress);
  if (current === null) return null;
  const index = instructions.findIndex((instruction) => instruction.addressValue === current);
  if (index === -1) return null;
  const start = Math.max(0, index - Math.max(0, Math.trunc(before)));
  const end = Math.min(instructions.length, index + Math.max(0, Math.trunc(after)) + 1);
  return instructions.slice(start, end);
}
