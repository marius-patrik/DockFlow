import type { SilentCatchFinding, SilentCatchKind } from './silent-catch';

export function summarize(findings: SilentCatchFinding[]): Record<SilentCatchKind, number> {
  const counts: Record<SilentCatchKind, number> = {
    'empty-catch': 0,
    'catch-fallback': 0,
    'promise-catch-empty': 0,
    'void-fire-and-forget': 0,
  };
  for (const f of findings) counts[f.kind] += 1;
  return counts;
}
