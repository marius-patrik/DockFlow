import { appendChunk } from './append-chunk';
import { asRecord } from './as-record';
import { type Block, IGNORED_UPDATES } from './part-01';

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
