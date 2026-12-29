import type { AcpAgent, Conversation } from '../api';

export type Block =
  | { kind: 'text' | 'thought'; text: string }
  | { kind: 'permission'; decision: Record<string, unknown> }
  | { kind: 'tool'; tool: Record<string, unknown> }
  | { kind: 'plan'; entries: unknown[] }
  | { kind: 'file'; part: Record<string, unknown> }
  | { kind: 'unknown'; label: string; raw: unknown };

export interface PermissionRequest {
  requestId: string;
  request: Record<string, unknown>;
}

export type Phase = 'idle' | 'starting' | 'ready' | 'running' | 'error' | 'stopped';

export function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function contentText(content: unknown): string | null {
  const record = asRecord(content);
  if (record.type === 'text' && typeof record.text === 'string') return record.text;
  if (record.type === 'resource_link' && typeof record.uri === 'string') {
    const name = typeof record.name === 'string' ? record.name : record.uri;
    return `[${name}](${record.uri})`;
  }
  const resource = asRecord(record.resource);
  if (record.type === 'resource' && typeof resource.text === 'string') return resource.text;
  return null;
}

export function appendChunk(
  blocks: Block[],
  kind: 'text' | 'thought',
  update: Record<string, unknown>,
): Block[] {
  const content = asRecord(update.content);
  if (content.type === 'image' && typeof content.data === 'string') {
    return [
      ...blocks,
      {
        kind: 'file',
        part: {
          type: 'file',
          mediaType: typeof content.mimeType === 'string' ? content.mimeType : 'image/png',
          filename: 'agent-image',
          url: `data:${typeof content.mimeType === 'string' ? content.mimeType : 'image/png'};base64,${content.data}`,
        },
      },
    ];
  }
  const text = contentText(update.content);
  if (text === null) {
    return [...blocks, { kind: 'unknown', label: 'Agent content', raw: update.content }];
  }
  const last = blocks[blocks.length - 1];
  if (last && last.kind === kind) {
    return [...blocks.slice(0, -1), { kind, text: last.text + text }];
  }
  return [...blocks, { kind, text }];
}

export const IGNORED_UPDATES = new Set([
  'user_message_chunk', // already shown as the user's own message
  'available_commands_update',
  'current_mode_update',
  'config_option_update',
  'session_info_update',
]);

export function applyUpdate(blocks: Block[], update: Record<string, unknown>): Block[] {
  switch (update.sessionUpdate) {
    case 'agent_message_chunk':
      return appendChunk(blocks, 'text', update);
    case 'agent_thought_chunk':
      return appendChunk(blocks, 'thought', update);
    case 'tool_call': {
      const tool = { ...update };
      delete tool.sessionUpdate;
      const existing = blocks.findIndex(
        (block) => block.kind === 'tool' && block.tool.toolCallId === tool.toolCallId,
      );
      if (existing >= 0) {
        const next = [...blocks];
        next[existing] = {
          kind: 'tool',
          tool: { ...asRecord((blocks[existing] as { tool: unknown }).tool), ...tool },
        };
        return next;
      }
      return [...blocks, { kind: 'tool', tool }];
    }
    case 'tool_call_update': {
      const patch = { ...update };
      delete patch.sessionUpdate;
      const existing = blocks.findIndex(
        (block) => block.kind === 'tool' && block.tool.toolCallId === patch.toolCallId,
      );
      if (existing < 0) return [...blocks, { kind: 'tool', tool: patch }];
      const next = [...blocks];
      const previous = asRecord((blocks[existing] as { tool: unknown }).tool);
      // Null fields in an update mean "unchanged" in ACP; keep the old value.
      const merged = { ...previous };
      for (const [key, value] of Object.entries(patch)) {
        if (value !== null && value !== undefined) merged[key] = value;
      }
      next[existing] = { kind: 'tool', tool: merged };
      return next;
    }
    case 'plan': {
      const entries = Array.isArray(update.entries) ? update.entries : [];
      const existing = blocks.findIndex((block) => block.kind === 'plan');
      if (existing >= 0) {
        const next = [...blocks];
        next[existing] = { kind: 'plan', entries };
        return next;
      }
      return [...blocks, { kind: 'plan', entries }];
    }
    default: {
      if (typeof update.sessionUpdate === 'string' && IGNORED_UPDATES.has(update.sessionUpdate)) {
        return blocks;
      }
      const label = `Agent update (${String(update.sessionUpdate ?? 'unknown')})`;
      const last = blocks[blocks.length - 1];
      if (last?.kind === 'unknown' && last.label === label) {
        return [...blocks.slice(0, -1), { kind: 'unknown', label, raw: update }];
      }
      return [...blocks, { kind: 'unknown', label, raw: update }];
    }
  }
}

export function blocksToParts(blocks: Block[]): unknown[] {
  return blocks.flatMap((block): unknown[] => {
    switch (block.kind) {
      case 'text':
        return block.text.trim() ? [{ type: 'text', text: block.text }] : [];
      case 'thought':
        return block.text.trim() ? [{ type: 'reasoning', text: block.text }] : [];
      case 'tool':
        return [{ type: 'acp-tool', tool: block.tool }];
      case 'plan':
        return [{ type: 'acp-plan', entries: block.entries }];
      case 'file':
        return [block.part];
      case 'permission':
        return [{ type: 'acp-permission', decision: block.decision }];
      case 'unknown':
        return [{ type: 'acp-unknown', label: block.label, raw: block.raw }];
      default:
        return [];
    }
  });
}

export interface AcpViewProps {
  conversation: Conversation;
  agent: AcpAgent | undefined;
  onPersisted: () => void;
}
