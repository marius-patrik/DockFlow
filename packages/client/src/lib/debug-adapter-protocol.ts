/**
 * Debug Adapter Protocol wire engine (VS Code parity §12, PLAN 45):
 * the transport + session-handshake layer between Dockflow and a debug
 * adapter — `Content-Length` framing, incremental decoding of a byte
 * stream split at arbitrary boundaries, message validation, outgoing
 * request/response correlation, reverse-request refusal, and the
 * initialize → launch/attach → initialized → configurationDone
 * lifecycle. Pure, shared client/server; spawning an adapter process,
 * socket/stdio plumbing and the Run and Debug view remain.
 *
 * Fail-closed with named issues: a frame with no/invalid
 * Content-Length, an oversized body, non-UTF-8 charset, malformed
 * JSON or a structurally invalid message is reported and never
 * delivered as if it were a message. A response that matches no
 * pending request (or the wrong command) is named, not resolved
 * against some other request. An unknown reverse request is refused
 * with an error response plan rather than silently ignored, and an
 * out-of-order lifecycle step is refused instead of guessed at.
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
  message?: string | undefined;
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
  code:
    | 'missing-content-length'
    | 'invalid-content-length'
    | 'unsupported-charset'
    | 'message-too-large'
    | 'malformed-header'
    | 'invalid-json'
    | 'invalid-message'
    | 'unknown-response'
    | 'command-mismatch'
    | 'duplicate-seq'
    | 'illegal-transition'
    | 'unsupported-reverse-request';
  message: string;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });

/** Default ceiling for one DAP frame body (16 MiB), as VS Code caps. */
export const DAP_DEFAULT_MAX_MESSAGE_BYTES = 16 * 1024 * 1024;

/**
 * Frame one message for the wire. Content-Length is the UTF-8 byte
 * length of the JSON body, never the UTF-16 string length — a body
 * containing non-ASCII (paths, logpoint text) would otherwise
 * desynchronise every following frame.
 */
export function encodeDapMessage(message: DapMessage): Uint8Array {
  const body = encoder.encode(JSON.stringify(message));
  const header = encoder.encode(`Content-Length: ${body.length}\r\n\r\n`);
  const frame = new Uint8Array(header.length + body.length);
  frame.set(header, 0);
  frame.set(body, header.length);
  return frame;
}

export interface DapDecodeResult {
  messages: DapMessage[];
  issues: DapIssue[];
}

function findHeaderEnd(buffer: Uint8Array): { index: number; length: number } | null {
  for (let i = 0; i + 1 < buffer.length; i++) {
    if (
      i + 3 < buffer.length &&
      buffer[i] === 0x0d &&
      buffer[i + 1] === 0x0a &&
      buffer[i + 2] === 0x0d &&
      buffer[i + 3] === 0x0a
    ) {
      return { index: i, length: 4 };
    }
    if (buffer[i] === 0x0a && buffer[i + 1] === 0x0a) {
      return { index: i, length: 2 };
    }
  }
  return null;
}

/**
 * Incremental DAP stream decoder. Feed chunks exactly as they arrive
 * (stdio/socket reads split frames anywhere, including inside a
 * multi-byte UTF-8 sequence and inside the header); complete,
 * validated messages come out in order. A bad frame is skipped by its
 * declared length where possible so one corrupt body does not poison
 * the rest of the stream; a header with no usable length cannot be
 * resynchronised, so the buffered bytes are dropped and named.
 */
export class DapStreamDecoder {
  private buffer: Uint8Array = new Uint8Array(0);
  private readonly maxMessageBytes: number;

  constructor(options?: { maxMessageBytes?: number | undefined }) {
    this.maxMessageBytes = options?.maxMessageBytes ?? DAP_DEFAULT_MAX_MESSAGE_BYTES;
  }

  /** Bytes buffered awaiting the rest of a frame. */
  get pendingBytes(): number {
    return this.buffer.length;
  }

