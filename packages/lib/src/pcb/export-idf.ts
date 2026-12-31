import type { Board } from '@dockflow/lib/pcb/board';
import { f3 } from '@dockflow/lib/pcb/interchange-f3';
import type { OutputFile } from '@dockflow/lib/pcb/manufacturing';
import { boardOutline, componentHeight } from '@dockflow/lib/pcb/view3d';

/* ------------------------------------------------------------------ */
export function exportIdf(board: Board, projectName = 'dockflow'): OutputFile[] {
  const outline = boardOutline(board);
  const emn = [
    '.HEADER',
    `BOARD_FILE 3.0 "Dockflow" 2026/12/27.1`,
    `"${projectName}" MM`,
    '.END_HEADER',
    '.BOARD_OUTLINE',
    f3(board.thickness),
    ...outline.map(
      (p, index) => `0 ${f3(p[0])} ${f3(-p[1])} ${index === outline.length - 1 ? 0 : 0}`,
    ),
    '.END_BOARD_OUTLINE',
    '.PLACEMENT',
    ...board.footprints.flatMap((fp) => [
      `"${fp.libId}" "${fp.reference}" "${fp.value}"`,
      `${f3(fp.x)} ${f3(-fp.y)} ${f3(componentHeight(fp.libId))} ${fp.layer === 'B.Cu' ? 'BOTTOM' : 'TOP'} ${f3(fp.angle)} PLACED`,
    ]),
    '.END_PLACEMENT',
    '',
  ].join('\n');
  const packages = new Map<string, (typeof board.footprints)[number]>();
  for (const fp of board.footprints) if (!packages.has(fp.libId)) packages.set(fp.libId, fp);
  const emp = [
    '.HEADER',
    `LIBRARY_FILE 3.0 "Dockflow" 2026/12/27.1`,
    `"${projectName}" MM`,
    '.END_HEADER',
    '.ELECTRICAL',
    ...[...packages.values()].flatMap((fp) => {
      const w = Math.max(fp.courtyardWidth, 1) / 2;
      const h = Math.max(fp.courtyardHeight, 1) / 2;
      return [
        `"${fp.libId}" "${fp.value}" MM ${f3(componentHeight(fp.libId))}`,
        `0 ${f3(-w)} ${f3(-h)} 0`,
        `0 ${f3(w)} ${f3(-h)} 0`,
        `0 ${f3(w)} ${f3(h)} 0`,
        `0 ${f3(-w)} ${f3(h)} 0`,
        `0 ${f3(-w)} ${f3(-h)} 0`,
      ];
    }),
    '.END_ELECTRICAL',
    '',
  ].join('\n');
  return [
    { filename: `${projectName}.emn`, content: emn },
    { filename: `${projectName}.emp`, content: emp },
  ];
}
