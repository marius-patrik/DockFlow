import type { Board } from '@dockflow/lib/pcb/board';
import { boardBounds } from '@dockflow/lib/pcb/board-bounds';
import { FAB_LAYERS, type GerberOptions, type OutputFile } from '@dockflow/lib/pcb/manufacturing';
import { round3 } from '@dockflow/lib/pcb/manufacturing-round3';
import { plotGerbers } from '@dockflow/lib/pcb/plot-gerbers';

/** Gerber job file (`.gbrjob`) describing the plotted set. */
export function gerberJobFile(board: Board, options: GerberOptions = {}): OutputFile {
  const project = options.projectName ?? 'dockflow';
  const files = plotGerbers(board, options).map((file) => {
    const entry = FAB_LAYERS.find((candidate) => file.filename.includes(candidate.suffix));
    return {
      Path: file.filename,
      FileFunction: entry?.fileFunction ?? 'Other',
      FilePolarity: 'Positive',
    };
  });
  const outline = boardBounds(board);
  const job = {
    Header: {
      GenerationSoftware: { Vendor: 'Dockflow', Application: 'Dockflow', Version: '1.0' },
      CreationDate: new Date().toISOString(),
    },
    GeneralSpecs: {
      ProjectId: { Name: project, GUID: board.uuid, Revision: '1' },
      Size: { X: round3(outline.width), Y: round3(outline.height) },
      LayerNumber: 2,
      BoardThickness: board.thickness,
      Finish: 'None',
    },
    FilesAttributes: files,
  };
  return { filename: `${project}-job.gbrjob`, content: `${JSON.stringify(job, null, 2)}\n` };
}
