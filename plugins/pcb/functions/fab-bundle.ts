import type { Board } from './board';
import { fabPresetById } from './fab-preset-by-id';
import type { OutputFile } from './manufacturing';
import type { FabPresetId } from './manufacturing-outputs';
import { plotDrill } from './plot-drill';
import { plotGerbers } from './plot-gerbers';
import { positionFile } from './position-file';

/** Fabrication bundle renamed to a fab house's expected file names. */
export function fabBundle(
  board: Board,
  presetId: FabPresetId,
  projectName = 'dockflow',
): OutputFile[] {
  const preset = fabPresetById(presetId);
  const gerbers = plotGerbers(board, { projectName, apertureMacros: true }).map((file) => {
    const suffix = Object.keys(preset.extensions).find((key) =>
      file.filename.endsWith(`-${key}.gbr`),
    );
    return suffix ? { ...file, filename: `${projectName}.${preset.extensions[suffix]}` } : file;
  });
  const drill = plotDrill(board, { projectName, separate: preset.separateDrill }).map(
    (file, index) => ({
      ...file,
      filename: preset.separateDrill
        ? file.filename
        : preset.drillName.replace('{project}', projectName),
      ...(index > 0 && !preset.separateDrill ? { filename: file.filename } : {}),
    }),
  );
  const position = positionFile(board);
  return [
    ...gerbers,
    ...drill,
    { ...position, filename: preset.positionName.replace('{project}', projectName) },
  ];
}
