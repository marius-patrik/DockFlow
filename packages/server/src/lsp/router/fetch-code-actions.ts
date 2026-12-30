import { sessionForPath } from '../session-for-path';
import type { WorkspaceEditLike } from '../workspace-edit';
import { checkedPath } from './checked-path';

export interface CodeActionLike {
  title: string;
  kind?: string | undefined;
  isPreferred?: boolean | undefined;
  disabled?: { reason: string } | undefined;
  edit?: WorkspaceEditLike | undefined;
  command?: { command: string; arguments?: unknown[] | undefined } | undefined;
}

export async function fetchCodeActions(
  userId: string,
  input: {
    path: string;
    range?:
      | {
          start: { line: number; character: number };
          end: { line: number; character: number };
        }
      | undefined;
    only?: string[] | undefined;
  },
): Promise<CodeActionLike[]> {
  const relPath = checkedPath(input.path);
  const { session } = await sessionForPath(userId, relPath);
  const doc = await session.openDocumentFromDisk(relPath, 'agent');
  await session.refreshDiagnostics(doc);
  const range = input.range ?? {
    start: { line: 0, character: 0 },
    end: { line: 0, character: 0 },
  };
  const result = await session.request<unknown>('textDocument/codeAction', {
    textDocument: { uri: doc.uri },
    range,
    context: { diagnostics: session.cachedDiagnostics(doc.uri), only: input.only },
  });
  const list = Array.isArray(result) ? result : [];
  // Bare Commands normalise to actions carrying the command.
  return list.map((entry) => {
    const item = entry as CodeActionLike & { command?: string; arguments?: unknown[] };
    if (typeof item.command === 'string') {
      return { title: item.title, command: { command: item.command, arguments: item.arguments } };
    }
    return item;
  });
}