  push(chunk: Uint8Array | string): DapDecodeResult {
    const bytes = typeof chunk === 'string' ? encoder.encode(chunk) : chunk;
    const merged = new Uint8Array(this.buffer.length + bytes.length);
    merged.set(this.buffer, 0);
    merged.set(bytes, this.buffer.length);
    this.buffer = merged;

    const messages: DapMessage[] = [];
    const issues: DapIssue[] = [];

    for (;;) {
      const headerEnd = findHeaderEnd(this.buffer);
      if (!headerEnd) {
        // A header alone larger than the cap can never become valid.
        if (this.buffer.length > this.maxMessageBytes) {
          issues.push({
            code: 'message-too-large',
            message: `DAP header exceeded ${this.maxMessageBytes} bytes without terminating; buffered bytes dropped.`,
          });
          this.buffer = new Uint8Array(0);
        }
        break;
      }

      const headerText = decoder.decode(this.buffer.slice(0, headerEnd.index));
      const parsed = parseDapHeader(headerText);
      if (!parsed.ok) {
        issues.push(parsed.issue);
        // No trustworthy length: cannot resync inside this buffer.
        this.buffer = new Uint8Array(0);
        break;
      }

      const bodyStart = headerEnd.index + headerEnd.length;
      if (parsed.contentLength > this.maxMessageBytes) {
        issues.push({
          code: 'message-too-large',
          message: `DAP message body of ${parsed.contentLength} bytes exceeds the ${this.maxMessageBytes}-byte cap; frame refused.`,
        });
        if (this.buffer.length < bodyStart + parsed.contentLength) {
          // Wait for the whole oversized frame so it can be skipped.
          break;
        }
        this.buffer = this.buffer.slice(bodyStart + parsed.contentLength);
        continue;
      }
      if (this.buffer.length < bodyStart + parsed.contentLength) break;

      const bodyBytes = this.buffer.slice(bodyStart, bodyStart + parsed.contentLength);
      this.buffer = this.buffer.slice(bodyStart + parsed.contentLength);

      let raw: unknown;
      try {
        raw = JSON.parse(decoder.decode(bodyBytes));
      } catch {
        issues.push({
          code: 'invalid-json',
          message: 'DAP frame body is not valid UTF-8 JSON; frame skipped.',
        });
        continue;
      }
      const validated = validateDapMessage(raw);
      if (!validated.ok) {
        issues.push(validated.issue);
        continue;
      }
      messages.push(validated.message);
    }

    return { messages, issues };
  }
}

type HeaderParse = { ok: true; contentLength: number } | { ok: false; issue: DapIssue };

function parseDapHeader(headerText: string): HeaderParse {
  let contentLength: number | null = null;
  for (const line of headerText.split(/\r?\n/)) {
    if (line.trim() === '') continue;
    const colon = line.indexOf(':');
    if (colon <= 0) {
      return {
        ok: false,
        issue: { code: 'malformed-header', message: `Malformed DAP header line: ${line}` },
      };
    }
    const name = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (name === 'content-length') {
      if (!/^\d+$/.test(value)) {
        return {
          ok: false,
          issue: {
            code: 'invalid-content-length',
            message: `DAP Content-Length is not a non-negative integer: ${value}`,
          },
        };
      }
      contentLength = Number(value);
    } else if (name === 'content-type') {
      const charset = /charset=([^;\s]+)/i.exec(value)?.[1]?.toLowerCase();
      if (charset !== undefined && charset !== 'utf-8' && charset !== 'utf8') {
        return {
          ok: false,
          issue: {
            code: 'unsupported-charset',
            message: `DAP Content-Type charset is not UTF-8: ${value}`,
          },
        };
      }
    }
    // Unknown headers are ignored, as the protocol allows extension.
  }
  if (contentLength === null) {
    return {
      ok: false,
      issue: {
        code: 'missing-content-length',
        message: 'DAP frame header has no Content-Length; frame cannot be delimited.',
      },
    };
  }
  return { ok: true, contentLength };
}

