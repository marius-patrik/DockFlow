/**
 * Debug Adapter Protocol (DAP) wire engine — VS Code §12, PLAN 45.
 *
 * The debug adapter itself (a process speaking DAP over stdio/socket)
 * remains to be wired to a session; this is the pure protocol layer it
 * will sit on, mirroring VS Code's `debugProtocol` framing:
 *
 * - Messages are JSON framed by a `Content-Length` header (byte length,
 *   not character length) separated from the body by a blank line.
 * - Every message carries a per-sender `seq` starting at 1; requests are
 *   correlated to responses by `request_seq`.
 * - Adapters may send reverse requests (`runInTerminal`,
 *   `startDebugging`) back to the client.
 *
 * Fail-closed throughout: malformed frames and messages produce named
 * issues and are dropped, never guessed at. Nothing here invents
 * session state — correlation only reports what was registered and
 * what actually came back.
 */

export type DapMessageType = 'request' | 'response' | 'event';

export interface DapRequest {
  seq: number;
  type: 'request';
  command: string;
  arguments?: unknown;
}

export interface DapResponse {
  seq: number;
  type: 'response';
  request_seq: number;
  command: string;
  success: boolean;
  message?: string;
  body?: unknown;
}

export interface DapEvent {
  seq: number;
  type: 'event';
  event: string;
  body?: unknown;
}

export type DapMessage = DapRequest | DapResponse | DapEvent;

export interface DapIssue {
  code: string;
  detail: string;
}

const issue = (code: string, detail: string): DapIssue => ({ code, detail });

/** Reverse requests an adapter may send to the client (DAP spec). */
export const DAP_REVERSE_REQUESTS: ReadonlySet<string> = new Set([
  'runInTerminal',
  'startDebugging',
]);

export function isReverseRequest(message: DapMessage): boolean {
  return message.type === 'request' && DAP_REVERSE_REQUESTS.has(message.command);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPositiveInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1;
}

const nonEmpty = (value: unknown): value is string =>
  typeof value === 'string' && value.trim() !== '';

/**
 * Validate one decoded JSON value as a DAP message. Returns the typed
 * message, or every named issue found (junk-tolerant: unknown extra
 * fields are kept out of the typed shape, not treated as errors).
 */
export function validateDapMessage(
  raw: unknown,
): { message: DapMessage; issues: [] } | { message: null; issues: DapIssue[] } {
  if (!isRecord(raw)) {
    return { message: null, issues: [issue('not-an-object', 'DAP message must be a JSON object')] };
  }
  const issues: DapIssue[] = [];
  if (!isPositiveInt(raw.seq)) {
    issues.push(issue('invalid-seq', 'seq must be a positive integer'));
  }
  const seq = isPositiveInt(raw.seq) ? raw.seq : 0;
  switch (raw.type) {
    case 'request': {
      if (!nonEmpty(raw.command)) {
        issues.push(issue('missing-command', 'request requires a non-empty command'));
      }
      if (issues.length > 0) return { message: null, issues };
      const message: DapRequest = { seq, type: 'request', command: raw.command as string };
      if ('arguments' in raw) message.arguments = raw.arguments;
      return { message, issues: [] };
    }
    case 'response': {
      if (!isPositiveInt(raw.request_seq)) {
        issues.push(
          issue('invalid-request-seq', 'response request_seq must be a positive integer'),
        );
      }
      if (!nonEmpty(raw.command)) {
        issues.push(issue('missing-command', 'response requires a non-empty command'));
      }
      if (typeof raw.success !== 'boolean') {
        issues.push(issue('missing-success', 'response requires a boolean success'));
      }
      if (issues.length > 0) return { message: null, issues };
      const message: DapResponse = {
        seq,
        type: 'response',
        request_seq: raw.request_seq as number,
        command: raw.command as string,
        success: raw.success as boolean,
      };
      if (typeof raw.message === 'string') message.message = raw.message;
      if ('body' in raw) message.body = raw.body;
      return { message, issues: [] };
    }
    case 'event': {
      if (!nonEmpty(raw.event)) {
        issues.push(issue('missing-event', 'event requires a non-empty event name'));
      }
      if (issues.length > 0) return { message: null, issues };
      const message: DapEvent = { seq, type: 'event', event: raw.event as string };
      if ('body' in raw) message.body = raw.body;
      return { message, issues: [] };
    }
    default:
      issues.push(
        issue('unknown-type', `type must be request, response or event, got ${String(raw.type)}`),
      );
      return { message: null, issues };
  }
}

