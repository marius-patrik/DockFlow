/**
 * VS Code extension output channels (parity §9/§14, PLAN row 49).
 *
 * Pure engine for `window.createOutputChannel(name, { log })` and the
 * Output panel surface: raw channel payload normalisation (fail-closed
 * by name), append/appendLine/replace/clear/show/hide/dispose
 * operations, log-channel level formatting and filtering, bounded
 * buffers with named truncation, the channel picker order, and the
 * panel view projection (level/text filter, word wrap, lock scroll).
 * Nothing is rendered or persisted; wiring extension output into the
 * live Output panel remains.
 */

export type OutputLogLevel = 'off' | 'trace' | 'debug' | 'info' | 'warning' | 'error';

/** VS Code `LogLevel` enum order; higher is more severe. */
export const LOG_LEVEL_ORDER: Record<OutputLogLevel, number> = {
  off: 0,
  trace: 1,
  debug: 2,
  info: 3,
  warning: 4,
  error: 5,
};

const LOG_LEVELS = Object.keys(LOG_LEVEL_ORDER) as OutputLogLevel[];

export interface OutputChannel {
  /** `${extensionId}:${name}` — stable key for operations. */
  key: string;
  extensionId: string;
  name: string;
  /** True for `createOutputChannel(name, { log: true })` channels. */
  log: boolean;
  languageId?: string | undefined;
  logLevel: OutputLogLevel;
  lines: string[];
  visible: boolean;
  disposed: boolean;
  /** Lines dropped by the buffer cap, oldest first. */
  truncatedLines: number;
  /** Log entries dropped because they were below `logLevel`. */
  filteredEntries: number;
  /** Monotonic sequence of last append/show, for picker ordering. */
  lastTouched: number;
}

export type OutputChannelRefusalCode =
  | 'invalid-payload'
  | 'invalid-extension-id'
  | 'invalid-name'
  | 'invalid-language-id'
  | 'invalid-log-level'
  | 'duplicate-channel'
  | 'unknown-channel'
  | 'channel-disposed'
  | 'invalid-operation'
  | 'invalid-text'
  | 'level-on-plain-channel';

export interface OutputChannelRefusal {
  code: OutputChannelRefusalCode;
  detail: string;
  key?: string | undefined;
}

export type OutputChannelOperation =
  | { type: 'append'; key: string; text: string }
  | { type: 'appendLine'; key: string; text: string }
  | { type: 'replace'; key: string; text: string }
  | { type: 'clear'; key: string }
  | { type: 'show'; key: string; preserveFocus?: boolean | undefined }
  | { type: 'hide'; key: string }
  | { type: 'dispose'; key: string }
  | {
      type: 'log';
      key: string;
      level: Exclude<OutputLogLevel, 'off'>;
      message: string;
      /** ISO timestamp; defaults to the operation index epoch below. */
      at?: string | undefined;
    }
  | { type: 'setLogLevel'; key: string; level: OutputLogLevel };

export interface OutputChannelViewOptions {
  /** Channel to project; defaults to the active (most recent visible). */
  key?: string | undefined;
  /** Case-insensitive substring filter over projected lines. */
  filterText?: string | undefined;
  /** Wrap projected lines at this many columns; 0/absent = no wrap. */
  wrapColumns?: number | undefined;
  /** Lock scroll: view stays pinned instead of following the tail. */
  lockScroll?: boolean | undefined;
  /** Lines kept in the view tail when not locked; absent = all. */
  tailLines?: number | undefined;
}

export interface OutputChannelSurface {
  channels: OutputChannel[];
  refusals: OutputChannelRefusal[];
  /** Picker order: active channel first, then most recently touched. */
  picker: { key: string; name: string; extensionId: string; log: boolean }[];
  activeKey: string | null;
  /** Whether the last show() asked to preserve editor focus. */
  preserveFocus: boolean;
  view: {
    key: string | null;
    lines: string[];
    /** Lines hidden by the text filter. */
    filteredOut: number;
    followTail: boolean;
  };
}

