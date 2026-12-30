import { makeContextItem } from '@/lib/context-bus';
import { renderGitHubRepoContext } from '@/lib/render-git-hub-repo-context';
import { renderGitHubThreadContext } from '@/lib/render-git-hub-thread-context';
import { useTRPCClient } from '@/lib/trpc';
import { useContextProducer } from '@/lib/use-context-producer';

/**
 * Always-mounted context producers (.agents/notes/plans/context-bus.md §2).
 * Server-owned capture (diff/file/folder) goes through context.capture;
 * client-owned state (editor/terminal selection, page, DB cell, diagram,
 * document, agent message) is captured from the resolved target/DOM.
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
          source: { panelId: target.panelId ?? 'document', targetType: target.type },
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
    targetTypes: ['agent-message'],
    capture: async (target) => {
      const text = target.payload.text ?? target.element?.textContent?.trim() ?? target.label ?? '';
      if (!text) return null;
      return [
        makeContextItem({
          kind: 'text',
          label: target.label ?? target.type,
          source: { panelId: target.panelId ?? 'agent', targetType: target.type },
          ref: target.payload.url ? { url: target.payload.url } : undefined,
          body: text,
        }),
      ];
    },
  });

  // GitHub targets capture the full thread/repo from the server (body,
  // comments, README), not the row's DOM text — "Send to Agent/Assistant/ACP"
  // on any repo/issue/PR row carries the real content.
  useContextProducer({
    targetTypes: ['github-issue', 'github-pull', 'github-repo'],
    capture: async (target) => {
      const fullName = target.payload['full-name'] ?? target.payload.repo ?? '';
      const [owner, repo] = fullName.split('/');
      if (!owner || !repo) return null;
      const number = Number(target.payload.number);
      if (target.type === 'github-repo') {
        const detail = await client.integrations.githubRepo.query({ owner, repo });
        return [
          makeContextItem({
            kind: 'text',
            label: detail.fullName,
            source: { panelId: 'github', targetType: target.type },
            ref: { url: detail.url, repo: { owner, name: repo } },
            body: renderGitHubRepoContext(detail),
          }),
        ];
      }
      if (!Number.isInteger(number) || number <= 0) return null;
      if (target.type === 'github-issue') {
        const issue = await client.integrations.githubIssue.query({ owner, repo, number });
        return [
          makeContextItem({
            kind: 'issue',
            label: `${fullName} #${issue.number}: ${issue.title}`,
            source: { panelId: 'github', targetType: target.type },
            ref: { url: issue.url, repo: { owner, name: repo }, number: issue.number },
            body: renderGitHubThreadContext({
              kind: 'issue',
              repo: fullName,
              number: issue.number,
              title: issue.title,
              body: issue.body,
              state: issue.state,
              url: issue.url,
              author: issue.author?.login ?? null,
              labels: issue.labels.map((label) => label.name),
              comments: issue.comments.map((comment) => ({
                author: comment.author?.login ?? null,
                body: comment.body,
              })),
            }),
          }),
        ];
      }
      const pull = await client.integrations.githubPullRequest.query({ owner, repo, number });
      return [
        makeContextItem({
          kind: 'pull-request',
          label: `${fullName} PR #${pull.number}: ${pull.title}`,
          source: { panelId: 'github', targetType: target.type },
          ref: { url: pull.url, repo: { owner, name: repo }, number: pull.number },
          body: renderGitHubThreadContext({
            kind: 'pull',
            repo: fullName,
            number: pull.number,
            title: pull.title,
            body: pull.body,
            state: pull.merged ? 'merged' : pull.state,
            url: pull.url,
            author: pull.author?.login ?? null,
            labels: pull.labels.map((label) => label.name),
            comments: pull.comments.map((comment) => ({
              author: comment.author?.login ?? null,
              body: comment.body,
            })),
            headRef: pull.headRef,
            baseRef: pull.baseRef,
            changedFiles: pull.changedFiles,
            additions: pull.additions,
            deletions: pull.deletions,
          }),
        }),
      ];
    },
  });

  return null;
}
