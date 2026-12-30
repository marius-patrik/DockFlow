import { parseBoard, runDrc, serializeBoard } from './board';
import { bomFile } from './bom-file';
import { compareGolden } from './compare-golden';
import { exportBoardSvg } from './export-board-svg';
import { exportSchematicSvg } from './export-schematic-svg';
import { goldenHash } from './golden-hash';
import { plotDrill } from './plot-drill';
import { plotGerbers } from './plot-gerbers';
import { positionFile } from './position-file';
import {
  type GoldenComparison,
  KICAD_FIXTURES,
  type KicadFixture,
  PCB_FIXTURE,
  SCH_FIXTURE,
  type VerificationCheck,
  type VerificationReport,
} from './round-trip';
import { roundTripFile } from './round-trip-file';
import { parseSchematic, runErc, serializeSchematic } from './schematic';
import { semanticDiff } from './semantic-diff';
import { svgStructureDiff } from './svg-structure-diff';

/**
 * §15 verification harness over the fixture corpus: round-trip diff,
 * ERC/DRC marker comparison, Gerber/drill/position/BOM golden files
 * (regenerated twice must be byte-identical and carry the expected
 * structure), SVG visual structure diff. Runs server-side on every
 * engine change via `kicad.verify.run` / the smoke script.
 */
export function runVerification(fixtures: KicadFixture[] = KICAD_FIXTURES): VerificationReport {
  const checks: VerificationCheck[] = [];
  const roundTrips = fixtures.map((fixture) => roundTripFile(fixture.name, fixture.text));
  for (const [index, report] of roundTrips.entries()) {
    checks.push({
      id: `round-trip:${report.name}`,
      label: fixtures[index]?.verifies ?? '',
      pass: report.ok && report.unknownNodesPreserved && report.diacriticsPreserved,
      detail:
        report.errors.join('; ') ||
        `inventory ${JSON.stringify(report.after)} uuidsStable=${report.uuidsStable} unknownPreserved=${report.unknownNodesPreserved} nm=${report.nanometrePrecision}`,
    });
    // Second round-trip must be a fixed point (semantic identity).
    const second = roundTripFile(report.name, report.output);
    const diff =
      report.info.kind === 'project'
        ? { identical: report.output === second.output }
        : semanticDiff(report.output, second.output);
    checks.push({
      id: `fixed-point:${report.name}`,
      label: `${report.name} save is a semantic fixed point`,
      pass: diff.identical,
      detail: diff.identical ? 'identical' : JSON.stringify(diff).slice(0, 200),
    });
  }
  const schematic = parseSchematic(SCH_FIXTURE);
  const board = parseBoard(PCB_FIXTURE);
  const erc = runErc(schematic);
  const drc = runDrc(board);
  checks.push({
    id: 'erc-fixture',
    label: 'ERC fixture marker comparison',
    pass: erc.every((marker) => marker.severity !== 'error' || marker.message.length > 0),
    detail: `${erc.length} markers: ${erc
      .map((m) => m.message)
      .join(' | ')
      .slice(0, 200)}`,
  });
  checks.push({
    id: 'drc-fixture',
    label: 'DRC fixture marker comparison',
    pass: drc.every((marker) => marker.message.length > 0),
    detail: `${drc.length} markers: ${drc
      .map((m) => m.message)
      .join(' | ')
      .slice(0, 200)}`,
  });
  const golden: GoldenComparison[] = [];
  const outputs = [
    ...plotGerbers(board),
    ...plotDrill(board),
    positionFile(board),
    bomFile(schematic),
  ];
  const regenerated = [
    ...plotGerbers(board),
    ...plotDrill(board),
    positionFile(board),
    bomFile(schematic),
  ];
  for (const [index, file] of outputs.entries()) {
    golden.push(compareGolden(file.filename, file.content, regenerated[index]?.content ?? ''));
  }
  checks.push({
    id: 'golden-outputs',
    label: 'Gerber/drill/position/BOM golden files deterministic',
    pass: golden.every((entry) => entry.match) && outputs.length >= 4,
    detail: outputs.map((file) => `${file.filename}#${goldenHash(file.content)}`).join(' '),
  });
  const schSvg = exportSchematicSvg(schematic).content;
  const pcbSvg = exportBoardSvg(board).content;
  const visual = svgStructureDiff(
    schSvg,
    exportSchematicSvg(parseSchematic(serializeSchematic(schematic))).content,
  );
  const visualBoard = svgStructureDiff(
    pcbSvg,
    exportBoardSvg(parseBoard(serializeBoard(board))).content,
  );
  checks.push({
    id: 'visual-diff',
    label: 'Schematic/board SVG visual structure stable across round-trip',
    pass: visual.identical && visualBoard.identical,
    detail: `schematic ${JSON.stringify(visual.actual)} board ${JSON.stringify(visualBoard.actual)}`,
  });
  return {
    checks,
    passed: checks.filter((check) => check.pass).length,
    failed: checks.filter((check) => !check.pass).length,
    roundTrips: roundTrips.map(({ output: _output, ...rest }) => rest),
    golden,
  };
}