const EXTENSION_ID = /^[a-z0-9][a-z0-9-]*\.[a-z0-9][a-z0-9-]*$/i;
const LANGUAGE_ID = /^[a-z0-9][a-z0-9-]*$/i;
export const MAX_OUTPUT_LINES = 10_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isLogLevel(value: unknown): value is OutputLogLevel {
  return typeof value === 'string' && (LOG_LEVELS as string[]).includes(value);
}

/** Normalise one raw createOutputChannel payload; refusal when invalid. */
export function normalizeOutputChannel(
  raw: unknown,
): { channel: OutputChannel } | { refusal: OutputChannelRefusal } {
  if (!isRecord(raw)) {
    return { refusal: { code: 'invalid-payload', detail: 'channel payload is not an object' } };
  }
  const extensionId = raw.extensionId;
  if (typeof extensionId !== 'string' || !EXTENSION_ID.test(extensionId)) {
    return {
      refusal: {
        code: 'invalid-extension-id',
        detail: `extensionId must be publisher.name, got ${JSON.stringify(extensionId)}`,
      },
    };
  }
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!name || name.length > 200) {
    return { refusal: { code: 'invalid-name', detail: 'name must be 1-200 non-blank chars' } };
  }
  let languageId: string | undefined;
  if (raw.languageId !== undefined) {
    if (typeof raw.languageId !== 'string' || !LANGUAGE_ID.test(raw.languageId)) {
      return {
        refusal: {
          code: 'invalid-language-id',
          detail: `bad languageId ${JSON.stringify(raw.languageId)}`,
        },
      };
    }
    languageId = raw.languageId;
  }
  const log = raw.log === true;
  let logLevel: OutputLogLevel = 'info';
  if (raw.logLevel !== undefined) {
    if (!isLogLevel(raw.logLevel)) {
      return {
        refusal: {
          code: 'invalid-log-level',
          detail: `bad logLevel ${JSON.stringify(raw.logLevel)}`,
        },
      };
    }
    logLevel = raw.logLevel;
  }
  return {
    channel: {
      key: `${extensionId}:${name}`,
      extensionId,
      name,
      log,
      languageId,
      logLevel,
      lines: [],
      visible: false,
      disposed: false,
      truncatedLines: 0,
      filteredEntries: 0,
      lastTouched: 0,
    },
  };
}

/** VS Code log line: `2026-12-30 11:00:00.000 [info] message`. */
export function formatLogLine(
  level: Exclude<OutputLogLevel, 'off'>,
  message: string,
  at: string,
): string {
  const stamp = at.replace('T', ' ').replace(/Z$/, '');
  return `${stamp} [${level}] ${message}`;
}

function pushLines(channel: OutputChannel, incoming: string[], maxLines: number): void {
  channel.lines.push(...incoming);
  if (channel.lines.length > maxLines) {
    const dropped = channel.lines.length - maxLines;
    channel.lines.splice(0, dropped);
    channel.truncatedLines += dropped;
  }
}

/** Split appended text the way the panel stores it: no trailing empty line. */
function splitText(text: string): string[] {
  const normalized = text.replace(/\r\n/g, '\n');
  const parts = normalized.split('\n');
  if (parts.length > 1 && parts[parts.length - 1] === '') parts.pop();
  return parts;
}

function wrapLine(line: string, columns: number): string[] {
  if (columns <= 0 || line.length <= columns) return [line];
  const out: string[] = [];
  let rest = line;
  while (rest.length > columns) {
    let cut = rest.lastIndexOf(' ', columns);
    if (cut <= 0) cut = columns;
    out.push(rest.slice(0, cut));
    rest = rest.slice(cut).replace(/^ /, '');
  }
  if (rest) out.push(rest);
  return out;
}

