import type { BlameLine } from './parse-blame-porcelain';

/** End-of-line annotation text for the current-line blame decoration. */
export function formatBlameDecoration(
  blame: BlameLine | undefined,
  nowSeconds: number,
): string | null {
  if (!blame) return null;
  if (/^0+$/.test(blame.hash)) return 'Not committed yet';
  const age = Math.max(0, nowSeconds - blame.time);
  const when =
    age < 3600
      ? `${Math.max(1, Math.floor(age / 60))}m ago`
      : age < 86_400
        ? `${Math.floor(age / 3600)}h ago`
        : age < 2_592_000
          ? `${Math.floor(age / 86_400)}d ago`
          : new Date(blame.time * 1000).toISOString().slice(0, 10);
  const summary = blame.summary.length > 60 ? `${blame.summary.slice(0, 57)}…` : blame.summary;
  return `${blame.author}, ${when} • ${summary}`;
}
