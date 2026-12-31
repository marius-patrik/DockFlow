import type { Board } from './board';
import { gerberJobFile } from './gerber-job-file';
import { ipc356File } from './ipc356-file';
import type { OutputFile } from './manufacturing';
import { plotDrill } from './plot-drill';
import { plotGerbers } from './plot-gerbers';
import { positionFile } from './position-file';

/** Full fabrication bundle: Gerbers + job + drill + position + IPC-356. */
export function fabricationBundle(board: Board, projectName = 'dockflow'): OutputFile[] {
  return [
    ...plotGerbers(board, { projectName }),
    gerberJobFile(board, { projectName }),
    ...plotDrill(board, { projectName }),
    positionFile(board),
    ipc356File(board, projectName),
  ];
}