function appendText(
  channel: OutputChannel,
  rawText: unknown,
  line: boolean,
  partialTail: Set<string>,
  maxLines: number,
): OutputChannelRefusal | null {
  if (typeof rawText !== 'string') {
    return {
      code: 'invalid-text',
      detail: `${line ? 'appendLine' : 'append'} text must be a string`,
      key: channel.key,
    };
  }
  const text = line ? `${rawText}\n` : rawText;
  if (text === '') return null;
  // append() continues the last line when it has no trailing newline;
  // the stored model is whole lines, so merge into the tail line.
  const parts = splitText(text);
  if (partialTail.has(channel.key) && channel.lines.length > 0 && parts.length > 0) {
    const last = channel.lines.length - 1;
    channel.lines[last] = `${channel.lines[last] ?? ''}${parts[0] ?? ''}`;
    pushLines(channel, parts.slice(1), maxLines);
  } else {
    pushLines(channel, parts, maxLines);
  }
  if (text.endsWith('\n')) partialTail.delete(channel.key);
  else partialTail.add(channel.key);
  return null;
}

function logEntry(
  channel: OutputChannel,
  op: Extract<OutputChannelOperation, { type: 'log' }>,
  partialTail: Set<string>,
  maxLines: number,
): OutputChannelRefusal | null {
  if (!channel.log) {
    return {
      code: 'level-on-plain-channel',
      detail: `channel ${channel.key} was not created with { log: true }`,
      key: channel.key,
    };
  }
  if (
    !isLogLevel(op.level as unknown) ||
    (op.level as string) === 'off' ||
    typeof op.message !== 'string'
  ) {
    return { code: 'invalid-operation', detail: 'log needs a level and message', key: channel.key };
  }
  if (LOG_LEVEL_ORDER[op.level] < LOG_LEVEL_ORDER[channel.logLevel]) {
    channel.filteredEntries += 1;
    return null;
  }
  const at = typeof op.at === 'string' && op.at ? op.at : '1970-01-01T00:00:00.000Z';
  partialTail.delete(channel.key);
  pushLines(channel, splitText(formatLogLine(op.level, op.message, at)), maxLines);
  return null;
}

