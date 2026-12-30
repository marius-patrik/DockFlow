import { pageEstimates } from './page-estimates';
import type { OutlineEntry } from './view';

export function statusStats(input: {
  entries: OutlineEntry[];
  selectionIndex?: number;
  language?: string;
  trackChanges?: boolean;
  proofingIssues?: number;
  capsLock?: boolean;
  numLock?: boolean;
}) {
  const pages = pageEstimates(input.entries);
  const words = input.entries.reduce(
    (sum, e) => sum + e.text.split(/\s+/).filter(Boolean).length,
    0,
  );
  const sel = Math.min(
    Math.max(0, input.selectionIndex ?? 0),
    Math.max(0, input.entries.length - 1),
  );
  const page = [...pages].reverse().find((p) => p.startIndex <= sel)?.page ?? 1;
  const section = Math.max(1, input.entries.slice(0, sel + 1).filter((e) => e.level === 1).length);
  const line = sel + 1;
  const column = (input.entries[sel]?.text.length ?? 0) + 1;
  return {
    page,
    pages: pages.length,
    words,
    proofingIssues: input.proofingIssues ?? 0,
    language: input.language ?? 'en-GB',
    trackChanges: Boolean(input.trackChanges),
    section,
    line,
    column,
    capsLock: Boolean(input.capsLock),
    numLock: Boolean(input.numLock),
  };
}
