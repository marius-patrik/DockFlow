import { type Board, parseBoard, serializeBoard } from '@dockflow/client/lib/kicad/board';
import { bomFile } from '@dockflow/plugin-pcb/functions/bom-file';
import { cliHelp } from '@dockflow/plugin-pcb/functions/cli-help';
import { drcReport } from '@dockflow/plugin-pcb/functions/drc-report';
import { ercReport } from '@dockflow/plugin-pcb/functions/erc-report';
import { exportBoardSvg } from '@dockflow/plugin-pcb/functions/export-board-svg';
import { exportNetlist } from '@dockflow/plugin-pcb/functions/export-netlist';
import { exportSchematicSvg } from '@dockflow/plugin-pcb/functions/export-schematic-svg';
import { exportStep } from '@dockflow/plugin-pcb/functions/export-step';
import { fabricationDrawing } from '@dockflow/plugin-pcb/functions/fabrication-drawing';
import { gerberJobFile } from '@dockflow/plugin-pcb/functions/gerber-job-file';
import type { OutputFile } from '@dockflow/plugin-pcb/functions/manufacturing';
import { BUILTIN_JOBS } from '@dockflow/plugin-pcb/functions/manufacturing-outputs';
import { parseCliCommand } from '@dockflow/plugin-pcb/functions/parse-cli-command';
import { plotDrill } from '@dockflow/plugin-pcb/functions/plot-drill';
import { plotGerbers } from '@dockflow/plugin-pcb/functions/plot-gerbers';
import { positionFile } from '@dockflow/plugin-pcb/functions/position-file';
import { runDrcFull } from '@dockflow/plugin-pcb/functions/run-drc-full';
import { runErcFull } from '@dockflow/plugin-pcb/functions/run-erc-full';
import { runOutputJob } from '@dockflow/plugin-pcb/functions/run-output-job';
import {
  parseSchematic,
  type Schematic,
  serializeSchematic,
} from '@dockflow/plugin-pcb/functions/schematic';
import type { CliResult } from './kicad-script-runner';

export function executeCli(input: {
  commandLine: string;
  board: Board;
  schematic: Schematic;
  projectName: string;
}): CliResult {
  const parsed = parseCliCommand(input.commandLine);
  if (parsed.error) return { exitCode: 2, stdout: parsed.error, files: [] };
  if (!parsed.command) return { exitCode: 0, stdout: cliHelp(parsed.args[0]), files: [] };
  const { board, schematic, projectName } = input;
  const outputDir =
    typeof parsed.options.output === 'string'
      ? parsed.options.output.replace(/^\/+|\/+$/g, '')
      : '';
  const place = (files: OutputFile[]) =>
    outputDir
      ? files.map((file) => ({ ...file, filename: `${outputDir}/${file.filename}` }))
      : files;
  const done = (files: OutputFile[], note: string): CliResult => ({
    exitCode: 0,
    stdout: [
      note,
      ...place(files).map((file) => `  ${file.filename} (${file.content.length} bytes)`),
    ].join('\n'),
    files: place(files),
  });
  switch (parsed.command.path) {
    case 'version':
      return {
        exitCode: 0,
        stdout: 'Dockflow KiCad CLI 1.0 (KiCad 9.x compatible subset)',
        files: [],
      };
    case 'sch erc': {
      const markers = runErcFull(schematic);
      const errors = markers.filter((marker) => marker.severity === 'error').length;
      const fail =
        errors > 0 || (parsed.options['exit-code-violations'] === true && markers.length > 0);
      return {
        exitCode: fail ? 1 : 0,
        stdout:
          parsed.options.format === 'json'
            ? ercReport(markers, 'json')
            : ercReport(markers, 'text'),
        files: [],
      };
    }
    case 'pcb drc': {
      const markers = runDrcFull(board);
      const errors = markers.filter((marker) => marker.severity === 'error').length;
      const fail =
        errors > 0 || (parsed.options['exit-code-violations'] === true && markers.length > 0);
      return {
        exitCode: fail ? 1 : 0,
        stdout:
          parsed.options.format === 'json'
            ? drcReport(markers, 'json')
            : drcReport(markers, 'text'),
        files: [],
      };
    }
    case 'pcb export gerbers':
      return done([...plotGerbers(board), gerberJobFile(board)], 'Gerbers plotted:');
    case 'pcb export drill':
      return done(plotDrill(board), 'Drill files plotted:');
    case 'pcb export pos':
      return done([positionFile(board)], 'Position file written:');
    case 'pcb export pdf':
      return done([fabricationDrawing(board, 'pdf')], 'Fabrication PDF written:');
    case 'pcb export step':
      return done([exportStep(board, projectName)], 'STEP model written:');
    case 'pcb export svg':
      return done([exportBoardSvg(board)], 'Board SVG written:');
    case 'sch export bom':
      return done([bomFile(schematic)], 'BOM written:');
    case 'sch export netlist': {
      const format = (
        typeof parsed.options.format === 'string' ? parsed.options.format : 'kicad'
      ) as 'kicad' | 'cadstar' | 'orcadpcb2' | 'pads' | 'spice';
      if (!['kicad', 'cadstar', 'orcadpcb2', 'pads', 'spice'].includes(format))
        return { exitCode: 2, stdout: `unknown netlist format: ${format}`, files: [] };
      return done(
        [{ filename: `${projectName}.net`, content: exportNetlist(schematic, format) }],
        'Netlist written:',
      );
    }
    case 'sch export svg':
      return done([exportSchematicSvg(schematic)], 'Schematic SVG written:');
    case 'sch upgrade': {
      const text = serializeSchematic(schematic);
      const reparsed = parseSchematic(text);
      return {
        exitCode: 0,
        stdout: `Schematic upgraded to current format: ${reparsed.symbols.length} symbols, ${reparsed.wires.length} wires, ${reparsed.labels.length} labels; unknown nodes preserved: ${reparsed.preserved.length}.`,
        files: [{ filename: `${projectName}.kicad_sch`, content: text }],
      };
    }
    case 'pcb upgrade': {
      const text = serializeBoard(board);
      const reparsed = parseBoard(text);
      return {
        exitCode: 0,
        stdout: `Board upgraded to current format: ${reparsed.footprints.length} footprints, ${reparsed.tracks.length} tracks, ${reparsed.vias.length} vias, ${reparsed.zones.length} zones; unknown nodes preserved: ${reparsed.preserved.length}.`,
        files: [{ filename: `${projectName}.kicad_pcb`, content: text }],
      };
    }
    case 'jobset list':
      return {
        exitCode: 0,
        stdout: BUILTIN_JOBS.map(
          (job) =>
            `${job.name}  [${job.kinds.join(', ')}]${job.preset ? ` preset=${job.preset}` : ''}`,
        ).join('\n'),
        files: [],
      };
    case 'jobset run': {
      const name = parsed.args.join(' ');
      const job = BUILTIN_JOBS.find(
        (candidate) => candidate.name.toLowerCase() === name.toLowerCase(),
      );
      if (!job)
        return {
          exitCode: 2,
          stdout: `unknown job set: ${name || '(none)'} — run "jobset list"`,
          files: [],
        };
      const result = runOutputJob(board, schematic, job, { projectName });
      return {
        exitCode: result.preflight.drcErrors ? 1 : 0,
        stdout: result.manifest,
        files: result.files,
      };
    }
    default:
      return { exitCode: 2, stdout: `unimplemented command: ${parsed.command.path}`, files: [] };
  }
}
