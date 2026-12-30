import { annotateSchematic } from './annotate-schematic';
import { referencePrefix } from './reference-prefix';
import type { Schematic } from './schematic';
import type { AnnotateProjectOptions, ProjectAnnotationChange } from './schematic-annotation-erc';
import { sheetDocuments } from './schematic-annotation-erc-sheet-documents';

/**
 * Annotate across the hierarchy. Each sheet document is annotated with
 * the shared single-sheet engine; by-sheet numbering then renumbers the
 * changed references into the sheet's hundred block. Kept references on
 * other sheets reserve their numbers project-wide for first-free.
 */
export function annotateProject(
  root: Schematic,
  options: AnnotateProjectOptions = {},
): { schematic: Schematic; changes: ProjectAnnotationChange[] } {
  const scope = options.scope ?? 'all';
  const documents = sheetDocuments(root);
  const changes: ProjectAnnotationChange[] = [];
  const nextSubsheets: Record<string, Schematic> = { ...root.subsheets };
  let nextRoot = root;

  for (const document of documents) {
    const inScope =
      scope === 'all' ||
      scope === 'selected' ||
      (scope === 'sheet' && (options.sheetFile ?? null) === document.file);
    if (!inScope) continue;
    const result = annotateSchematic(document.schematic, {
      scope: scope === 'selected' ? 'selected' : 'all',
      selectedUuids: options.selectedUuids,
      order: options.order,
      existing: options.existing,
      fillGaps: options.fillGaps,
    });
    let annotated = result.schematic;
    let sheetChanges = result.changes;
    if ((options.numbering ?? 'first-free') === 'by-sheet' && sheetChanges.length > 0) {
      // Renumber changed references into this sheet's hundred block,
      // preserving the order the engine assigned them.
      const remap = new Map<string, string>();
      const counters = new Map<string, number>();
      for (const change of sheetChanges) {
        if (remap.has(change.to)) continue;
        const prefix = referencePrefix(change.to);
        const sequence = (counters.get(prefix) ?? 0) + 1;
        counters.set(prefix, sequence);
        remap.set(change.to, `${prefix}${document.index * 100 + sequence}`);
      }
      annotated = {
        ...annotated,
        symbols: annotated.symbols.map((symbol) =>
          remap.has(symbol.reference)
            ? { ...symbol, reference: remap.get(symbol.reference) as string }
            : symbol,
        ),
      };
      sheetChanges = sheetChanges.map((change) => ({
        ...change,
        to: remap.get(change.to) ?? change.to,
      }));
    }
    for (const change of sheetChanges) {
      changes.push({ ...change, sheetPath: document.path, sheetName: document.name });
    }
    if (document.file === null) nextRoot = { ...annotated, subsheets: nextSubsheets };
    else nextSubsheets[document.file] = annotated;
  }
  return { schematic: { ...nextRoot, subsheets: nextSubsheets }, changes };
}
