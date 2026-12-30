import type { Breakpoint, BreakpointKind } from '@dockflow/plugin-code/functions/debug-breakpoints';

/** Enabled breakpoints grouped for the Run and Debug view sections. */
export function breakpointSections(
  breakpoints: Breakpoint[],
): Record<BreakpointKind, Breakpoint[]> {
  const sections: Record<BreakpointKind, Breakpoint[]> = {
    line: [],
    function: [],
    exception: [],
    data: [],
  };
  for (const bp of breakpoints) sections[bp.kind].push(bp);
  for (const kind of Object.keys(sections) as BreakpointKind[]) {
    sections[kind].sort(
      (a, b) =>
        (a.source ?? a.functionName ?? a.id).localeCompare(b.source ?? b.functionName ?? b.id) ||
        (a.line ?? 0) - (b.line ?? 0),
    );
  }
  return sections;
}
