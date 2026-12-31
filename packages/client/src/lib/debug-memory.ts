/**
 * Debug memory (VS Code parity §12, PLAN 45): the engine behind viewing
 * and editing debuggee memory — DAP `readMemory`/`writeMemory` request
 * planning, base64 payload codecs, hex-view rows, changed-byte ranges
 * and `memory` event invalidation. Pure, shared client/server; the hex
 * editor surface and adapter transport remain.
 *
 * Fail-closed with named refusals: a read/write is planned only when
 * the adapter advertises the matching capability, the memory reference
 * is non-empty and the range is bounded. Malformed base64/hex/address
 * input is refused by name, never silently truncated or zero-filled —
 * unreadable bytes stay explicitly unreadable.
 */

/** Largest single read/write this engine will plan (1 MiB). */
export const MAX_MEMORY_TRANSFER = 1024 * 1024;

export interface MemoryCapabilities {
  supportsReadMemoryRequest?: boolean | undefined;
  supportsWriteMemoryRequest?: boolean | undefined;
}

export type MemoryRefusal =
  | 'read-memory-unsupported'
  | 'write-memory-unsupported'
  | 'missing-memory-reference'
  | 'invalid-offset'
  | 'invalid-count'
  | 'transfer-too-large'
  | 'empty-write'
  | 'invalid-base64'
  | 'invalid-hex'
  | 'invalid-address'
  | 'invalid-bytes-per-row';

export type MemoryPlan<T> =
  { ok: true; value: T } | { ok: false; reason: MemoryRefusal; message: string };

function refuse<T>(reason: MemoryRefusal, message: string): MemoryPlan<T> {
  return { ok: false, reason, message };
}

// ---------------------------------------------------------------- addresses

/**
 * Parse a memory address as written by adapters/users: `0x…` hex or
 * decimal. Returns null for anything else (signs, fractions, junk,
 * empty) — addresses are unsigned and exact (BigInt, no float loss).
 */
export function parseMemoryAddress(text: string): bigint | null {
  const trimmed = text.trim();
  if (/^0[xX][0-9a-fA-F]+$/.test(trimmed)) return BigInt(trimmed);
  if (/^\d+$/.test(trimmed)) return BigInt(trimmed);
  return null;
}

/** Canonical `0x…` rendering, zero-padded to at least `width` digits. */
export function formatMemoryAddress(address: bigint, width = 8): string {
  if (address < 0n) return `-${formatMemoryAddress(-address, width)}`;
  return `0x${address.toString(16).padStart(Math.max(1, width), '0')}`;
}

// ------------------------------------------------------------------- base64

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const BASE64_VALUES = new Map([...BASE64_ALPHABET].map((char, index) => [char, index]));

/** Encode bytes as DAP `data` (base64). Pure — no Buffer/atob needed. */
export function encodeMemoryData(bytes: readonly number[]): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i] ?? 0;
    const b = bytes[i + 1];
    const c = bytes[i + 2];
    out += BASE64_ALPHABET[a >> 2];
    out += BASE64_ALPHABET[((a & 0x03) << 4) | ((b ?? 0) >> 4)];
    out += b === undefined ? '=' : BASE64_ALPHABET[((b & 0x0f) << 2) | ((c ?? 0) >> 6)];
    out += c === undefined ? '=' : BASE64_ALPHABET[c & 0x3f];
  }
  return out;
}

/**
 * Decode DAP `data` (base64) strictly: length multiple of 4, alphabet
 * only, padding only at the end (max 2). Null when malformed.
 */
export function decodeMemoryData(data: string): number[] | null {
  if (data.length % 4 !== 0) return null;
  const padding = data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0;
  const body = padding ? data.slice(0, -padding) : data;
  if (body.includes('=')) return null;
  const bytes: number[] = [];
  let accumulator = 0;
  let bits = 0;
  for (const char of body) {
    const value = BASE64_VALUES.get(char);
    if (value === undefined) return null;
    accumulator = (accumulator << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((accumulator >> bits) & 0xff);
    }
  }
  if (bytes.length !== (data.length / 4) * 3 - padding) return null;
  return bytes;
}

// ---------------------------------------------------------------------- hex

/**
 * Parse user-entered hex bytes for a write: whitespace/comma separated
 * or continuous, each byte optionally `0x`-prefixed (`de ad be ef`,
 * `deadbeef`, `0xde, 0xad`). Odd nibble counts and junk refuse.
 */
