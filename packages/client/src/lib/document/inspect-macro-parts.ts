import { type MacroPartInspection, VBA_PARTS } from './macros';

/** Detects VBA parts from a package entry listing; never executes them. */
export function inspectMacroParts(entryNames: string[]): MacroPartInspection {
  const macroParts = entryNames.filter((name) =>
    VBA_PARTS.some((part) => name === part || name.startsWith(part)),
  );
  const hasVbaProject = entryNames.includes('word/vbaProject.bin');
  return {
    hasVbaProject,
    macroParts,
    preserve: macroParts,
    warning: hasVbaProject
      ? 'Document contains a VBA project. Dockflow preserves it on save but does not execute VBA.'
      : null,
  };
}