/** Per-sender sequence numbers: start at 1, strictly increasing. */
export function createSeqAllocator(start = 1): { next: () => number; peek: () => number } {
  let current = isPositiveInt(start) ? start : 1;
  return {
    next: () => {
      const value = current;
      current += 1;
      return value;
    },
    peek: () => current,
  };
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/**
 * Frame one message for the wire. Content-Length is the UTF-8 byte
 * length of the JSON body, per spec — a body with non-ASCII text is
 * longer in bytes than in characters.
 */
export function encodeDapMessage(message: DapMessage): Uint8Array {
  const body = encoder.encode(JSON.stringify(message));
  const header = encoder.encode(`Content-Length: ${body.byteLength}\r\n\r\n`);
  const framed = new Uint8Array(header.byteLength + body.byteLength);
  framed.set(header, 0);
  framed.set(body, header.byteLength);
  return framed;
}

export interface DapDecodeResult {
  messages: DapMessage[];
  issues: DapIssue[];
}

export interface DapDecoder {
  /** Feed the next chunk (any split point); returns complete messages. */
  push: (chunk: Uint8Array | string) => DapDecodeResult;
  /** Bytes buffered waiting for the rest of a frame. */
  pendingBytes: () => number;
  /** Drop all buffered bytes (e.g. adapter process died mid-frame). */
  reset: () => void;
}

const HEADER_END = encoder.encode('\r\n\r\n');
/** Refuse absurd frames instead of buffering unboundedly. */
export const MAX_DAP_FRAME_BYTES = 64 * 1024 * 1024;

function indexOfBytes(haystack: Uint8Array, needle: Uint8Array): number {
  outer: for (let i = 0; i + needle.length <= haystack.length; i += 1) {
    for (let j = 0; j < needle.length; j += 1) {
      if (haystack[i + j] !== needle[j]) continue outer;
    }
    return i;
  }
  return -1;
}

/**
 * Incremental DAP frame decoder. Chunks may split anywhere — inside the
 * header, inside a multi-byte UTF-8 character, or hold several frames.
 * A frame with an unparseable body is dropped with a named issue and
 * decoding continues at the next frame; a header without a usable
 * Content-Length cannot be resynchronised, so the buffer is dropped
 * with a named issue rather than guessed at.
 */
export function createDapDecoder(): DapDecoder {
  let buffer = new Uint8Array(0);
  return {
    push(chunk) {
      const bytes = typeof chunk === 'string' ? encoder.encode(chunk) : chunk;
      const merged = new Uint8Array(buffer.byteLength + bytes.byteLength);
      merged.set(buffer, 0);
      merged.set(bytes, buffer.byteLength);
      buffer = merged;

      const messages: DapMessage[] = [];
      const issues: DapIssue[] = [];
      for (;;) {
        const headerEnd = indexOfBytes(buffer, HEADER_END);
        if (headerEnd === -1) {
          if (buffer.byteLength > MAX_DAP_FRAME_BYTES) {
            issues.push(issue('frame-too-large', 'no header terminator within frame size cap'));
            buffer = new Uint8Array(0);
          }
          break;
        }
        const headerText = decoder.decode(buffer.subarray(0, headerEnd));
        let contentLength: number | null = null;
        for (const line of headerText.split('\r\n')) {
          const match = /^content-length\s*:\s*(\d+)\s*$/i.exec(line);
          if (match) contentLength = Number(match[1]);
        }
        if (contentLength === null || contentLength > MAX_DAP_FRAME_BYTES) {
          issues.push(
            issue(
              contentLength === null ? 'missing-content-length' : 'frame-too-large',
              `unusable DAP header: ${JSON.stringify(headerText.slice(0, 120))}`,
            ),
          );
          buffer = new Uint8Array(0);
          break;
        }
        const bodyStart = headerEnd + HEADER_END.length;
        if (buffer.byteLength < bodyStart + contentLength) break; // wait for more
        const bodyText = decoder.decode(buffer.subarray(bodyStart, bodyStart + contentLength));
        buffer = buffer.slice(bodyStart + contentLength);
        let parsed: unknown;
        try {
          parsed = JSON.parse(bodyText);
        } catch {
          issues.push(issue('invalid-json', `frame body is not JSON: ${bodyText.slice(0, 120)}`));
          continue;
        }
        const validated = validateDapMessage(parsed);
        if (validated.message) messages.push(validated.message);
        else issues.push(...validated.issues);
      }
      return { messages, issues };
    },
    pendingBytes: () => buffer.byteLength,
    reset: () => {
      buffer = new Uint8Array(0);
    },
  };
}

export interface PendingRequest {
  seq: number;
  command: string;
  sentAt: number;
}

export interface DapCorrelation {
  /** Register an outgoing request before sending it. */
  register: (request: DapRequest, now: number) => DapIssue[];
  /**
   * Match an incoming response to its request. Unknown or already
   * answered request_seq values are named issues, never matched twice.
   */
  resolve: (
    response: DapResponse,
    now: number,
  ) =>
    | { request: PendingRequest; latencyMs: number; issues: [] }
    | { request: null; issues: DapIssue[] };
  /** Pending requests, oldest first. */
  pending: () => PendingRequest[];
  /** Remove and return requests older than the timeout (adapter hung). */
  expire: (now: number, timeoutMs: number) => PendingRequest[];
  /** Remove and return everything (adapter disconnected). */
  drain: () => PendingRequest[];
}

/** Request/response correlation by request_seq, with timeout + drain. */
export function createDapCorrelation(): DapCorrelation {
  const pending = new Map<number, PendingRequest>();
  const sorted = () => [...pending.values()].sort((a, b) => a.seq - b.seq);
  return {
    register(request, now) {
      if (pending.has(request.seq)) {
        return [issue('duplicate-seq', `request seq ${request.seq} is already pending`)];
      }
      pending.set(request.seq, { seq: request.seq, command: request.command, sentAt: now });
      return [];
    },
    resolve(response, now) {
      const request = pending.get(response.request_seq);
      if (!request) {
        return {
          request: null,
          issues: [
            issue('unknown-request-seq', `no pending request with seq ${response.request_seq}`),
          ],
        };
      }
      pending.delete(response.request_seq);
      if (request.command !== response.command) {
        return {
          request: null,
          issues: [
            issue(
              'command-mismatch',
              `response command ${response.command} does not match request ${request.command}`,
            ),
          ],
        };
      }
      return { request, latencyMs: Math.max(0, now - request.sentAt), issues: [] };
    },
    pending: sorted,
    expire(now, timeoutMs) {
      const expired = sorted().filter((request) => now - request.sentAt > timeoutMs);
      for (const request of expired) pending.delete(request.seq);
      return expired;
    },
    drain() {
      const all = sorted();
      pending.clear();
      return all;
    },
  };
}

/**
 * DAP error `Message.format` substitution: `{name}` placeholders are
 * replaced from the variables map; unknown names stay literal so the
 * gap is visible instead of silently blank.
 */
export function formatDapErrorMessage(
  format: string,
  variables: Record<string, string> = {},
): string {
  return format.replace(/\{([^{}]+)\}/g, (whole, name: string) =>
    name in variables ? (variables[name] as string) : whole,
  );
}

/** Build a failed response for a request we cannot serve (named refusal). */
export function buildErrorResponse(options: {
  seq: number;
  request: DapRequest;
  message: string;
  format?: string;
  variables?: Record<string, string>;
}): DapResponse {
  const format = options.format ?? options.message;
  return {
    seq: options.seq,
    type: 'response',
    request_seq: options.request.seq,
    command: options.request.command,
    success: false,
    message: formatDapErrorMessage(format, options.variables),
    body: {
      error: {
        id: options.request.seq,
        format,
        variables: options.variables ?? {},
        showUser: true,
      },
    },
  };
}
