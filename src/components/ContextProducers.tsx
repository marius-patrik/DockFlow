import { makeContextItem, useContextProducer } from '@/lib/context-bus';
import { useTRPCClient } from '@/lib/trpc';

/**
 * Always-mounted context producers (docs/plans/context-bus.md §2).
 * Server-owned capture (diff/file/folder) goes through context.capture;
 * client-owned state (editor/terminal selection, page, DB cell, diagram,
 * document, chat message) is captured from the resolved target/DOM.
 */
export function ContextProducers() {
  const client = useTRPCClient();

  useContextProducer({
    targetTypes: ['file', 'folder'],
    capture: async (target) => {
      const path = target.payload.path;
      if (!path) return null;
      const result = await client.context.capture.mutate({
        kind: target.type === 'folder' ? 'folder' : 'file',
        path,
      });
      return result.items;
    },
  });

  useContextProducer({
    targetTypes: ['git-change'],
    capture: async (target) => {
      const result = await client.context.capture.mutate({
        kind: 'diff',
        path: target.payload.path || undefined,
        staged: target.payload.staged === 'true',
      });
      return result.items;
    },
  });

  useContextProducer({
    targetTypes: ['editor', 'input'],
    capture: async (target) => {
      const selection = window.getSelection()?.toString() ?? '';
      const path = target.payload.path;
      if (!selection && path) {
        const result = await client.context.capture.mutate({ kind: 'file', path });
        return result.items;
      }
      if (!selection) return null;
      return [
        makeContextItem({
          kind: 'selection',
          label: path ? `selection: ${path}` : 'selection',
          source: { panelId: target.panelId ?? 'editor', targetType: target.type },
          ref: path ? { path } : undefined,
          body: selection,
        }),
      ];
    },
  });

  useContextProducer({
    targetTypes: ['terminal'],
    capture: async () => {
      const selection = window.getSelection()?.toString() ?? '';
      const rows = document.querySelector('.xterm-rows')?.textContent ?? '';
      const body = selection || rows.split('\n').slice(-200).join('\n').trim();
      if (!body) return null;
      return [
        makeContextItem({
          kind: 'terminal',
          label: selection ? 'terminal selection' : 'terminal output',
          source: { panelId: 'terminal', targetType: 'terminal' },
          body,
        }),
      ];
    },
  });

  useContextProducer({
    targetTypes: ['db-cell', 'db-row', 'db-table'],
    capture: async (target) => [
      makeContextItem({
        kind: target.type === 'db-table' ? 'db-schema' : 'db-result',
        label: target.label ? `${target.type}: ${target.label}` : target.type,
        source: { panelId: 'database', targetType: target.type },
        body:
          target.payload.value ?? target.payload.row ?? target.payload.ddl ?? target.label ?? '',
        language: 'sql',
      }),
    ],
  });

  useContextProducer({
    targetTypes: ['browser-page', 'link'],
    capture: async (target) => {
      const url = target.payload.url ?? target.payload.href ?? '';
      const selection = window.getSelection()?.toString() ?? '';
      return [
        makeContextItem({
          kind: 'page',
          label: target.label ?? url ?? 'page',
          source: { panelId: 'browser', targetType: target.type },
          ref: url ? { url } : undefined,
          body: selection || target.payload.text || url,
        }),
      ];
    },
  });

  useContextProducer({
    targetTypes: ['diagram-node', 'diagram-edge'],
    capture: async (target) => [
      makeContextItem({
        kind: 'selection',
        label: `${target.type}: ${target.payload.id ?? target.label ?? ''}`,
        source: { panelId: 'diagram', targetType: target.type },
        body: target.payload.source ?? target.payload.label ?? target.payload.id ?? '',
        language: 'mermaid',
      }),
    ],
  });

  useContextProducer({
    targetTypes: ['chat-message', 'github-issue', 'github-pull', 'github-repo'],
    capture: async (target) => {
      const text = target.payload.text ?? target.element?.textContent?.trim() ?? target.label ?? '';
      if (!text) return null;
      return [
        makeContextItem({
          kind:
            target.type === 'github-issue'
              ? 'issue'
              : target.type === 'github-pull'
                ? 'pull-request'
                : 'text',
          label: target.label ?? target.type,
          source: { panelId: target.panelId ?? 'chat', targetType: target.type },
          ref: target.payload.url ? { url: target.payload.url } : undefined,
          body: text,
        }),
      ];
    },
  });

  return null;
}