type MessageValidation = { ok: true; message: DapMessage } | { ok: false; issue: DapIssue };

function invalid(detail: string): MessageValidation {
  return {
    ok: false,
    issue: { code: 'invalid-message', message: `Invalid DAP message: ${detail}` },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPositiveInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

/** Structural validation of one decoded JSON value as a DAP message. */
export function validateDapMessage(raw: unknown): MessageValidation {
  if (!isRecord(raw)) return invalid('body is not an object');
  if (!isPositiveInt(raw.seq)) return invalid('seq must be a positive integer');
  if (raw.type === 'request') {
    if (typeof raw.command !== 'string' || raw.command === '') {
      return invalid('request command must be a non-empty string');
    }
    return {
      ok: true,
      message: { seq: raw.seq, type: 'request', command: raw.command, arguments: raw.arguments },
    };
  }
  if (raw.type === 'response') {
    if (!isPositiveInt(raw.request_seq)) {
      return invalid('response request_seq must be a positive integer');
    }
    if (typeof raw.command !== 'string' || raw.command === '') {
      return invalid('response command must be a non-empty string');
    }
    if (typeof raw.success !== 'boolean') return invalid('response success must be a boolean');
    return {
      ok: true,
      message: {
        seq: raw.seq,
        type: 'response',
        request_seq: raw.request_seq,
        command: raw.command,
        success: raw.success,
        message: typeof raw.message === 'string' ? raw.message : undefined,
        body: raw.body,
      },
    };
  }
  if (raw.type === 'event') {
    if (typeof raw.event !== 'string' || raw.event === '') {
      return invalid('event name must be a non-empty string');
    }
    return { ok: true, message: { seq: raw.seq, type: 'event', event: raw.event, body: raw.body } };
  }
  return invalid(`unknown type: ${String(raw.type)}`);
}

/**
 * Render a DAP error body (`body.error.format` with `{name}`
 * placeholders substituted from `body.error.variables`), falling back
 * to the response `message`. Unknown placeholders stay visible rather
 * than rendering as empty, so a broken adapter error is still legible.
 */
export function renderDapError(response: DapResponse): string {
  const body = isRecord(response.body) ? response.body : null;
  const error = body && isRecord(body.error) ? body.error : null;
  const format = error && typeof error.format === 'string' ? error.format : null;
  if (format === null) return response.message ?? 'Debug adapter request failed.';
  const variables = error && isRecord(error.variables) ? error.variables : {};
  return format.replace(/\{([^}]+)\}/g, (whole, name: string) =>
    name in variables ? String(variables[name]) : whole,
  );
}

export interface PendingDapRequest {
  seq: number;
  command: string;
}

export type DapResolveResult =
  { ok: true; request: PendingDapRequest; response: DapResponse } | { ok: false; issue: DapIssue };

/**
 * Outgoing-request correlation: allocates monotonically increasing
 * seq numbers (per protocol direction), tracks what is outstanding,
 * and matches responses by `request_seq`. A response for an unknown
 * or already-resolved seq, or whose command disagrees with the
 * request it claims to answer, is a named issue — never resolved
 * against a different pending request.
 */
export class DapRequestTracker {
  private nextSeq = 1;
  private readonly pending = new Map<number, PendingDapRequest>();

  /** Build the next outgoing request and register it as pending. */
  createRequest(command: string, args?: unknown): DapRequest {
    const seq = this.nextSeq++;
    this.pending.set(seq, { seq, command });
    return { seq, type: 'request', command, arguments: args };
  }

  get pendingRequests(): PendingDapRequest[] {
    return [...this.pending.values()].sort((a, b) => a.seq - b.seq);
  }

  resolve(response: DapResponse): DapResolveResult {
    const request = this.pending.get(response.request_seq);
    if (!request) {
      return {
        ok: false,
        issue: {
          code: 'unknown-response',
          message: `DAP response ${response.command} answers unknown or already-resolved request_seq ${response.request_seq}.`,
        },
      };
    }
    if (request.command !== response.command) {
      return {
        ok: false,
        issue: {
          code: 'command-mismatch',
          message: `DAP response command ${response.command} does not match pending request ${request.command} (seq ${request.seq}); left pending.`,
        },
      };
    }
    this.pending.delete(response.request_seq);
    return { ok: true, request, response };
  }

  /**
   * Plan a `cancel` request for a pending request, only when the
   * adapter advertised `supportsCancelRequest`. Returns null (no
   * request to send) when unsupported or the seq is not pending —
   * the caller keeps waiting or disconnects instead.
   */
  cancelPlan(seq: number, capabilities: DapCapabilities): DapRequest | null {
    if (!capabilities.supportsCancelRequest) return null;
    if (!this.pending.has(seq)) return null;
    return this.createRequest('cancel', { requestId: seq });
  }

  /** Drain every pending request (adapter exited / disconnect). */
  failAll(): PendingDapRequest[] {
    const drained = this.pendingRequests;
    this.pending.clear();
    return drained;
  }
}

/** Adapter capabilities this engine gates behaviour on. */
export interface DapCapabilities {
  supportsConfigurationDoneRequest: boolean;
  supportsCancelRequest: boolean;
  supportsRestartRequest: boolean;
  supportsTerminateRequest: boolean;
  supportsStepBack: boolean;
  supportsEvaluateForHovers: boolean;
  /** Every other capability the adapter sent, preserved verbatim. */
  extra: Record<string, unknown>;
}

const KNOWN_CAPABILITIES = [
  'supportsConfigurationDoneRequest',
  'supportsCancelRequest',
  'supportsRestartRequest',
  'supportsTerminateRequest',
  'supportsStepBack',
  'supportsEvaluateForHovers',
] as const;

/** Parse the initialize response body; absent/non-boolean flags are false. */
export function parseDapCapabilities(body: unknown): DapCapabilities {
  const record = isRecord(body) ? body : {};
  const extra: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    if (!(KNOWN_CAPABILITIES as readonly string[]).includes(key)) extra[key] = value;
  }
  const flag = (key: (typeof KNOWN_CAPABILITIES)[number]): boolean => record[key] === true;
  return {
    supportsConfigurationDoneRequest: flag('supportsConfigurationDoneRequest'),
    supportsCancelRequest: flag('supportsCancelRequest'),
    supportsRestartRequest: flag('supportsRestartRequest'),
    supportsTerminateRequest: flag('supportsTerminateRequest'),
    supportsStepBack: flag('supportsStepBack'),
    supportsEvaluateForHovers: flag('supportsEvaluateForHovers'),
    extra,
  };
}

