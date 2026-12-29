import { compactLocation, type LspRange } from './compact-location';
import { RESULT_CAP } from './router-inputs';

export function compactSymbols(workspaceRoot: string, raw: unknown): unknown {
  const list = Array.isArray(raw) ? raw : [];
  const walk = (entry: Record<string, unknown>): Record<string, unknown> => {
    const location = entry.location as { uri?: string; range?: LspRange | undefined } | undefined;
    return {
      name: entry.name,
      kind: entry.kind,
      detail: entry.detail ?? entry.containerName ?? undefined,
      range: entry.range ?? location?.range ?? null,
      selectionRange: entry.selectionRange ?? undefined,
      ...(location?.uri ? { path: compactLocation(workspaceRoot, location) } : {}),
      ...(Array.isArray(entry.children)
        ? { children: entry.children.map((child) => walk(child as Record<string, unknown>)) }
        : {}),
    };
  };
  return {
    total: list.length,
    symbols: list.slice(0, RESULT_CAP).map((entry) => walk(entry as Record<string, unknown>)),
  };
}