export function parseHexBytes(text: string): MemoryPlan<number[]> {
  const tokens = text
    .split(/[\s,]+/)
    .map((token) => token.replace(/^0[xX]/, ''))
    .filter((token) => token.length > 0);
  if (tokens.length === 0) return refuse('empty-write', 'no hex bytes given');
  const joined = tokens.join('');
  if (!/^[0-9a-fA-F]+$/.test(joined) || joined.length % 2 !== 0) {
    return refuse('invalid-hex', `"${text}" is not whole hex bytes`);
  }
  const bytes: number[] = [];
  for (let i = 0; i < joined.length; i += 2) {
    bytes.push(Number.parseInt(joined.slice(i, i + 2), 16));
  }
  return { ok: true, value: bytes };
}

// ------------------------------------------------------------ request plans

export interface ReadMemoryRequest {
  command: 'readMemory';
  arguments: { memoryReference: string; offset: number; count: number };
}

export interface WriteMemoryRequest {
  command: 'writeMemory';
  arguments: {
    memoryReference: string;
    offset: number;
    allowPartial: boolean;
    data: string;
  };
}

function checkRange(memoryReference: string, offset: number, count: number): MemoryRefusal | null {
  if (!memoryReference.trim()) return 'missing-memory-reference';
  if (!Number.isSafeInteger(offset)) return 'invalid-offset';
  if (!Number.isSafeInteger(count) || count < 1) return 'invalid-count';
  if (count > MAX_MEMORY_TRANSFER) return 'transfer-too-large';
  return null;
}

/** Plan a DAP `readMemory`; refuses without the adapter capability. */
export function planReadMemory(input: {
  memoryReference: string;
  offset?: number | undefined;
  count: number;
  capabilities: MemoryCapabilities;
}): MemoryPlan<ReadMemoryRequest> {
  if (!input.capabilities.supportsReadMemoryRequest) {
    return refuse(
      'read-memory-unsupported',
      'adapter does not advertise supportsReadMemoryRequest',
    );
  }
  const offset = input.offset ?? 0;
  const bad = checkRange(input.memoryReference, offset, input.count);
  if (bad) return refuse(bad, `readMemory refused: ${bad}`);
  return {
    ok: true,
    value: {
      command: 'readMemory',
      arguments: {
        memoryReference: input.memoryReference,
        offset,
        count: input.count,
      },
    },
  };
}

/**
 * Split a large read into bounded chunk plans (hex-editor paging):
 * consecutive offsets, last chunk short. Empty when count < 1 or the
 * chunk size is not a positive integer.
 */
export function chunkReadOffsets(
  count: number,
  chunkSize: number,
): { offset: number; count: number }[] {
  if (
    !Number.isSafeInteger(count) ||
    count < 1 ||
    !Number.isSafeInteger(chunkSize) ||
    chunkSize < 1
  ) {
    return [];
  }
  const chunks: { offset: number; count: number }[] = [];
  for (let offset = 0; offset < count; offset += chunkSize) {
    chunks.push({ offset, count: Math.min(chunkSize, count - offset) });
  }
  return chunks;
}

/** Plan a DAP `writeMemory` from raw bytes; capability-gated. */
export function planWriteMemory(input: {
  memoryReference: string;
  offset?: number | undefined;
  bytes: readonly number[];
  allowPartial?: boolean | undefined;
  capabilities: MemoryCapabilities;
}): MemoryPlan<WriteMemoryRequest> {
  if (!input.capabilities.supportsWriteMemoryRequest) {
    return refuse(
      'write-memory-unsupported',
      'adapter does not advertise supportsWriteMemoryRequest',
    );
  }
  if (input.bytes.length === 0) {
    return refuse('empty-write', 'writeMemory with no bytes');
  }
  if (input.bytes.some((byte) => !Number.isInteger(byte) || byte < 0 || byte > 255)) {
    return refuse('invalid-hex', 'write bytes must be integers 0-255');
  }
  const offset = input.offset ?? 0;
  const bad = checkRange(input.memoryReference, offset, input.bytes.length);
  if (bad) return refuse(bad, `writeMemory refused: ${bad}`);
  return {
    ok: true,
    value: {
      command: 'writeMemory',
      arguments: {
        memoryReference: input.memoryReference,
        offset,
        allowPartial: input.allowPartial ?? false,
        data: encodeMemoryData(input.bytes),
      },
    },
  };
}

// --------------------------------------------------------------- read result

export interface MemorySnapshot {
  /** Address of the first requested byte, as the adapter reported it. */
  address: bigint;
  /** Decoded bytes; shorter than requested when the tail is unreadable. */
  bytes: number[];
  /** Bytes before `bytes` the adapter could not read (DAP field). */
  unreadableBytes: number;
}

/**
 * Validate a DAP `readMemory` response body. A missing `data` means
 * the whole range was unreadable — kept explicit, never zero-filled.
 */
