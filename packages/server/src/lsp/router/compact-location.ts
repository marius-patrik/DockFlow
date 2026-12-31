import { fileUriToPath } from '../file-uri-to-path';
import { relativeToRoot } from '../relative-to-root';

export interface LspRange {
  start: { line: number; character: number };
  end: { line: number; character: number };
}

export function compactLocation(workspaceRoot: string, raw: unknown): unknown {
  const loc = raw as {
    uri?: string;
    targetUri?: string;
    range?: LspRange | undefined;
    targetRange?: LspRange;
    targetSelectionRange?: LspRange;
  };
  const uri = loc.targetUri ?? loc.uri ?? '';
  const abs = fileUriToPath(uri);
  return {
    path: abs ? (relativeToRoot(workspaceRoot, abs) ?? abs) : uri,
    range: loc.targetSelectionRange ?? loc.range ?? loc.targetRange ?? null,
  };
}
