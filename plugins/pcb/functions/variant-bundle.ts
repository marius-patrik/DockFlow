import { assemblyDrawing } from './assembly-drawing';
import type { Board } from './board';
import { bomFile } from './bom-file';
import type { OutputFile } from './manufacturing';
import { positionFile } from './position-file';
import type { Schematic } from './schematic';

/** Assembly variant bundle: position/BOM/drawings filtered by DNP + report. */
export function variantBundle(
  board: Board,
  schematic: Schematic | undefined,
  variant: string,
  dnpReferences: string[],
): OutputFile[] {
  const populated = board.footprints.filter(
    (fp) => !fp.reference.startsWith('#') && !dnpReferences.includes(fp.reference),
  );
  const report = [
    `Variant: ${variant}`,
    `Populated: ${populated.length}`,
    `DNP (${dnpReferences.length}): ${dnpReferences.join(', ') || 'none'}`,
    ...populated.map((fp) => `${fp.reference} ${fp.value} ${fp.libId}`),
    '',
  ].join('\n');
  return [
    positionFile(board, { dnpReferences, variant }),
    assemblyDrawing(board, 'top', 'svg', dnpReferences),
    assemblyDrawing(board, 'bottom', 'svg', dnpReferences),
    ...(schematic ? [bomFile(schematic)] : []),
    { filename: `variant-${variant}-dnp-report.txt`, content: report },
  ];
}