export function planOutputChannelSurface(input: {
  channels: readonly unknown[];
  operations?: readonly OutputChannelOperation[] | undefined;
  view?: OutputChannelViewOptions | undefined;
  maxLines?: number | undefined;
}): OutputChannelSurface {
  const refusals: OutputChannelRefusal[] = [];
  const byKey = new Map<string, OutputChannel>();
  const maxLines =
    input.maxLines !== undefined && Number.isInteger(input.maxLines) && input.maxLines > 0
      ? Math.min(input.maxLines, MAX_OUTPUT_LINES)
      : MAX_OUTPUT_LINES;

  for (const raw of input.channels) {
    const result = normalizeOutputChannel(raw);
    if ('refusal' in result) {
      refusals.push(result.refusal);
      continue;
    }
    if (byKey.has(result.channel.key)) {
      refusals.push({
        code: 'duplicate-channel',
        detail: `channel ${result.channel.key} already created`,
        key: result.channel.key,
      });
      continue;
    }
    byKey.set(result.channel.key, result.channel);
  }

  let sequence = 0;
  /** Channels whose tail line has no terminating newline yet. */
  const partialTail = new Set<string>();
  let activeKey: string | null = null;
  let preserveFocus = false;

  const touch = (channel: OutputChannel) => {
    sequence += 1;
    channel.lastTouched = sequence;
  };

  const applyOperation = (op: OutputChannelOperation): void => {
    if (!isRecord(op) || typeof op.type !== 'string' || typeof op.key !== 'string') {
      refusals.push({ code: 'invalid-operation', detail: 'operation needs type and key' });
      return;
    }
    const channel = byKey.get(op.key);
    if (!channel) {
      refusals.push({ code: 'unknown-channel', detail: `no channel ${op.key}`, key: op.key });
      return;
    }
    if (channel.disposed) {
      refusals.push({
        code: 'channel-disposed',
        detail: `channel ${op.key} is disposed; dispose is terminal`,
        key: op.key,
      });
      return;
    }
    switch (op.type) {
      case 'append':
      case 'appendLine': {
        const refusal = appendText(
          channel,
          op.text,
          op.type === 'appendLine',
          partialTail,
          maxLines,
        );
        if (refusal) refusals.push(refusal);
        else touch(channel);
        break;
      }
      case 'replace': {
        if (typeof op.text !== 'string') {
          refusals.push({
            code: 'invalid-text',
            detail: 'replace text must be a string',
            key: op.key,
          });
          break;
        }
        channel.lines = [];
        partialTail.delete(channel.key);
        pushLines(channel, op.text === '' ? [] : splitText(op.text), maxLines);
        touch(channel);
        break;
      }
      case 'clear':
        channel.lines = [];
        partialTail.delete(channel.key);
        touch(channel);
        break;
      case 'show':
        channel.visible = true;
        activeKey = channel.key;
        preserveFocus = op.preserveFocus === true;
        touch(channel);
        break;
      case 'hide':
        channel.visible = false;
        if (activeKey === channel.key) activeKey = null;
        break;
      case 'dispose':
        channel.disposed = true;
        channel.visible = false;
        if (activeKey === channel.key) activeKey = null;
        break;
      case 'log': {
        const filteredBefore = channel.filteredEntries;
        const refusal = logEntry(channel, op, partialTail, maxLines);
        if (refusal) refusals.push(refusal);
        else if (channel.filteredEntries === filteredBefore) touch(channel);
        break;
      }
      case 'setLogLevel': {
        if (!channel.log) {
          refusals.push({
            code: 'level-on-plain-channel',
            detail: `channel ${op.key} was not created with { log: true }`,
            key: op.key,
          });
          break;
        }
        if (!isLogLevel(op.level)) {
          refusals.push({
            code: 'invalid-log-level',
            detail: `bad logLevel ${JSON.stringify(op.level)}`,
            key: op.key,
          });
          break;
        }
        channel.logLevel = op.level;
        break;
      }
      default:
        refusals.push({
          code: 'invalid-operation',
          detail: `unknown operation ${JSON.stringify((op as { type: unknown }).type)}`,
          key: (op as { key: string }).key,
        });
    }
  };
  for (const op of input.operations ?? []) applyOperation(op);

  const channels = [...byKey.values()];
  const live = channels.filter((c) => !c.disposed);
  const pickerChannels = [...live].sort((a, b) => {
    if (a.key === activeKey) return -1;
    if (b.key === activeKey) return 1;
    if (b.lastTouched !== a.lastTouched) return b.lastTouched - a.lastTouched;
    return a.key.localeCompare(b.key);
  });

  const viewOptions = input.view ?? {};
  const viewChannel =
    (viewOptions.key ? byKey.get(viewOptions.key) : undefined) ??
    (activeKey ? byKey.get(activeKey) : undefined) ??
    pickerChannels[0];
  let viewLines: string[] = [];
  let filteredOut = 0;
  if (viewChannel && !viewChannel.disposed) {
    viewLines = viewChannel.lines;
    const needle = viewOptions.filterText?.trim().toLowerCase();
    if (needle) {
      const kept = viewLines.filter((line) => line.toLowerCase().includes(needle));
      filteredOut = viewLines.length - kept.length;
      viewLines = kept;
    }
    const columns = viewOptions.wrapColumns ?? 0;
    if (columns > 0) viewLines = viewLines.flatMap((line) => wrapLine(line, columns));
    const tail = viewOptions.tailLines;
    if (tail !== undefined && tail >= 0 && viewLines.length > tail) {
      viewLines = viewLines.slice(viewLines.length - tail);
    }
  }

  return {
    channels,
    refusals,
    picker: pickerChannels.map((c) => ({
      key: c.key,
      name: c.name,
      extensionId: c.extensionId,
      log: c.log,
    })),
    activeKey,
    preserveFocus,
    view: {
      key: viewChannel && !viewChannel.disposed ? viewChannel.key : null,
      lines: viewLines,
      filteredOut,
      followTail: viewOptions.lockScroll !== true,
    },
  };
}