export function decodeReadMemoryResponse(body: {
  address: string;
  unreadableBytes?: number | undefined;
  data?: string | undefined;
}): MemoryPlan<MemorySnapshot> {
  const address = parseMemoryAddress(body.address);
  if (address === null) {
    return refuse('invalid-address', `adapter address "${body.address}" unparseable`);
  }
  const unreadableBytes = body.unreadableBytes ?? 0;
  if (!Number.isSafeInteger(unreadableBytes) || unreadableBytes < 0) {
    return refuse('invalid-count', 'unreadableBytes must be a non-negative integer');
  }
  if (body.data === undefined) {
    return { ok: true, value: { address, bytes: [], unreadableBytes } };
  }
  const bytes = decodeMemoryData(body.data);
  if (bytes === null) {
    return refuse('invalid-base64', 'readMemory data is not valid base64');
  }
  return { ok: true, value: { address, bytes, unreadableBytes } };
}

// ----------------------------------------------------------------- hex rows

export interface MemoryRow {
  /** Byte offset of the row start within the snapshot. */
  offset: number;
  /** Formatted address of the row start. */
  address: string;
  /** Two-digit hex per byte; `??` for unreadable slots. */
  hex: string[];
  /** Printable ASCII per byte, `.` otherwise, `?` when unreadable. */
  ascii: string;
}

/**
 * Hex-editor rows for a snapshot. Unreadable leading bytes render as
 * `??`/`?` slots so offsets stay truthful; the final row is short,
 * never padded with invented bytes.
 */
export function memoryRows(snapshot: MemorySnapshot, bytesPerRow = 16): MemoryPlan<MemoryRow[]> {
  if (!Number.isSafeInteger(bytesPerRow) || bytesPerRow < 1 || bytesPerRow > 64) {
    return refuse('invalid-bytes-per-row', 'bytesPerRow must be 1-64');
  }
  const total = snapshot.unreadableBytes + snapshot.bytes.length;
  const rows: MemoryRow[] = [];
  for (let start = 0; start < total; start += bytesPerRow) {
    const hex: string[] = [];
    let ascii = '';
    for (let i = start; i < Math.min(start + bytesPerRow, total); i += 1) {
      if (i < snapshot.unreadableBytes) {
        hex.push('??');
        ascii += '?';
      } else {
        const byte = snapshot.bytes[i - snapshot.unreadableBytes] ?? 0;
        hex.push(byte.toString(16).padStart(2, '0'));
        ascii += byte >= 0x20 && byte <= 0x7e ? String.fromCharCode(byte) : '.';
      }
    }
    rows.push({
      offset: start,
      address: formatMemoryAddress(snapshot.address + BigInt(start)),
      hex,
      ascii,
    });
  }
  return { ok: true, value: rows };
}

// ------------------------------------------------------- change + invalidation

export interface ByteRange {
  /** Inclusive start offset. */
  start: number;
  /** Exclusive end offset. */
  end: number;
}

/** Contiguous ranges where `after` differs from `before` (highlight). */
export function changedByteRanges(
  before: readonly number[],
  after: readonly number[],
): ByteRange[] {
  const ranges: ByteRange[] = [];
  const length = Math.max(before.length, after.length);
  let open: number | null = null;
  for (let i = 0; i < length; i += 1) {
    const differs = before[i] !== after[i];
    if (differs && open === null) open = i;
    if (!differs && open !== null) {
      ranges.push({ start: open, end: i });
      open = null;
    }
  }
  if (open !== null) ranges.push({ start: open, end: length });
  return ranges;
}

export interface MemoryInvalidation {
  memoryReference: string;
  offset: number;
  count: number;
}

/**
 * Merge DAP `memory` event invalidations for one reference into
 * sorted, coalesced ranges (overlapping/adjacent merged) so the hex
 * view re-reads each dirty span once. Other references and malformed
 * events (negative count/offset) are dropped, never guessed.
 */
export function mergeMemoryInvalidations(
  events: readonly MemoryInvalidation[],
  memoryReference: string,
): ByteRange[] {
  const ranges = events
    .filter(
      (event) =>
        event.memoryReference === memoryReference &&
        Number.isSafeInteger(event.offset) &&
        event.offset >= 0 &&
        Number.isSafeInteger(event.count) &&
        event.count > 0,
    )
    .map((event) => ({ start: event.offset, end: event.offset + event.count }))
    .sort((a, b) => a.start - b.start || a.end - b.end);
  const merged: ByteRange[] = [];
  for (const range of ranges) {
    const last = merged[merged.length - 1];
    if (last && range.start <= last.end) {
      last.end = Math.max(last.end, range.end);
    } else {
      merged.push({ ...range });
    }
  }
  return merged;
}
