import { assemblyDrawing } from './assembly-drawing';
import type { Board } from './board';
import { boardFingerprint } from './board-fingerprint';
import { bomFile } from './bom-file';
import { fabBundle } from './fab-bundle';
import { fabricationDrawing } from './fabrication-drawing';
import { interactiveBomHtml } from './interactive-bom-html';
import { ipc2581File } from './ipc2581-file';
import type { OutputFile } from './manufacturing';
import type { JobResult, OutputJob } from './manufacturing-outputs';
import { odbPlusFiles } from './odb-plus-files';
import { plotLayer } from './plot-layer';
import { positionFile } from './position-file';
import { preflight } from './preflight';
import type { Schematic } from './schematic';

export function runOutputJob(
  board: Board,
  schematic: Schematic | undefined,
  job: OutputJob,
  options: {
    projectName?: string | undefined;
    variant?: string | undefined;
    dnpReferences?: string[] | undefined;
  } = {},
): JobResult {
  const project = options.projectName ?? 'dockflow';
  const dnp = options.dnpReferences ?? [];
  const files: OutputFile[] = [];
  for (const kind of job.kinds) {
    if (kind === 'fab') files.push(...fabBundle(board, job.preset ?? 'kicad', project));
    else if (kind === 'assembly') {
      files.push(
        assemblyDrawing(board, 'top', 'svg', dnp),
        assemblyDrawing(board, 'bottom', 'svg', dnp),
        assemblyDrawing(board, 'top', 'pdf', dnp),
        positionFile(board, { dnpReferences: dnp, variant: options.variant }),
      );
    } else if (kind === 'drawings') {
      files.push(fabricationDrawing(board, 'svg'), fabricationDrawing(board, 'pdf'));
    } else if (kind === 'ipc2581') files.push(ipc2581File(board, schematic, project));
    else if (kind === 'odb') files.push(...odbPlusFiles(board, project));
    else if (kind === 'plots') {
      for (const layer of ['F.Cu', 'B.Cu', 'F.SilkS', 'B.SilkS', 'Edge.Cuts']) {
        files.push(plotLayer(board, layer, 'svg'), plotLayer(board, layer, 'pdf'));
      }
    } else if (kind === 'bom' && schematic) files.push(bomFile(schematic));
    else if (kind === 'ibom') files.push(interactiveBomHtml(board, schematic));
  }
  const directory = (job.directory ?? '').replace(/^\/+|\/+$/g, '');
  const placed = directory
    ? files.map((file) => ({ ...file, filename: `${directory}/${file.filename}` }))
    : files;
  const fingerprint = boardFingerprint(board);
  const manifest = [
    `Job: ${job.name}`,
    `Project: ${project}`,
    `Variant: ${options.variant ?? 'default'}`,
    `Board fingerprint: ${fingerprint}`,
    `Generated: ${new Date().toISOString()}`,
    `Files: ${placed.length}`,
    ...placed.map((file) => `  ${file.filename} (${file.content.length} bytes)`),
    dnp.length ? `DNP: ${dnp.join(', ')}` : 'DNP: none',
    '',
  ].join('\n');
  return {
    name: job.name,
    files: [
      ...placed,
      { filename: directory ? `${directory}/MANIFEST.txt` : 'MANIFEST.txt', content: manifest },
    ],
    fingerprint,
    preflight: preflight(board),
    manifest,
  };
}