/** Reverse requests (adapter → client) Dockflow knows how to serve. */
export const SUPPORTED_REVERSE_REQUESTS = ['runInTerminal', 'startDebugging'] as const;

export type ReverseRequestPlan =
  | { action: 'serve'; command: string }
  | { action: 'refuse'; response: DapResponse; issue: DapIssue };

/**
 * Decide a reverse request. Known ones are served by the caller;
 * anything else gets an explicit error response (with the caller's
 * next seq) instead of silence, which would hang the adapter.
 */
export function planReverseRequest(request: DapRequest, responseSeq: number): ReverseRequestPlan {
  if ((SUPPORTED_REVERSE_REQUESTS as readonly string[]).includes(request.command)) {
    return { action: 'serve', command: request.command };
  }
  const message = `Reverse request not supported: ${request.command}`;
  return {
    action: 'refuse',
    response: {
      seq: responseSeq,
      type: 'response',
      request_seq: request.seq,
      command: request.command,
      success: false,
      message,
      body: { error: { id: 1, format: message } },
    },
    issue: { code: 'unsupported-reverse-request', message },
  };
}

export type DapSessionState =
  | 'idle'
  | 'initializing'
  | 'initialized'
  | 'starting'
  | 'configuring'
  | 'running'
  | 'terminated'
  | 'disconnected';

export type DapSessionInput =
  | { kind: 'send-initialize' }
  | { kind: 'initialize-response'; capabilities: DapCapabilities }
  | { kind: 'send-start'; mode: 'launch' | 'attach' }
  | { kind: 'initialized-event' }
  | { kind: 'configuration-done-response' }
  | { kind: 'terminated-event' }
  | { kind: 'exited-event'; exitCode?: number | undefined }
  | { kind: 'disconnect' };

export interface DapSessionStep {
  state: DapSessionState;
  /** Requests the caller should send next, in order (command names). */
  send: string[];
  issue?: DapIssue | undefined;
  exitCode?: number | undefined;
}

/**
 * Session handshake state machine. The one ordering rule that bites
 * in practice: breakpoints/configuration go out after the adapter's
 * `initialized` event and before `configurationDone`, and
 * `configurationDone` is only sent when the adapter advertised
 * `supportsConfigurationDoneRequest` — otherwise the session is
 * running as soon as configuration is applied. Out-of-order inputs
 * keep the current state and return a named issue.
 */
export class DapSession {
  private current: DapSessionState = 'idle';
  private caps: DapCapabilities | null = null;
  private startMode: 'launch' | 'attach' | null = null;

  get state(): DapSessionState {
    return this.current;
  }

  get capabilities(): DapCapabilities | null {
    return this.caps;
  }

  get mode(): 'launch' | 'attach' | null {
    return this.startMode;
  }

  advance(input: DapSessionInput): DapSessionStep {
    const illegal = (): DapSessionStep => ({
      state: this.current,
      send: [],
      issue: {
        code: 'illegal-transition',
        message: `DAP session in state ${this.current} cannot accept ${input.kind}.`,
      },
    });

    switch (input.kind) {
      case 'send-initialize':
        if (this.current !== 'idle') return illegal();
        this.current = 'initializing';
        return { state: this.current, send: ['initialize'] };
      case 'initialize-response':
        if (this.current !== 'initializing') return illegal();
        this.caps = input.capabilities;
        this.current = 'initialized';
        return { state: this.current, send: [] };
      case 'send-start':
        if (this.current !== 'initialized') return illegal();
        this.startMode = input.mode;
        this.current = 'starting';
        return { state: this.current, send: [input.mode] };
      case 'initialized-event': {
        if (this.current !== 'starting') return illegal();
        this.current = 'configuring';
        // Caller sends breakpoints/exception filters now, then
        // configurationDone if (and only if) the adapter supports it.
        return {
          state: this.current,
          send: this.caps?.supportsConfigurationDoneRequest ? ['configurationDone'] : [],
        };
      }
      case 'configuration-done-response':
        if (this.current !== 'configuring') return illegal();
        this.current = 'running';
        return { state: this.current, send: [] };
      case 'terminated-event':
        if (this.current === 'idle' || this.current === 'disconnected') return illegal();
        this.current = 'terminated';
        return { state: this.current, send: ['disconnect'] };
      case 'exited-event':
        if (this.current === 'idle' || this.current === 'disconnected') return illegal();
        this.current = 'terminated';
        return { state: this.current, send: ['disconnect'], exitCode: input.exitCode };
      case 'disconnect':
        if (this.current === 'disconnected') return illegal();
        this.current = 'disconnected';
        return { state: this.current, send: [] };
    }
  }

  /**
   * When configuration is applied and no configurationDone is
   * supported, the caller marks the session running explicitly;
   * with support, only the configurationDone response does.
   */
  markConfigured(): DapSessionStep {
    if (this.current !== 'configuring' || this.caps?.supportsConfigurationDoneRequest) {
      return {
        state: this.current,
        send: [],
        issue: {
          code: 'illegal-transition',
          message:
            this.current !== 'configuring'
              ? `DAP session in state ${this.current} has no configuration to finish.`
              : 'Adapter supports configurationDone; wait for its response instead of marking configured.',
        },
      };
    }
    this.current = 'running';
    return { state: this.current, send: [] };
  }
}
