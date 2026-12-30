/**
 * KiCad slice 1 smoke: s-expression round-trip with unknown-node
 * preservation, schematic serialize→parse, connectivity, ERC, symbol
 * library search/parse, and MCP tool projection of the kicad router.
 */

import { archiveManifest } from '../../packages/client/src/lib/kicad/archive-manifest';
import type { Board } from '../../packages/client/src/lib/kicad/board';
import { defaultProject } from '../../packages/client/src/lib/kicad/default-project';
import { defaultProjectLocal } from '../../packages/client/src/lib/kicad/default-project-local';
import { defaultWorksheet } from '../../packages/client/src/lib/kicad/default-worksheet';
import { expandPathVariables } from '../../packages/client/src/lib/kicad/expand-path-variables';
import {
  parseFootprint,
  serializeFootprint,
} from '../../packages/client/src/lib/kicad/library-files';
import { newProjectFiles } from '../../packages/client/src/lib/kicad/new-project-files';
import { parseDesignRules } from '../../packages/client/src/lib/kicad/parse-design-rules';
import { parseProject } from '../../packages/client/src/lib/kicad/parse-project';
import { parseProjectLocal } from '../../packages/client/src/lib/kicad/parse-project-local';
import { parseSexpr } from '../../packages/client/src/lib/kicad/parse-sexpr';
import { parseSymbolLibraryText } from '../../packages/client/src/lib/kicad/parse-symbol-library-text';
import { parseWorksheet } from '../../packages/client/src/lib/kicad/parse-worksheet';
import { projectTree } from '../../packages/client/src/lib/kicad/project-tree';
import {
  compileNets,
  emptySchematic,
  newUuid,
  parseSchematic,
  runErc,
  serializeSchematic,
} from '../../packages/client/src/lib/kicad/schematic';
import { serializeDesignRules } from '../../packages/client/src/lib/kicad/serialize-design-rules';
import { serializeProject } from '../../packages/client/src/lib/kicad/serialize-project';
import { serializeProjectLocal } from '../../packages/client/src/lib/kicad/serialize-project-local';
import { serializeSexpr } from '../../packages/client/src/lib/kicad/serialize-sexpr';
import { serializeSymbolLibrary } from '../../packages/client/src/lib/kicad/serialize-symbol-library';
import { serializeWorksheet } from '../../packages/client/src/lib/kicad/serialize-worksheet';
import { setTextVariable } from '../../packages/client/src/lib/kicad/set-text-variable';
import { substituteTextVariables } from '../../packages/client/src/lib/kicad/substitute-text-variables';
import {
  parseSymbolLibrary,
  searchSymbols,
} from '../../packages/client/src/lib/kicad/symbol-library';
import { textVariables } from '../../packages/client/src/lib/kicad/text-variables';
import { validateDesignRules } from '../../packages/client/src/lib/kicad/validate-design-rules';

let failures = 0;
function check(name: string, condition: boolean) {
  console.log(`${condition ? 'ok' : 'FAIL'} ${name}`);
  if (!condition) failures++;
}

// S-expression round-trip incl. quoted strings and unknown nodes.
const sample = `(kicad_sch (version 20231120) (generator "eeschema")
  (uuid "11111111-1111-1111-1111-111111111111") (paper "A4")
  (future_field (nested "keep \\"me\\"") 42)
  (lib_symbols)
  (wire (pts (xy 10 10) (xy 20 10)) (stroke (width 0) (type default))
    (uuid "22222222-2222-2222-2222-222222222222"))
  (sheet_instances (path "/" (page "1"))) (embedded_fonts no))`;
const parsed = parseSchematic(sample);
check('unknown node preserved', parsed.preserved.length === 1);
check('wire parsed', parsed.wires.length === 1 && parsed.wires[0]?.points.length === 2);
const reserialised = serializeSchematic(parsed);
check(
  'unknown node re-emitted',
  reserialised.includes('future_field') && reserialised.includes('keep'),
);
check('sexpr round-trip stable', serializeSexpr(parseSexpr(reserialised)).length > 0);

// Build a divider: VCC - R1 - node MID - R2 - GND, label on MID.
const schematic = emptySchematic();
const place = (libId: string, reference: string, value: string, x: number, y: number) => ({
  uuid: newUuid(),
  libId,
  reference,
  value,
  footprint: '',
  x,
  y,
  angle: 0,
});
schematic.symbols.push(
  place('power:VCC', '#PWR1', 'VCC', 50, 30),
  place('Device:R', 'R1', '10k', 50, 40),
  place('Device:R', 'R2', '10k', 50, 55),
  place('power:GND', '#PWR2', 'GND', 50, 70),
);
const wire = (points: Array<[number, number]>) => ({ uuid: newUuid(), points });
schematic.wires.push(
  wire([
    [50, 30],
    [50, 36.19],
  ]), // VCC to R1 pin 1 (y-3.81)
  wire([
    [50, 43.81],
    [50, 51.19],
  ]), // R1 pin 2 to R2 pin 1
  wire([
    [50, 58.81],
    [50, 70],
  ]), // R2 pin 2 to GND
);
schematic.labels.push({ uuid: newUuid(), text: 'MID', x: 50, y: 47.5, kind: 'label' });

const nets = compileNets(schematic);
const names = nets.map((net) => net.name);
check('VCC net compiled', names.includes('VCC'));
check('GND net compiled', names.includes('GND'));
check('MID label net compiled', names.includes('MID'));
const mid = nets.find((net) => net.name === 'MID');
check('MID joins R1.2 and R2.1', mid?.pins.length === 2);
check('ERC clean on divider', runErc(schematic).length === 0);

// Serialize → parse round-trip keeps symbols/wires/labels.
const roundTripped = parseSchematic(serializeSchematic(schematic));
check('round-trip symbols', roundTripped.symbols.length === 4);
check('round-trip wires', roundTripped.wires.length === 3);
check('round-trip labels', roundTripped.labels[0]?.text === 'MID');
check('round-trip embedded symbols', roundTripped.embeddedSymbols.length >= 3);
check(
  'round-trip nets stable',
  compileNets(roundTripped)
    .map((n) => n.name)
    .join() === names.join(),
);

// ERC catches duplicate references and floating pins.
const broken = emptySchematic();
broken.symbols.push(place('Device:R', 'R1', '1k', 20, 20), place('Device:C', 'R1', '1u', 40, 20));
const markers = runErc(broken);
check(
  'ERC duplicate reference',
  markers.some((m) => m.rule === 'duplicate_reference'),
);
check(
  'ERC unconnected pin',
  markers.some((m) => m.rule === 'unconnected_pin'),
);

// Symbol library search + .kicad_sym parse.
check('library search resistor', searchSymbols('resistor')[0]?.libId === 'Device:R');
const library = parseSymbolLibrary(
  parseSexpr(`(kicad_symbol_lib (version 20231120)
  (symbol "Device:Test" (property "Reference" "U" (at 0 0 0))
    (symbol "Test_1_1" (rectangle (start -2.54 2.54) (end 2.54 -2.54))
      (pin input line (at -5.08 0 0) (length 2.54) (name "IN") (number "1")))))`),
);
check('kicad_sym parse', library[0]?.libId === 'Device:Test' && library[0]?.pins[0]?.name === 'IN');

// Board slice 2: forward annotation, ratsnest, routing, DRC, .kicad_pcb round-trip.
const {
  boardFromSchematic,
  netName,
  padPosition,
  parseBoard,
  ratsnest,
  routePoints,
  runDrc,
  serializeBoard,
  updateBoardFromSchematic,
} = await import('../../packages/client/src/lib/kicad/board');
schematic.symbols.forEach((symbol) => {
  if (symbol.reference === 'R1' || symbol.reference === 'R2') {
    symbol.footprint = 'Resistor_SMD:R_0603_1608Metric';
  }
});
const board = boardFromSchematic(schematic);
check('forward annotation places R1+R2', board.footprints.length === 2);
check(
  'pad nets assigned',
  board.footprints.every((fp) => fp.pads.every((pad) => pad.netId !== 0)),
);
const nestBefore = ratsnest(board);
check(
  'ratsnest: MID unrouted (VCC/GND single-pad)',
  nestBefore.length === 1 && nestBefore[0]?.net === 'MID',
);
// Route MID pad-to-pad with a 45° corner; ratsnest drops to 2.
const midLine = nestBefore.find((line) => line.net === 'MID') as NonNullable<
  (typeof nestBefore)[number]
>;
const points = routePoints(midLine.from, midLine.to);
check('45 route corner', routePoints([0, 0], [10, 4]).length === 3 && points.length >= 2);
points.slice(1).forEach((end, i) => {
  board.tracks.push({
    uuid: newUuid(),
    start: points[i] as [number, number],
    end,
    width: 0.25,
    layer: 'F.Cu',
    netId: midLine.netId,
  });
});
check('ratsnest after routing MID', ratsnest(board).length === 0);
// Short: track of another net across R1 pad.
const r1 = board.footprints.find((fp) => fp.reference === 'R1') as NonNullable<
  (typeof board.footprints)[number]
>;
const [padX, padY] = padPosition(r1, r1.pads[0] as NonNullable<(typeof r1.pads)[number]>);
board.tracks.push({
  uuid: newUuid(),
  start: [padX - 2, padY],
  end: [padX + 2, padY],
  width: 0.25,
  layer: 'F.Cu',
  netId: board.nets.find((n) => n.name === 'GND')?.id ?? 0,
});
check(
  'DRC detects short',
  runDrc(board).some((m) => m.rule === 'shorting'),
);
board.tracks.pop();
// Zone + via + outline, then round-trip.
board.zones.push({
  uuid: newUuid(),
  netId: board.nets.find((n) => n.name === 'GND')?.id ?? 0,
  layer: 'B.Cu',
  priority: 0,
  clearance: 0.5,
  polygon: [
    [10, 10],
    [60, 10],
    [60, 60],
    [10, 60],
  ],
});
board.vias.push({
  uuid: newUuid(),
  x: 30,
  y: 30,
  size: 0.6,
  drill: 0.3,
  layers: ['F.Cu', 'B.Cu'],
  netId: midLine.netId,
});
board.graphics.push({
  uuid: newUuid(),
  kind: 'rect',
  layer: 'Edge.Cuts',
  start: [5, 5],
  end: [70, 70],
  width: 0.1,
});
const boardText = serializeBoard(board);
const boardRoundTrip = parseBoard(boardText);
check(
  'board round-trip footprints/tracks/vias/zones',
  boardRoundTrip.footprints.length === 2 &&
    boardRoundTrip.tracks.length === board.tracks.length &&
    boardRoundTrip.vias.length === 1 &&
    boardRoundTrip.zones.length === 1,
);
check(
  'board round-trip nets',
  netName(boardRoundTrip, boardRoundTrip.footprints[0]?.pads[0]?.netId ?? 0) === 'VCC',
);
check(
  'board round-trip outline',
  boardRoundTrip.graphics.some((g) => g.layer === 'Edge.Cuts'),
);
// Re-annotation preserves placement, reports removals.
const movedX = (board.footprints[0] as NonNullable<(typeof board.footprints)[number]>).x + 5;
(board.footprints[0] as NonNullable<(typeof board.footprints)[number]>).x = movedX;
const reannotated = updateBoardFromSchematic(board, schematic);
check(
  're-annotation preserves placement',
  reannotated.board.footprints[0]?.x === movedX && reannotated.added.length === 0,
);

// Manufacturing slice 3: Gerber/drill/position/BOM/IPC-356/preflight.
const { bomFile } = await import('../../packages/client/src/lib/kicad/bom-file');
const { fabricationBundle } = await import(
  '../../packages/client/src/lib/kicad/fabrication-bundle'
);
const { gerberJobFile } = await import('../../packages/client/src/lib/kicad/gerber-job-file');
const { ipc356File } = await import('../../packages/client/src/lib/kicad/ipc356-file');
const { plotDrill } = await import('../../packages/client/src/lib/kicad/plot-drill');
const { plotGerbers } = await import('../../packages/client/src/lib/kicad/plot-gerbers');
const { positionFile } = await import('../../packages/client/src/lib/kicad/position-file');
const { preflight } = await import('../../packages/client/src/lib/kicad/preflight');
const gerbers = plotGerbers(board, { projectName: 'divider' });
check('gerber set has 9 fab layers', gerbers.length === 9);
const topCopper = gerbers.find((f) => f.filename === 'divider-F_Cu.gbr');
check(
  'gerber X2 + format header',
  Boolean(topCopper?.content.includes('%TF.FileFunction,Copper,L1,Top*%')) &&
    Boolean(topCopper?.content.includes('%FSLAX46Y46*%')) &&
    Boolean(topCopper?.content.includes('M02*')),
);
check(
  'gerber flashes pads + draws tracks',
  Boolean(topCopper?.content.includes('D03*')) && Boolean(topCopper?.content.includes('D01*')),
);
const bottomCopper = gerbers.find((f) => f.filename === 'divider-B_Cu.gbr');
check('gerber zone region on B.Cu', Boolean(bottomCopper?.content.includes('G36*')));
const drill = plotDrill(board, { projectName: 'divider' });
check(
  'excellon PTH has via tool + hole',
  drill[0]?.filename === 'divider-PTH.drl' &&
    drill[0].content.includes('METRIC') &&
    drill[0].content.includes('T1C0.300') &&
    drill[0].content.includes('X30.000Y-30.000'),
);
check('excellon combined single file', plotDrill(board, { separate: false }).length === 1);
const positions = positionFile(board);
check(
  'position csv rows',
  positions.content.startsWith('Ref,Val,Package,PosX,PosY,Rot,Side') &&
    positions.content.includes('R1,10k,R_0603_1608Metric'),
);
check(
  'position ascii + smd filter',
  positionFile(board, { format: 'ascii', smdOnly: true }).content.includes('R2'),
);
const bom = bomFile(schematic);
check(
  'bom groups R1+R2 quantity 2',
  bom.content.includes('"R1, R2",10k,Resistor_SMD:R_0603_1608Metric,2'),
);
check('bom tsv', bomFile(schematic, { format: 'tsv' }).filename === 'bom.tsv');
check(
  'ipc356 records',
  ipc356File(board).content.includes('327VCC') && ipc356File(board).content.includes('999'),
);
const job = JSON.parse(gerberJobFile(board, { projectName: 'divider' }).content);
check('gbrjob specs', job.GeneralSpecs.LayerNumber === 2 && job.FilesAttributes.length === 9);
const report = preflight(board);
check(
  'preflight outline+footprints ok, unrouted none',
  report.checks.find((c) => c.name === 'Board outline')?.ok === true &&
    report.unroutedNets.length === 0,
);
check('fabrication bundle complete', fabricationBundle(board).length === 14);

// Slice 4 calculators.
const { trackWidth } = await import('../../packages/client/src/lib/kicad/track-width');
const { microstrip } = await import('../../packages/client/src/lib/kicad/microstrip');
const { resistorColourDecode } = await import(
  '../../packages/client/src/lib/kicad/resistor-colour-decode'
);
const track = trackWidth({
  currentA: 1,
  temperatureRiseC: 10,
  copperThicknessUm: 35,
  layer: 'external',
});
check('calculator track width ~0.3mm', track.widthMm > 0.25 && track.widthMm < 0.35);
check(
  'calculator microstrip ~50 ohm',
  Math.abs(
    microstrip({ widthMm: 0.45, heightMm: 0.2, dielectricConstant: 4.4 }).impedanceOhm - 50,
  ) < 10,
);
check(
  'calculator colour code',
  resistorColourDecode(['yellow', 'violet', 'red', 'gold']).resistanceOhm === 4700,
);

// Slice 5 annotation + ERC + netlist export.
const { annotateSchematic } = await import(
  '../../packages/client/src/lib/kicad/annotate-schematic'
);
const { ercReport } = await import('../../packages/client/src/lib/kicad/erc-report');
const { exportNetlist } = await import('../../packages/client/src/lib/kicad/export-netlist');
const { runErcFull } = await import('../../packages/client/src/lib/kicad/run-erc-full');
const annotated = annotateSchematic(schematic);
check('annotation keeps references', annotated.changes.length === 0);
const reset = annotateSchematic(schematic, { existing: 'reset' });
check(
  'annotation reset renumbers',
  reset.schematic.symbols.filter((s) => s.reference.startsWith('R')).length === 2,
);
check(
  'ERC full clean of errors',
  runErcFull(schematic).filter((m) => m.severity === 'error').length === 0,
);
check('ERC report text', ercReport(runErcFull(schematic), 'text').length > 0);
check(
  'netlist formats',
  (['kicad', 'cadstar', 'orcadpcb2', 'pads', 'spice'] as const).every((format) =>
    exportNetlist(schematic, format).includes('R1'),
  ),
);

// Slice 6: project files.
const proj = setTextVariable(defaultProject('demo board'), 'REV', 'B');
const projText = serializeProject(proj);
const projBack = parseProject(projText);
check('kicad_pro round-trip name', projBack.name === 'demo_board');
check('kicad_pro text variable', textVariables(projBack).REV === 'B');
check(
  'text variable substitution',
  substituteTextVariables('Rev ${REV} ${MISSING}', { REV: 'B' }) === 'Rev B ${MISSING}',
);
check(
  'path variable expansion',
  expandPathVariables(
    '${KIPRJMOD}/lib/${KICAD9_3DMODEL_DIR}',
    { KICAD9_3DMODEL_DIR: '/models' },
    '/proj',
  ) === '/proj/lib//models',
);
const unknownProj = parseProject(
  JSON.stringify({ meta: { filename: 'x.kicad_pro', version: 3 }, future_section: { keep: 1 } }),
);
check('kicad_pro unknown keys preserved', serializeProject(unknownProj).includes('future_section'));
check(
  'kicad_prl round-trip',
  parseProjectLocal(serializeProjectLocal(defaultProjectLocal())).raw.meta !== undefined,
);
check(
  'new project files',
  newProjectFiles('demo')
    .map((f) => f.path)
    .join(',') === 'demo.kicad_pro,demo.kicad_prl',
);
check(
  'project tree order',
  projectTree(['b.kicad_pcb', 'a.kicad_pro', 'c.kicad_sch'])[0]?.kind === 'project',
);
check(
  'archive manifest bytes',
  archiveManifest([{ path: 'a.kicad_pro', text: '{}' }])[0]?.bytes === 2,
);

// Slice 7: templates + archive safety + recent projects.
const { BUILTIN_TEMPLATES } = await import('../../packages/client/src/lib/kicad/project-templates');
const { instantiateTemplate } = await import(
  '../../packages/client/src/lib/kicad/instantiate-template'
);
const { templateById } = await import('../../packages/client/src/lib/kicad/template-by-id');
const { addRecentProject } = await import('../../packages/client/src/lib/kicad/add-recent-project');
const { checkArchiveEntries } = await import(
  '../../packages/client/src/lib/kicad/check-archive-entries'
);
const { safeArchivePath } = await import('../../packages/client/src/lib/kicad/safe-archive-path');
check('template gallery populated', BUILTIN_TEMPLATES.length >= 8);
const hatFiles = instantiateTemplate(templateById('raspberry-pi-hat'), 'hat demo', {
  VENDOR: 'Acme',
});
check(
  'template instantiation file set',
  hatFiles.map((f) => f.path).join(',') ===
    'hat_demo.kicad_pro,hat_demo.kicad_prl,hat_demo.kicad_sch,hat_demo.kicad_pcb,README.md',
);
check(
  'template variables substituted',
  (hatFiles.find((f) => f.path === 'README.md')?.text ?? '').includes('Acme'),
);
check('archive path traversal refused', safeArchivePath('../evil') === null);
check(
  'archive entry check',
  checkArchiveEntries(hatFiles.map((f) => ({ path: f.path, bytes: f.text.length }))).ok,
);
check(
  'recent projects dedupe',
  addRecentProject(addRecentProject([], { path: '/a', name: 'a' }, 1), { path: '/a', name: 'a' }, 2)
    .length === 1,
);

// Slice 8 library/rule/worksheet file formats.
check(
  '.kicad_sym round-trip',
  parseSymbolLibraryText(serializeSymbolLibrary(searchSymbols('resistor'))).symbols.length > 0,
);
const fp = parseFootprint(
  '(footprint "R_0603" (layer "F.Cu") (attr smd) (pad "1" smd rect (at -0.8 0) (size 0.8 0.95) (layers "F.Cu")))',
);
check('.kicad_mod round-trip', parseFootprint(serializeFootprint(fp)).pads.length === 1);
const dru = parseDesignRules(
  '(version 1) (rule "hv" (condition "A.NetClass == \'HV\'") (constraint clearance (min 2.5mm)))',
);
check(
  '.kicad_dru round-trip + validate',
  parseDesignRules(serializeDesignRules(dru)).rules[0]?.name === 'hv' &&
    validateDesignRules(dru).ok,
);
check(
  '.kicad_wks round-trip',
  parseWorksheet(serializeWorksheet(defaultWorksheet())).items.length > 0,
);

// Slice 9: board setup, stackup, net classes, expanded DRC.
const { emptyBoard: emptyBoard9, netIdFor: netIdFor9 } = await import(
  '../../packages/client/src/lib/kicad/board'
);
const setupLib = {
  ...(await import('../../packages/client/src/lib/kicad/apply-stackup-preset')),
  ...(await import('../../packages/client/src/lib/kicad/board-statistics')),
  ...(await import('../../packages/client/src/lib/kicad/copper-layer-names')),
  ...(await import('../../packages/client/src/lib/kicad/default-board-design-setup')),
  ...(await import('../../packages/client/src/lib/kicad/default-net-class')),
  ...(await import('../../packages/client/src/lib/kicad/parse-length-mm')),
  ...(await import('../../packages/client/src/lib/kicad/parse-stackup')),
  ...(await import('../../packages/client/src/lib/kicad/resolve-net-class')),
  ...(await import('../../packages/client/src/lib/kicad/serialize-stackup')),
  ...(await import('../../packages/client/src/lib/kicad/stackup-thickness-mm')),
  ...(await import('../../packages/client/src/lib/kicad/validate-board-design-setup')),
};
const { runDrcFull } = await import('../../packages/client/src/lib/kicad/run-drc-full');
const setup9 = setupLib.applyStackupPreset(setupLib.defaultBoardDesignSetup(), '4l-1.6');
check(
  'stackup preset thickness 1.6mm',
  Math.abs(setupLib.stackupThicknessMm(setup9.stackup) - 1.6) < 0.005,
);
check('setup validates clean', setupLib.validateBoardDesignSetup(setup9).length === 0);
check('copper layers 1-32', setupLib.copperLayerNames(32).length === 32);
check('unit parsing mil', Math.abs(setupLib.parseLengthMm('8mil') - 0.2032) < 1e-9);
setup9.netClasses.push({
  ...setupLib.defaultNetClass('HV'),
  clearance: 2.5,
  priority: 10,
  patterns: ['HV_*'],
});
check('net class pattern resolution', setupLib.resolveNetClass(setup9, 'HV_MAINS').name === 'HV');
const board9 = emptyBoard9();
const hv9 = netIdFor9(board9, 'HV_MAINS');
const gnd9 = netIdFor9(board9, 'GND');
board9.tracks.push(
  { uuid: 's9a', start: [5, 10], end: [20, 10], width: 0.25, layer: 'F.Cu', netId: hv9 },
  { uuid: 's9b', start: [5, 10.75], end: [20, 10.75], width: 0.25, layer: 'F.Cu', netId: gnd9 },
);
check(
  'expanded DRC net-class clearance',
  runDrcFull(board9, setup9).some((m) => m.rule === 'clearance' && m.message.includes('2.5mm')),
);
check(
  'stackup sexpr round-trip',
  setupLib.parseStackup(setupLib.serializeStackup(setup9.stackup)).entries.length ===
    setup9.stackup.entries.length,
);
check('board statistics', setupLib.boardStatistics(board9).tracks === 2);

// MCP projection: kicad procedures become dockflow_kicad_* tools.
const { appRouter } = await import('../../packages/server/src/trpc');
const { buildToolRegistry } = await import('../../packages/server/src/mcp/build-tool-registry');
const kicadTools = buildToolRegistry(appRouter).filter((tool) =>
  tool.name.startsWith('dockflow_kicad_'),
);
check('MCP kicad tools projected', kicadTools.length >= 54);
check(
  'MCP annotate/netlist tools projected',
  kicadTools.some((tool) => tool.name === 'dockflow_kicad_schematic_annotate') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_schematic_netlistExport'),
);
check(
  'MCP calculator tools projected',
  kicadTools.some((tool) => tool.name === 'dockflow_kicad_calculator_trackWidth'),
);
check(
  'MCP project tools projected',
  kicadTools.some((tool) => tool.name === 'dockflow_kicad_project_create'),
);
check(
  'MCP template/archive tools projected',
  kicadTools.some((tool) => tool.name === 'dockflow_kicad_project_instantiateTemplate') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_project_archive') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_project_unarchive'),
);
check(
  'MCP library-file tools projected',
  kicadTools.some((tool) => tool.name === 'dockflow_kicad_files_parseFootprint') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_files_parseDesignRules') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_files_parseWorksheet'),
);
check(
  'MCP setup tools projected',
  kicadTools.some((tool) => tool.name === 'dockflow_kicad_setup_drc') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_setup_applyPreset') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_setup_statistics'),
);
// Slice 10: placement operations.
const placementLib = {
  ...(await import('../../packages/client/src/lib/kicad/array-footprint')),
  ...(await import('../../packages/client/src/lib/kicad/distribute-footprints')),
};
const { instantiateFootprint: instantiate10 } = await import(
  '../../packages/client/src/lib/kicad/board'
);
const board10 = emptyBoard9();
board10.footprints = [
  instantiate10('Resistor_SMD:R_0603_1608Metric', 'R1', '10k', 0, 0),
  instantiate10('Resistor_SMD:R_0603_1608Metric', 'R2', '10k', 3, 9),
  instantiate10('Resistor_SMD:R_0603_1608Metric', 'R3', '10k', 10, 4),
];
const distributed10 = placementLib.distributeFootprints(
  board10,
  board10.footprints.map((fp) => fp.uuid),
  'horizontal',
);
check('placement distribute', distributed10.board.footprints[1]?.x === 5);
const arrayed10 = placementLib.arrayFootprint(board10, board10.footprints[0]!.uuid, {
  kind: 'grid',
  rows: 2,
  columns: 2,
  pitchX: 10,
  pitchY: 10,
});
check(
  'placement array numbering',
  arrayed10.created.length === 3 && arrayed10.board.footprints.some((fp) => fp.reference === 'R6'),
);
check(
  'MCP placement tools projected',
  kicadTools.some((tool) => tool.name === 'dockflow_kicad_placement_align') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_placement_array') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_placement_setPosition'),
);
// Slice 11: 3D viewer scene engine.
const view3d = await import('../../packages/client/src/lib/kicad/view3d');
const scene11 = view3d.buildBoardScene(board10);
check(
  '3d scene substrate + components',
  scene11.boxes.some((b) => b.kind === 'substrate') &&
    scene11.boxes.some((b) => b.kind === 'component'),
);
check('3d gltf export', JSON.parse(view3d.exportGltf(board10)).asset.version === '2.0');
check(
  'MCP view3d tools projected',
  kicadTools.some((tool) => tool.name === 'dockflow_kicad_view3d_scene') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_view3d_collisions') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_view3d_exportGltf'),
);
// Slice 41: STEP/VRML models, enclosure, presentation, STEP board export.
const stepModel = {
  ...(await import('../../packages/client/src/lib/kicad/export-step-meshes')),
  ...(await import('../../packages/client/src/lib/kicad/parse-step-model')),
};
const vrmlModel = await import('../../packages/client/src/lib/kicad/vrml-model');
const modelMesh = { ...(await import('../../packages/client/src/lib/kicad/box-mesh')) };
const stepText = stepModel.exportStepMeshes(
  [modelMesh.boxMesh('R1', [0, 0, 0.4], [2, 1.25, 0.8])],
  'smoke',
);
const parsedStep = stepModel.parseStepModel(stepText);
check(
  '3d STEP model parse',
  parsedStep.meshes.length === 1 && parsedStep.meshes[0]!.faces.length === 12,
);
const parsedVrml = vrmlModel.parseVrmlModel(
  '#VRML V2.0 utf8\nShape { appearance Appearance { material Material { diffuseColor 0 1 0 } } geometry Box { size 2 1 3 } }',
);
check('3d VRML model parse', parsedVrml.meshes.length === 1);
const ref41 = board10.footprints[0]?.reference ?? 'R1';
const scene41 = view3d.buildBoardScene(board10, {
  modelMeshes: { [ref41]: parsedStep.meshes },
  enclosure: { meshes: parsedVrml.meshes, opacity: 0.3 },
});
check(
  '3d model mesh + enclosure in scene',
  scene41.boxes.some((b) => b.kind === 'model') &&
    scene41.boxes.some((b) => b.kind === 'enclosure' && b.opacity === 0.3),
);
const boardStep41 = view3d.exportBoardStep(board10, {
  modelMeshes: { [ref41]: parsedStep.meshes },
  excludeReferences: board10.footprints.slice(1).map((fp) => fp.reference),
});
const reparsed41 = stepModel.parseStepModel(boardStep41);
check(
  '3d STEP board export filtered round-trip',
  reparsed41.meshes.some((m) => m.name === ref41) && reparsed41.meshes.length === 2,
);
check(
  '3d presentation normalise',
  view3d.normalizePresentation({ mode: 'fast', lightIntensity: 99 }).lightIntensity === 3,
);
check(
  'MCP view3d model tools projected',
  kicadTools.some((tool) => tool.name === 'dockflow_kicad_view3d_model') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_view3d_resolveModel') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_view3d_exportStep') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_view3d_enclosure'),
);
// Slice 12: symbol editor engine.
const symbolEditor = await import('../../packages/client/src/lib/kicad/symbol-editor');
const wizard12 = symbolEditor.wizardSymbol({ kind: 'qfp', name: 'QFP32', pinCount: 32 });
check('symbol wizard qfp pins', wizard12.pins.length === 32);
check(
  'symbol checker + pin list',
  symbolEditor.parsePinList('1 VCC power_in\n2 GND').length === 2 &&
    symbolEditor.checkSymbol(wizard12).some((issue) => issue.rule === 'footprint'),
);
check(
  'symbol library export/import round-trip',
  symbolEditor.importSymbolLibrary(symbolEditor.exportSymbolLibrary([wizard12]))[0]?.pins.length ===
    32,
);
check(
  'MCP symbol tools projected',
  kicadTools.some((tool) => tool.name === 'dockflow_kicad_symbol_wizard') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_symbol_check') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_symbol_applyPinTable'),
);
// Slice 13: footprint editor engine.
const footprintEditor = await import('../../packages/client/src/lib/kicad/footprint-editor');
const qfn13 = footprintEditor.wizardFootprint({
  kind: 'qfn',
  name: 'QFN-32',
  pinCount: 32,
  bodyWidth: 5,
  exposedPad: 3.1,
});
check(
  'footprint qfn exposed pad + thermal vias',
  qfn13.pads.filter((pad) => pad.number === 'EP').length === 10 &&
    footprintEditor.checkFootprint(qfn13).every((issue) => issue.severity !== 'error'),
);
check(
  'footprint bga depopulation + ipc7351 name',
  footprintEditor.wizardFootprint({
    kind: 'bga',
    name: 'BGA',
    rows: 8,
    cols: 8,
    depopulate: ['A1'],
  }).pads.length === 63 &&
    footprintEditor.ipc7351Name({
      family: 'QFN',
      pinCount: 32,
      bodyWidth: 5,
      bodyLength: 5,
      pitch: 0.5,
    }) === 'QFN-32-0500X0500-P0050-N',
);
check(
  'footprint .pretty export/import round-trip',
  footprintEditor.importFootprintLibrary(footprintEditor.exportFootprintLibrary([qfn13]))
    .footprints[0]?.pads.length === qfn13.pads.length,
);
check(
  'MCP footprint tools projected',
  kicadTools.some((tool) => tool.name === 'dockflow_kicad_footprint_wizard') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_footprint_check') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_footprint_pinPadMapping'),
);
check(
  'MCP output tools projected',
  kicadTools.some((tool) => tool.name === 'dockflow_kicad_output_fabricationBundle'),
);

// Slice 14: SPICE simulation with the real ngspice binary.
const spice = await import('../../packages/client/src/lib/kicad/spice');
const { runNgspice } = await import('../../packages/server/src/kicad-spice');
const simSchematic = emptySchematic();
const simSymbol = (libId: string, reference: string, value: string, x: number, y: number) => ({
  uuid: `sim-${reference}`,
  libId,
  reference,
  value,
  footprint: '',
  x,
  y,
  angle: 0,
});
simSchematic.symbols = [
  simSymbol('Device:R', 'V1', '5', 0, 10),
  simSymbol('Device:R', 'R1', '10k', 20, 10),
  simSymbol('Device:C', 'C1', '100n', 20, 30),
  simSymbol('power:GND', '#PWR1', 'GND', 0, 23.81),
  simSymbol('power:GND', '#PWR2', 'GND', 20, 43.81),
];
const simWire = (points: Array<[number, number]>, id: string) => ({ uuid: id, points });
simSchematic.wires = [
  simWire(
    [
      [0, 6.19],
      [20, 6.19],
    ],
    'w1',
  ),
  simWire(
    [
      [20, 13.81],
      [20, 26.19],
    ],
    'w2',
  ),
  simWire(
    [
      [0, 13.81],
      [0, 23.81],
    ],
    'w3',
  ),
  simWire(
    [
      [20, 33.81],
      [20, 43.81],
    ],
    'w4',
  ),
];
simSchematic.labels = [
  { uuid: 'l1', text: 'OUT', x: 20, y: 20, kind: 'label' },
  { uuid: 'l2', text: 'IN', x: 0, y: 6.19, kind: 'label' },
];
const opRun = await runNgspice(
  spice.buildSpiceNetlist(simSchematic, { analysis: { kind: 'op' } }).netlist,
);
check(
  'spice operating point (RC charged to 5 V)',
  Math.abs((opRun.result ? (spice.operatingPointVoltages(opRun.result).out ?? 0) : 0) - 5) < 0.01,
);
const acRun = await runNgspice(
  spice.buildSpiceNetlist(simSchematic, {
    analysis: { kind: 'ac', sweep: 'dec', points: 20, startFreq: 10, stopFreq: 100_000 },
  }).netlist,
);
const acOut = acRun.result?.traces.find((trace) => trace.name === 'v(out)');
const acMag = acOut ? spice.acMagnitudePhase(acOut).magnitudeDb : [];
// RC cutoff 1/(2pi*10k*100n) = 159 Hz: -3 dB near there, ~-36 dB at 10 kHz.
check(
  'spice AC magnitude rolls off past cutoff',
  acMag.length > 40 && (acMag[acMag.length - 1] ?? 0) < -30,
);
check(
  'MCP spice tools projected',
  kicadTools.some((tool) => tool.name === 'dockflow_kicad_spice_run') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_spice_sweep') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_spice_models'),
);

// Slice 15: manufacturing outputs completion.
const outputs15 = {
  ...(await import('../../packages/client/src/lib/kicad/manufacturing-outputs')),
  ...(await import('../../packages/client/src/lib/kicad/fab-bundle')),
  ...(await import('../../packages/client/src/lib/kicad/interactive-bom-html')),
  ...(await import('../../packages/client/src/lib/kicad/ipc2581-file')),
  ...(await import('../../packages/client/src/lib/kicad/odb-plus-files')),
  ...(await import('../../packages/client/src/lib/kicad/run-output-job')),
};
const { boardFingerprint: fingerprint15 } = await import(
  '../../packages/client/src/lib/kicad/board-fingerprint'
);
const { plotGerbers: gerbers15 } = await import('../../packages/client/src/lib/kicad/plot-gerbers');
const { plotDrill: drill15 } = await import('../../packages/client/src/lib/kicad/plot-drill');
const { positionFile: position15 } = await import(
  '../../packages/client/src/lib/kicad/position-file'
);
const { preflight: preflight15 } = await import('../../packages/client/src/lib/kicad/preflight');
check(
  'gerber inch/5-decimal/aperture-macro options',
  gerbers15(board, { units: 'inch', decimalPlaces: 5, apertureMacros: true })[0]?.content.includes(
    '%MOIN*%',
  ) === true &&
    gerbers15(board, { apertureMacros: true })[0]?.content.includes('%AMRoundRect*') === true,
);
check(
  'drill zero suppression + minimal header',
  drill15(board, { separate: false, zeros: 'suppress-leading' })[0]?.content.includes(
    'METRIC,LZ',
  ) === true &&
    drill15(board, { separate: false, minimalHeader: true })[0]?.content.includes(';DRILL file') ===
      false,
);
check(
  'position gerber + DNP filter',
  position15(board, { format: 'gerber' }).content.includes('Component') &&
    !position15(board, { dnpReferences: ['R1'] }).content.includes('R1,'),
);
check(
  'jlcpcb fab preset naming',
  outputs15.fabBundle(board, 'jlcpcb', 'divider').some((f) => f.filename === 'divider.GTL') &&
    outputs15.fabBundle(board, 'jlcpcb', 'divider').some((f) => f.filename === 'divider.DRL'),
);
check(
  'ipc2581 + odb++ structure',
  outputs15.ipc2581File(board, schematic, 'divider').content.includes('<IPC-2581') &&
    outputs15.odbPlusFiles(board, 'divider').some((f) => f.filename === 'matrix/matrix'),
);
check(
  'layer plots all formats + drawings',
  outputs15.plotLayer(board, 'F.Cu', 'pdf').content.startsWith('%PDF') &&
    outputs15.plotLayer(board, 'F.Cu', 'dxf').content.includes('ENTITIES') &&
    outputs15.plotLayer(board, 'F.Cu', 'hpgl').content.includes('IN;') &&
    outputs15.assemblyDrawing(board, 'top', 'svg').content.includes('Assembly drawing') &&
    outputs15.fabricationDrawing(board, 'svg').content.includes('Drill table'),
);
const job15 = outputs15.BUILTIN_JOBS.find((entry) => entry.name === 'Full release');
const jobResult15 = job15
  ? outputs15.runOutputJob(board, schematic, job15, {
      projectName: 'divider',
      dnpReferences: ['R2'],
    })
  : null;
check(
  'full release job set + manifest + fingerprint',
  Boolean(jobResult15?.files.some((f) => f.filename.endsWith('MANIFEST.txt'))) &&
    jobResult15?.fingerprint === fingerprint15(board) &&
    preflight15(board, 'deadbeef').stale === true,
);
check(
  'interactive bom + variant bundle',
  outputs15.interactiveBomHtml(board, schematic).content.includes('data-ref="R1"') &&
    outputs15
      .variantBundle(board, schematic, 'lite', ['R2'])
      .some((f) => f.filename.includes('dnp-report')),
);
check(
  'MCP output tools projected (slice 15)',
  kicadTools.some((tool) => tool.name === 'dockflow_kicad_output_runJob') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_output_fabBundle') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_output_ipc2581') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_output_odbPlus'),
);

// Slice 16: import/export (§10)
const transfer16 = {
  ...(await import('../../packages/client/src/lib/kicad/apply-netlist-to-board')),
  ...(await import('../../packages/client/src/lib/kicad/import-export')),
  ...(await import('../../packages/client/src/lib/kicad/parse-netlist')),
  ...(await import('../../packages/client/src/lib/kicad/report-text')),
};
const interchange16 = {
  ...(await import('../../packages/client/src/lib/kicad/export-board-svg')),
  ...(await import('../../packages/client/src/lib/kicad/export-idf')),
  ...(await import('../../packages/client/src/lib/kicad/export-schematic-svg')),
  ...(await import('../../packages/client/src/lib/kicad/export-step')),
  ...(await import('../../packages/client/src/lib/kicad/import-dxf')),
};
const eagleSch16 = transfer16.importEagleSchematic(
  '<eagle><drawing><schematic><libraries><library name="rcl"><symbols><symbol name="R"><pin name="1" x="0" y="3.81" length="short" direction="pas" rot="R90"/><pin name="2" x="0" y="-3.81" length="short" direction="pas" rot="R270"/></symbol></symbols><devicesets><deviceset name="R" prefix="R"><gates><gate name="G$1" symbol="R" x="0" y="0"/></gates><devices><device name="" package="0603"/></devices></deviceset></devicesets></library></libraries><parts><part name="R1" library="rcl" deviceset="R" device="" value="10k"/></parts><sheets><sheet><instances><instance part="R1" gate="G$1" x="25.4" y="50.8"/></instances></sheet></sheets></schematic></drawing></eagle>',
);
check(
  'eagle schematic import + report',
  eagleSch16.schematic.symbols[0]?.reference === 'R1' &&
    transfer16.reportText(eagleSch16.report).includes('Mapped:'),
);
const dxf16 = interchange16.importDxf(
  [
    '0',
    'SECTION',
    '2',
    'ENTITIES',
    '0',
    'LINE',
    '8',
    'OUTLINE',
    '10',
    '0',
    '20',
    '0',
    '11',
    '50',
    '21',
    '0',
    '0',
    'ENDSEC',
    '0',
    'EOF',
    '',
  ].join('\n'),
);
check(
  'dxf import outline + step/idf/svg export',
  dxf16.board.graphics[0]?.layer === 'Edge.Cuts' &&
    interchange16.exportStep(board, 'smoke').content.includes('FACETED_BREP') &&
    interchange16.exportIdf(board, 'smoke').length === 2 &&
    interchange16.exportBoardSvg(board).content.includes('<svg') &&
    interchange16.exportSchematicSvg(schematic).content.includes('<svg'),
);
const netlist16 = transfer16.applyNetlistToBoard(
  board,
  transfer16.parseNetlist(
    '*PADS-PCB*\n*PART*\nR9 0603\n*NET*\n*SIGNAL* VCC\nR9.1\n*END*\n',
    'pads',
  ),
);
check(
  'netlist import applies pad nets',
  netlist16.board.footprints.some((fp) => fp.reference === 'R9' && fp.pads[0]?.netId !== 0),
);
check(
  'MCP transfer tools projected (slice 16)',
  kicadTools.some((tool) => tool.name === 'dockflow_kicad_transfer_importEagleSchematic') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_transfer_exportStep') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_transfer_importNetlist') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_transfer_importDxf'),
);

const libraries17 = {
  ...(await import('../../packages/client/src/lib/kicad/build-catalogue')),
  ...(await import('../../packages/client/src/lib/kicad/library-manager')),
  ...(await import('../../packages/client/src/lib/kicad/official-library-index')),
  ...(await import('../../packages/client/src/lib/kicad/parse-library-table')),
  ...(await import('../../packages/client/src/lib/kicad/parse-pcm-repository')),
  ...(await import('../../packages/client/src/lib/kicad/plan-pcm-operation')),
  ...(await import('../../packages/client/src/lib/kicad/search-catalogue')),
  ...(await import('../../packages/client/src/lib/kicad/serialize-library-table')),
};
const symTable17 = libraries17.parseLibraryTable(
  '(sym_lib_table (lib (name "Device")(type "KiCad")(uri "${KICAD9_SYMBOL_DIR}/Device.kicad_sym")(options "")(descr "")))',
  'symbol',
  'global',
);
const catalogue17 = libraries17.buildCatalogue(
  (await import('../../packages/client/src/lib/kicad/symbol-editor')).builtinEditableSymbols(),
  (
    await import('../../packages/client/src/lib/kicad/footprint-editor')
  ).builtinEditableFootprints(),
);
const repo17 = libraries17.parsePcmRepository(
  JSON.stringify({
    packages: [
      {
        identifier: 'org.example.symbols',
        name: 'Example',
        type: 'symbol',
        license: 'CC-BY-SA-4.0',
        versions: [{ version: '1.0.0', kicad_version: '8.0' }],
      },
    ],
  }),
);
check(
  'library tables + catalogue search + PCM plan (slice 17)',
  symTable17[0]?.nickname === 'Device' &&
    libraries17.serializeLibraryTable(symTable17, 'symbol').includes('sym_lib_table') &&
    libraries17.searchCatalogue(catalogue17, 'resistor')[0]?.libId === 'Device:R' &&
    libraries17.officialLibraryIndex().length > 30 &&
    libraries17.planPcmOperation([], repo17.packages[0]!).action === 'install' &&
    libraries17.migrateLegacySymbolLibrary('DEF R R 0 40 N Y 1 F N\nENDDEF').symbols.length === 1,
);
check(
  'MCP libraries tools projected (slice 17)',
  kicadTools.some((tool) => tool.name === 'dockflow_kicad_libraries_search') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_libraries_fetchRepository') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_libraries_applyPackage') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_libraries_migrateLegacy'),
);

const scripting18 = {
  ...(await import('../../packages/client/src/lib/kicad/scripting')),
  ...(await import('../../packages/client/src/lib/kicad/discover-plugins')),
  ...(await import('../../packages/client/src/lib/kicad/parse-cli-command')),
};
const runner18 = await import('../../packages/server/src/kicad-script-runner');
const discovered18 = scripting18.discoverPlugins(
  [
    {
      path: 'nudge/metadata.json',
      content: JSON.stringify({
        identifier: 'com.example.nudge',
        name: 'Nudge tools',
        type: 'plugin',
        licence: 'MIT',
        versions: [{ version: '1.0.0', kicad_version: '9.0' }],
        dockflow: { commands: [{ name: 'Nudge R1 right', entry: 'main.py' }] },
      }),
    },
    { path: 'nudge/main.py', content: scripting18.EXAMPLE_SCRIPTS[5]?.source ?? '' },
  ],
  'project',
);
const cli18 = runner18.executeCli({
  commandLine: 'pcb export gerbers --output fab',
  board: board,
  schematic: schematic,
  projectName: 'smoke',
});
check(
  'plugin discovery + CLI gerber export (slice 18)',
  discovered18.plugins[0]?.commands[0]?.name === 'Nudge R1 right' &&
    scripting18.parseCliCommand('kicad-cli pcb drc --format=json').command?.path === 'pcb drc' &&
    cli18.exitCode === 0 &&
    cli18.files.length > 2 &&
    runner18
      .executeCli({
        commandLine: 'jobset list',
        board: board,
        schematic: schematic,
        projectName: 'smoke',
      })
      .stdout.includes('Full release'),
);
const scriptRun18 = await runner18.runPythonScript({
  source: 'import pcbnew\nprint(len(pcbnew.GetBoard().GetFootprints()), "footprints")',
  board: board,
  schematic: schematic,
  projectName: 'smoke',
});
const sandbox18 = await runner18.runPythonScript({
  source: 'open("/etc/passwd").read()',
  board: board,
  schematic: schematic,
  projectName: 'smoke',
});
check(
  'sandboxed pcbnew run + host access refused (slice 18)',
  scriptRun18.error === null &&
    scriptRun18.output.includes('footprints') &&
    sandbox18.error !== null &&
    sandbox18.applied === 0,
);
check(
  'MCP scripting tools projected (slice 18)',
  kicadTools.some((tool) => tool.name === 'dockflow_kicad_scripting_run') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_scripting_cli') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_scripting_discoverPlugins'),
);

const custom19 = await import('../../packages/client/src/lib/kicad/customisation');
const kicadKeymap19 = custom19.resolveKeymap('kicad');
check(
  'customisation keymaps/themes/preferences/help (slice 19)',
  custom19.PCB_COMMANDS.length >= 50 &&
    custom19.findKeymapConflicts(kicadKeymap19).length === 0 &&
    custom19.findKeymapConflicts(custom19.resolveKeymap('dockflow')).length === 0 &&
    kicadKeymap19.find((e) => e.commandId === 'kicad.schematic.addSymbol')?.binding === 'a' &&
    kicadKeymap19.find((e) => e.commandId === 'kicad.updatePcb')?.binding === 'f8' &&
    custom19.PCB_THEMES.some((theme) => theme.kind === 'high-contrast') &&
    custom19.PCB_THEMES.some((theme) => theme.kind === 'colourblind') &&
    custom19.contrastRatio('#ffffff', '#000000') > 20 &&
    custom19.normalizePcbPreferences({ keymapPreset: 'kicad', fontScale: 99 }).fontScale === 1.6 &&
    custom19.formatMeasurement(25.4, 'inch', 'en', 2) === '1.00 inch' &&
    custom19.parseMeasurement('50 mil') !== null &&
    Math.abs((custom19.parseMeasurement('50 mil') ?? 0) - 1.27) < 1e-9 &&
    custom19.searchPcbHelp('route')[0]?.id === 'kicad.pcb.route' &&
    custom19.searchPcbOmnibar({ symbols: [], footprints: [], nets: ['GND'], sheets: [] }, 'gnd')[0]
      ?.kind === 'net' &&
    custom19.contextCommandIdsFor('kicad-symbol').includes('kicad.schematic.rotate') &&
    custom19.selectionAnnouncement(null, 'sk').includes('Výber'),
);
check(
  'MCP customisation tools projected (slice 19)',
  kicadTools.some((tool) => tool.name === 'dockflow_kicad_customisation_commands') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_customisation_keymap') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_customisation_themes') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_customisation_helpSearch') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_customisation_announce'),
);

const verify20 = {
  ...(await import('../../packages/client/src/lib/kicad/round-trip')),
  ...(await import('../../packages/client/src/lib/kicad/run-verification')),
  ...(await import('../../packages/client/src/lib/kicad/upgrade-report')),
};
const verification20 = verify20.runVerification();
check(
  'round-trip fidelity + verification harness (slice 20)',
  verification20.failed === 0 &&
    verification20.passed >= 18 &&
    verification20.golden.every((entry) => entry.match) &&
    verify20.KICAD_FIXTURES.length === 7 &&
    verify20.upgradeReport(
      'old.kicad_sch',
      verify20.KICAD_FIXTURES[0]!.text.replace('(version 20231120)', '(version 20221018)'),
    ).needsUpgrade,
);
check(
  'MCP verify tools projected (slice 20)',
  kicadTools.some((tool) => tool.name === 'dockflow_kicad_verify_run') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_verify_roundTrip') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_verify_semanticDiff') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_verify_compareGolden'),
);

const lifecycle21 = {
  ...(await import('../../packages/client/src/lib/kicad/project-lifecycle')),
  ...(await import('../../packages/client/src/lib/kicad/autosave-due')),
  ...(await import('../../packages/client/src/lib/kicad/make-snapshot')),
  ...(await import('../../packages/client/src/lib/kicad/plan-legacy-migration')),
  ...(await import('../../packages/client/src/lib/kicad/plan-new-project')),
  ...(await import('../../packages/client/src/lib/kicad/plan-save-as')),
  ...(await import('../../packages/client/src/lib/kicad/revision-diff')),
};
const wizard21 = lifecycle21.planNewProject({
  name: 'sensor',
  location: 'projects',
  templateId: 'blank',
});
const saveAs21 = lifecycle21.planSaveAs(
  [
    { path: 'old/old.kicad_sch', text: '(kicad_sch)' },
    {
      path: 'old/sym-lib-table',
      text: '(sym_lib_table (lib (uri "/home/u/old/libs/Local.kicad_sym")))',
    },
  ],
  'old',
  'sensor',
  'projects',
);
check(
  'project lifecycle wizard/save-as/autosave/legacy/snapshots (slice 21)',
  wizard21.ok &&
    wizard21.files.includes('projects/sensor/sensor.kicad_pcb') &&
    saveAs21.files[0]?.path === 'projects/sensor/sensor.kicad_sch' &&
    (saveAs21.files[1]?.text.includes('${KIPRJMOD}/libs/Local.kicad_sym') ?? false) &&
    lifecycle21.autosaveDue(
      lifecycle21.DEFAULT_AUTOSAVE_POLICY,
      [{ path: 'a.kicad_pcb', kind: 'board', dirty: true, lastAutosaveAt: 0 }],
      10 * 60_000,
    ).length === 1 &&
    lifecycle21.planLegacyMigration([{ path: 'old.sch', text: 'EESchema' }]).guidance === 1 &&
    lifecycle21.makeSnapshot([{ path: 'a.kicad_sch', text: 'x' }], 'v1', 1).files.length === 1 &&
    lifecycle21.revisionDiff('a.kicad_sch', '(kicad_sch (label "A"))', '(kicad_sch (label "B"))')
      .identical === false,
);
check(
  'MCP project lifecycle tools projected (slice 21)',
  kicadTools.some((tool) => tool.name === 'dockflow_kicad_project_lifecycle_planNew') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_project_lifecycle_planSaveAs') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_project_lifecycle_legacyMigration') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_project_lifecycle_snapshot'),
);

const fields22 = {
  ...(await import('../../packages/client/src/lib/kicad/bulk-edit-fields')),
  ...(await import('../../packages/client/src/lib/kicad/fields-table')),
  ...(await import('../../packages/client/src/lib/kicad/supplier-links')),
  ...(await import('../../packages/client/src/lib/kicad/variant-summary')),
};
const schematic22 = emptySchematic();
schematic22.symbols.push(
  {
    uuid: newUuid(),
    libId: 'Device:R',
    reference: 'R1',
    value: '10k',
    footprint: 'Resistor_SMD:R_0603',
    x: 50,
    y: 50,
    angle: 0,
    datasheet: 'https://example.com/r.pdf',
    fields: [
      { name: 'MPN', value: 'RC0603FR-0710KL', visible: false },
      { name: 'LCSC', value: 'C25804', visible: false },
    ],
  },
  {
    uuid: newUuid(),
    libId: 'Device:R',
    reference: 'R2',
    value: '10k',
    footprint: 'Resistor_SMD:R_0603',
    x: 60,
    y: 50,
    angle: 0,
    dnp: true,
  },
);
const roundTrip22 = parseSchematic(serializeSchematic(schematic22));
const variant22 = { name: 'Lite', overrides: { R1: { value: '1k' }, R2: { dnp: false } } };
check(
  'schematic fields/flags round-trip + variants + preset BOM (slice 22)',
  roundTrip22.symbols[0]?.fields?.[0]?.value === 'RC0603FR-0710KL' &&
    roundTrip22.symbols[1]?.dnp === true &&
    fields22.fieldsTable(schematic22).columns.includes('MPN') &&
    fields22.variantSummary(schematic22, variant22).dnp.length === 0 &&
    fields22
      .variantBomFile(schematic22, { preset: 'jlcpcb', variant: variant22 })
      .content.includes('C25804') &&
    fields22.bulkEditFields(schematic22, [{ field: 'Value', find: '10k', value: '10kΩ' }]).changes
      .length === 2 &&
    fields22.supplierLinks(schematic22.symbols[0]!).length === 5,
);
check(
  'MCP schematic fields tools projected (slice 22)',
  kicadTools.some((tool) => tool.name === 'dockflow_kicad_schematic_fields_table') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_schematic_fields_bulkEdit') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_schematic_fields_bom') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_schematic_fields_applyVariant'),
);

// Slice 23: routing + track editing.
const routing23 = await import('../../packages/client/src/lib/kicad/routing');
const board23 = (await import('../../packages/client/src/lib/kicad/board')).emptyBoard();
board23.nets = [
  { id: 0, name: '' },
  { id: 1, name: 'SIG' },
  { id: 2, name: 'GND' },
];
board23.tracks = [
  { uuid: 'blocker', start: [5, -2], end: [5, 2], width: 0.25, layer: 'F.Cu', netId: 2 },
  { uuid: 'main', start: [0, 10], end: [40, 10], width: 0.25, layer: 'F.Cu', netId: 1 },
];
const walk23 = routing23.walkAroundPath(board23, [0, 0], [10, 0], 0.25, 'F.Cu', 1, 0.2);
const tuned23 = routing23.tuneNetLength(board23, 'main', {
  targetLengthMm: 50,
  amplitudeMm: 1,
  spacingMm: 0.5,
  style: 'serpentine',
});
check(
  'routing corner modes + walk-around + tuning + cleanup (slice 23)',
  routing23.routePath([0, 0], [10, 4], '90', true).length === 3 &&
    routing23.routingCollisions(board23, walk23, 0.25, 'F.Cu', 1, 0.2).length === 0 &&
    tuned23.achievedMm >= 50 &&
    routing23.viaSpan('microvia', 'F.Cu', 'In1.Cu', ['F.Cu', 'In1.Cu', 'B.Cu']).valid &&
    routing23.unroute(board23, { kind: 'net', netId: 1 }).tracksRemoved === 1,
);
check(
  'MCP routing tools projected (slice 23)',
  kicadTools.some((tool) => tool.name === 'dockflow_kicad_routing_route') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_routing_walkAround') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_routing_diffPair') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_routing_tuneLength') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_routing_cleanup'),
);

// Slice 24: zones, keepouts and copper.
const zones24 = {
  ...(await import('../../packages/client/src/lib/kicad/create-zone')),
  ...(await import('../../packages/client/src/lib/kicad/keepout-violations')),
  ...(await import('../../packages/client/src/lib/kicad/refill-zones')),
  ...(await import('../../packages/client/src/lib/kicad/zone-manager')),
};
const clipper24 = await (await import('clipper2-wasm/dist/es/clipper2z.js' as string)).default();
const board24 = (await import('../../packages/client/src/lib/kicad/board')).emptyBoard();
board24.nets = [
  { id: 0, name: '' },
  { id: 1, name: 'GND' },
  { id: 2, name: 'VCC' },
];
board24.footprints = [
  {
    uuid: 'f24',
    libId: 'x',
    reference: 'R1',
    value: '',
    x: 20,
    y: 20,
    angle: 0,
    layer: 'F.Cu',
    courtyardWidth: 4,
    courtyardHeight: 4,
    pads: [
      {
        number: '1',
        type: 'smd',
        shape: 'rect',
        x: 0,
        y: 0,
        width: 2,
        height: 2,
        layers: ['F.Cu'],
        netId: 1,
      },
      {
        number: '2',
        type: 'smd',
        shape: 'rect',
        x: 10,
        y: 0,
        width: 2,
        height: 2,
        layers: ['F.Cu'],
        netId: 2,
      },
    ],
  },
];
board24.zones = [
  zones24.createZone({
    netId: 1,
    layers: ['F.Cu'],
    polygon: [
      [0, 0],
      [50, 0],
      [50, 40],
      [0, 40],
    ],
    name: 'GND pour',
    settings: { fillMode: 'hatched' },
  }),
  zones24.createZone({
    netId: 0,
    layers: ['F.Cu'],
    polygon: [
      [15, 15],
      [25, 15],
      [25, 25],
      [15, 25],
    ],
    name: 'keepout',
    settings: { keepout: { tracks: true, copperPour: true } },
  }),
];
board24.tracks = [
  { uuid: 't24', start: [20, 20], end: [30, 20], width: 0.25, layer: 'F.Cu', netId: 2 },
];
const refill24 = zones24.refillZones(clipper24, board24);
check(
  'zone refill thermals + hatch + keepout violations (slice 24)',
  refill24.reports[0]?.thermalPads === 1 &&
    refill24.reports[0]?.spokes === 4 &&
    (refill24.reports[0]?.hatchSegments ?? 0) > 20 &&
    (refill24.board.zones[0]?.filledPolygons?.length ?? 0) >= 2 &&
    zones24.keepoutViolations(board24).some((v) => v.kind === 'track') &&
    zones24.zoneManager(board24).length === 2,
);
check(
  'MCP zone tools projected (slice 24)',
  kicadTools.some((tool) => tool.name === 'dockflow_kicad_zones_refill') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_zones_manager') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_zones_keepoutViolations') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_zones_drc'),
);

// Slice 25: board graphics, outline and dimensions.
const graphics25 = await import('../../packages/client/src/lib/kicad/board-graphics');
const board25 = (await import('../../packages/client/src/lib/kicad/board')).emptyBoard();
board25.graphics = [
  graphics25.createGraphic({
    kind: 'rect',
    layer: 'Edge.Cuts',
    start: [0, 0],
    end: [50, 30],
    width: 0.1,
  }),
  graphics25.createGraphic({
    kind: 'dimension',
    layer: 'Dwgs.User',
    start: [0, 0],
    end: [50, 0],
    width: 0.15,
    dimension: {
      kind: 'aligned',
      height: 6,
      units: 'mm',
      precision: 1,
      textPosition: 'middle',
      arrowLength: 1.5,
    },
  }),
  graphics25.createGraphic({
    kind: 'barcode',
    layer: 'F.SilkS',
    start: [5, 5],
    end: [35, 13],
    width: 0,
    barcode: { format: 'ean13', content: '590123412345', showText: true },
  }),
];
board25.origins = { board: [0, 0], drill: [5, 5] };
const outline25 = graphics25.analyseOutline(board25);
const roundTrip25 = parseBoard(serializeBoard(board25));
check(
  'graphics outline/dimension/barcode/origins round-trip (slice 25)',
  outline25.closed &&
    outline25.areaMm2 === 1500 &&
    graphics25.dimensionGeometry(board25.graphics[1]!).text === '50.0' &&
    roundTrip25.graphics.some((g) => g.kind === 'dimension') &&
    roundTrip25.graphics.filter((g) => g.kind === 'polygon' && g.filled).length > 10 &&
    roundTrip25.origins?.drill[0] === 5,
);
check(
  'MCP graphics tools projected (slice 25)',
  kicadTools.some((tool) => tool.name === 'dockflow_kicad_graphics_outline') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_graphics_barcode') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_graphics_dimension') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_graphics_table'),
);

// --- Slice 26: schematic editor depth ---
const editor26 = await import('../../packages/client/src/lib/kicad/schematic-editor');
const schematic26 = emptySchematic();
schematic26.symbols = [
  {
    uuid: 'r1',
    libId: 'Device:R',
    reference: 'R1',
    value: '10k',
    footprint: '',
    x: 25.4,
    y: 25.4,
    angle: 0,
  },
  {
    uuid: 'r2',
    libId: 'Device:R',
    reference: 'R2',
    value: '10k',
    footprint: '',
    x: 50.8,
    y: 25.4,
    angle: 0,
  },
];
schematic26.wires = [
  {
    uuid: 'w1',
    points: [
      [25.4, 12.7],
      [50.8, 12.7],
    ],
  },
];
schematic26.labels = [{ uuid: 'l1', text: 'VCC', x: 25.4, y: 12.7, kind: 'global_label' }];
check(
  'schematic editor box/find/block/inspector/net (slice 26)',
  editor26.boxSelect(schematic26, { minX: 15, minY: 15, maxX: 36, maxY: 36 }).includes('r1') &&
    editor26.findInSchematic(schematic26, 'vcc').some((hit) => hit.kind === 'net') &&
    editor26
      .copySelection(schematic26, ['r1'])
      .schematic.symbols.some((placed) => placed.reference === 'R3') &&
    editor26.applyInspectorEdit(schematic26, 'r1', 'reference', 'R2').applied === false &&
    editor26.netHighlight(schematic26, { netName: 'VCC' }).wireUuids.includes('w1') &&
    editor26.replaceFieldValues(schematic26, { field: 'Value', find: '10k', replace: '1k' })
      .count === 2,
);
check(
  'MCP schematic editor tools projected (slice 26)',
  kicadTools.some((tool) => tool.name === 'dockflow_kicad_schematicEditor_boxSelect') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_schematicEditor_find') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_schematicEditor_block') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_schematicEditor_applyEdit') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_schematicEditor_netHighlight'),
);

// --- Slice 27: schematic symbols depth ---
const symbols27 = {
  ...(await import('../../packages/client/src/lib/kicad/display-reference')),
  ...(await import('../../packages/client/src/lib/kicad/pin-table')),
  ...(await import('../../packages/client/src/lib/kicad/place-symbol-unit')),
  ...(await import('../../packages/client/src/lib/kicad/remaining-units')),
};
const library27 = await import('../../packages/client/src/lib/kicad/symbol-library');
const hc00 = library27.BUILTIN_SYMBOLS.find((def) => def.libId === 'Logic:74HC00');
if (!hc00) throw new Error('Logic:74HC00 built-in missing');
let schematic27 = emptySchematic();
const placedA = symbols27.placeSymbolUnit(schematic27, hc00, { x: 25.4, y: 25.4, unit: 1 });
schematic27 = placedA.schematic;
const placedB = symbols27.placeSymbolUnit(schematic27, hc00, {
  x: 50.8,
  y: 25.4,
  unit: placedA.nextUnit ?? 2,
  reference: placedA.placed.reference,
  bodyStyle: 2,
});
schematic27 = placedB.schematic;
check(
  'multi-unit place + De Morgan + suffixes (slice 27)',
  placedA.placed.reference === 'U1' &&
    placedA.nextUnit === 2 &&
    symbols27.displayReference(schematic27, placedA.placed) === 'U1A' &&
    symbols27.displayReference(schematic27, placedB.placed) === 'U1B' &&
    placedB.placed.bodyStyle === 2 &&
    symbols27.remainingUnits(schematic27, hc00, 'U1').join(',') === '3,4,5',
);
check(
  'chooser recents/favourites + pin table (slice 27)',
  symbols27
    .chooserEntries(library27.BUILTIN_SYMBOLS, '74hc', {
      recents: ['Logic:74HC00'],
      favourites: [],
    })
    .some((entry) => entry.def.libId === 'Logic:74HC00' && entry.recent) &&
    symbols27.pinTable(schematic27, placedA.placed.uuid).length === 3,
);
check(
  'MCP schematic symbols tools projected (slice 27)',
  kicadTools.some((tool) => tool.name === 'dockflow_kicad_schematicSymbols_chooser') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_schematicSymbols_place') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_schematicSymbols_pinTable') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_schematicSymbols_swapUnits') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_schematicSymbols_properties'),
);

// Slice 28: wiring routes, T-join junctions, bus members + entry,
// label precedence, net colour, MCP projection.
const wiring28 = {
  ...(await import('../../packages/client/src/lib/kicad/add-bus-entry')),
  ...(await import('../../packages/client/src/lib/kicad/add-wire')),
  ...(await import('../../packages/client/src/lib/kicad/assign-net-color')),
  ...(await import('../../packages/client/src/lib/kicad/bus-members-at')),
  ...(await import('../../packages/client/src/lib/kicad/place-label')),
  ...(await import('../../packages/client/src/lib/kicad/route-wire')),
  ...(await import('../../packages/client/src/lib/kicad/snap-endpoint')),
};
let schematic28 = emptySchematic();
schematic28 = wiring28.addWire(
  schematic28,
  [
    [25.4, 25.4],
    [101.6, 25.4],
  ],
  { kind: 'bus' },
).schematic;
schematic28 = wiring28.placeLabel(schematic28, { text: 'DATA[0..7]', x: 25.4, y: 25.4 }).schematic;
schematic28 = wiring28.addWire(schematic28, [
  [50.8, 50.8],
  [50.8, 30.48],
  [53.34, 30.48],
]).schematic;
schematic28 = wiring28.placeLabel(schematic28, { text: 'DATA3', x: 50.8, y: 40.64 }).schematic;
const entry28 = wiring28.addBusEntry(schematic28, [53.34, 30.48], { dx: 2.54, dy: -5.08 });
schematic28 = entry28.schematic;
const tJoin28 = wiring28.addWire(schematic28, [
  [76.2, 50.8],
  [76.2, 76.2],
]);
check(
  'bus members + entry connectivity (slice 28)',
  entry28.onBus &&
    compileNets(schematic28).some((net) => net.name === 'DATA3') &&
    compileNets(schematic28).some((net) => net.name === 'DATA7') &&
    wiring28.busMembersAt(schematic28, [76.2, 25.4]).includes('DATA0'),
);
check(
  'routing modes + snap + net colour (slice 28)',
  wiring28.routeWire([0, 0], [10, 5], 'diagonal45').length === 3 &&
    wiring28.snapEndpoint(schematic28, [50.8, 41])?.kind === 'wire-segment' &&
    wiring28.assignNetColor(schematic28, 'DATA3', '#00ff00').netColors.DATA3 === '#00ff00' &&
    tJoin28.wire.points.length === 2,
);
check(
  'MCP schematic wiring tools projected (slice 28)',
  kicadTools.some((tool) => tool.name === 'dockflow_kicad_schematicWiring_addWire') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_schematicWiring_placeLabel') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_schematicWiring_assignNetColor') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_schematicWiring_netAtPoint'),
);

// Slice 29: hierarchy sheets/pins, project nets, intersheet refs, MCP.
const hierarchy29 = await import('../../packages/client/src/lib/kicad/schematic-hierarchy');
const sub29 = emptySchematic();
sub29.symbols = [
  {
    uuid: 'r2-29',
    libId: 'Device:R',
    reference: 'R2',
    value: '10k',
    footprint: '',
    x: 50.8,
    y: 50.8,
    angle: 0,
  },
];
sub29.labels = [
  { uuid: 'hl-29', text: 'IN', x: 50.8, y: 46.99, kind: 'hierarchical_label', shape: 'input' },
];
let schematic29 = emptySchematic();
schematic29.symbols = [
  {
    uuid: 'r1-29',
    libId: 'Device:R',
    reference: 'R1',
    value: '10k',
    footprint: '',
    x: 25.4,
    y: 50.8,
    angle: 0,
  },
];
schematic29.labels = [{ uuid: 'l-29', text: 'DRIVE', x: 25.4, y: 46.99, kind: 'label' }];
schematic29 = hierarchy29.addSheet(schematic29, { name: 'Power', document: sub29 }).schematic;
const pin29 = schematic29.sheets[0]?.pins[0];
schematic29.labels.push({
  uuid: 'l2-29',
  text: 'DRIVE',
  x: pin29?.x ?? 0,
  y: pin29?.y ?? 0,
  kind: 'label',
});
check(
  'hierarchy sheet/pin sync + project nets (slice 29)',
  pin29?.name === 'IN' &&
    hierarchy29.sheetTree(schematic29).children[0]?.name === 'Power' &&
    hierarchy29.compileProjectNets(schematic29).some(
      (net) =>
        net.pins
          .map((pin) => pin.reference)
          .sort()
          .join(',') === 'R1,R2',
    ) &&
    hierarchy29.intersheetRefs(schematic29).some((ref) => ref.label === 'IN') &&
    hierarchy29.hierarchyIssues(schematic29).length === 0,
);
check(
  'MCP schematic hierarchy tools projected (slice 29)',
  kicadTools.some((tool) => tool.name === 'dockflow_kicad_schematicHierarchy_tree') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_schematicHierarchy_addSheet') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_schematicHierarchy_syncPins') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_schematicHierarchy_projectNets'),
);

// Slice 30: annotation/ERC editor depth + MCP.
const checks30 = {
  ...(await import('../../packages/client/src/lib/kicad/annotate-project')),
  ...(await import('../../packages/client/src/lib/kicad/exclude-marker')),
  ...(await import('../../packages/client/src/lib/kicad/pin-conflict-matrix')),
  ...(await import('../../packages/client/src/lib/kicad/run-erc-project')),
  ...(await import('../../packages/client/src/lib/kicad/set-reference')),
};
const annotated30 = checks30.annotateProject(schematic29, { numbering: 'by-sheet' });
schematic29.symbols.push({
  uuid: 'r3-29',
  libId: 'Device:R',
  reference: 'R3',
  value: '10k',
  footprint: '',
  x: 25.4,
  y: 76.2,
  angle: 0,
});
let duplicateRefused30 = false;
try {
  checks30.setReference(schematic29, 'r1-29', 'R3');
} catch {
  duplicateRefused30 = true;
}
const erc30 = checks30.runErcProject(schematic29);
const excluded30 = erc30.markers[0]
  ? checks30.runErcProject({
      ...schematic29,
      ercSettings: checks30.excludeMarker(
        schematic29.ercSettings,
        erc30.markers[0],
        'smoke exclusion',
      ),
    })
  : null;
check(
  'annotation by-sheet + manual duplicate refusal (slice 30)',
  annotated30.changes.length >= 0 && duplicateRefused30,
);
check(
  'project ERC markers carry locations + exclusions apply (slice 30)',
  erc30.counts.errors + erc30.counts.warnings === erc30.markers.length &&
    (excluded30 === null || excluded30.excluded.length === 1) &&
    checks30.pinConflictMatrix(schematic29.ercSettings).length === 144,
);
check(
  'MCP schematic checks tools projected (slice 30)',
  kicadTools.some((tool) => tool.name === 'dockflow_kicad_schematicChecks_annotateProject') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_schematicChecks_ercProject') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_schematicChecks_setReference') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_schematicChecks_updateErcSettings'),
);

// Slice 31: board synchronisation + MCP.
const sync31 = {
  ...(await import('../../packages/client/src/lib/kicad/apply-forward-annotation')),
  ...(await import('../../packages/client/src/lib/kicad/back-annotate')),
  ...(await import('../../packages/client/src/lib/kicad/plan-forward-annotation')),
};
const schematic31 = structuredClone(schematic);
const board31 = boardFromSchematic(schematic31);
const plan31 = sync31.planForwardAnnotation(board31, schematic31, { matchBy: 'path' });
const renamed31 = structuredClone(schematic31);
const first31 = renamed31.symbols.find((symbol) => symbol.footprint);
if (first31) first31.reference = 'R31';
const forward31 = sync31.applyForwardAnnotation(board31, renamed31, { matchBy: 'path' });
const back31 = sync31.backAnnotate(forward31.board, schematic31);
check(
  'forward plan/apply by path + back-annotation (slice 31)',
  plan31.added.length === 0 &&
    forward31.board.footprints.some((fp) => fp.reference === 'R31') &&
    back31.report.changed.some((change) => change.field === 'reference'),
);
check(
  'MCP board sync tools projected (slice 31)',
  kicadTools.some((tool) => tool.name === 'dockflow_kicad_boardSync_planForward') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_boardSync_applyForward') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_boardSync_backAnnotate') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_boardSync_crossProbe'),
);

// Slice 32: schematic graphics, page setup, plot + MCP.
const gfx32 = await import('../../packages/client/src/lib/kicad/schematic-graphics');
const schematic32 = gfx32.applyGraphicOp(structuredClone(schematic), {
  type: 'add',
  graphic: {
    uuid: 'gfx32',
    kind: 'text_box',
    text: 'Note https://example.com',
    x: 20,
    y: 20,
    width: 40,
    height: 15,
  },
});
const round32 = parseSchematic(serializeSchematic(schematic32));
check(
  'schematic graphics + page setup round-trip (slice 32)',
  round32.graphics.some((g) => g.uuid === 'gfx32') &&
    gfx32.graphicHyperlinks(round32).some((l) => l.href === 'https://example.com') &&
    gfx32.plotSchematic(round32, { format: 'pdf' })[0]!.content.startsWith('%PDF') &&
    gfx32.plotSchematic(round32, { format: 'svg', colour: false })[0]!.content.includes('<svg'),
);
check(
  'MCP schematic graphics tools projected (slice 32)',
  kicadTools.some((tool) => tool.name === 'dockflow_kicad_schematicGraphics_op') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_schematicGraphics_plot') &&
    kicadTools.some((tool) => tool.name === 'dockflow_kicad_schematicGraphics_pageSetup'),
);

// Slice 33: board appearance, presets, magnetic snap + MCP.
const appearance33 = {
  ...(await import('../../packages/client/src/lib/kicad/board-appearance')),
  ...(await import('../../packages/client/src/lib/kicad/builtin-layer-presets')),
  ...(await import('../../packages/client/src/lib/kicad/export-board-theme')),
  ...(await import('../../packages/client/src/lib/kicad/magnetic-snap')),
  ...(await import('../../packages/client/src/lib/kicad/parse-board-theme')),
};
const setup33 = (
  await import('../../packages/client/src/lib/kicad/board-setup')
).defaultBoardDesignSetup();
check(
  'board appearance themes/presets/snap (slice 33)',
  appearance33.BOARD_THEMES.length >= 5 &&
    appearance33.parseBoardTheme(appearance33.exportBoardTheme(setup33)).colours['F.Cu'] ===
      '#c83434' &&
    appearance33
      .applyLayerPreset(setup33, appearance33.builtinLayerPresets(setup33)[1]!)
      .includes('F.SilkS') &&
    appearance33.magneticSnap(board, setup33, [0.1, 0.1], 1).kind === 'origin',
);
check(
  'MCP board setup appearance tools projected (slice 33)',
  [
    'appearanceCatalogue',
    'resolveDisplay',
    'layerPreset',
    'magneticSnap',
    'themeExport',
    'themeImport',
    'stackupOp',
  ].every((name) => kicadTools.some((tool) => tool.name === `dockflow_kicad_setup_${name}`)),
);

// Slice 34: design blocks, cleanup, grid alignment + MCP.
const blocks34 = {
  ...(await import('../../packages/client/src/lib/kicad/align-schematic-to-grid')),
  ...(await import('../../packages/client/src/lib/kicad/cleanup-schematic')),
  ...(await import('../../packages/client/src/lib/kicad/create-design-block')),
  ...(await import('../../packages/client/src/lib/kicad/grid-alignment-report')),
  ...(await import('../../packages/client/src/lib/kicad/parse-design-block-library')),
  ...(await import('../../packages/client/src/lib/kicad/place-design-block')),
  ...(await import('../../packages/client/src/lib/kicad/serialize-design-block-library')),
};
const block34 = blocks34.createDesignBlock(schematic, [], { name: 'Smoke block' });
const placed34 = blocks34.placeDesignBlock(schematic, block34, { x: 200, y: 200 });
check(
  'design blocks create/place/cleanup/grid (slice 34)',
  block34.previewSvg.includes('<svg') &&
    placed34.schematic.symbols.length > schematic.symbols.length &&
    blocks34.parseDesignBlockLibrary(blocks34.serializeDesignBlockLibrary([block34])).length ===
      1 &&
    blocks34.cleanupSchematic(schematic, { dryRun: true }).report.removedWires.length >= 0 &&
    blocks34.gridAlignmentReport(blocks34.alignSchematicToGrid(schematic).schematic).length === 0,
);
check(
  'MCP design block tools projected (slice 34)',
  ['create', 'place', 'library', 'cleanup', 'gridAlignment'].every((name) =>
    kicadTools.some((tool) => tool.name === `dockflow_kicad_designBlocks_${name}`),
  ),
);

// Slice 35: custom design rules (.kicad_dru) + MCP.
const rules35 = await import('../../packages/client/src/lib/kicad/custom-rules');
const parsed35 = rules35.parseCustomRules(rules35.CUSTOM_RULES_EXAMPLE);
const resolved35 = rules35.resolveCustomConstraints(
  parsed35.rules,
  rules35.emptyRuleItem({ netClass: 'HV' }),
  rules35.emptyRuleItem({ netClass: 'LV' }),
);
check(
  'custom rules parse/resolve/serialize (slice 35)',
  parsed35.errors.length === 0 &&
    resolved35.matching.includes('HV clearance') &&
    resolved35.constraints.clearance?.min === 1 &&
    rules35.parseCustomRules(rules35.serializeCustomRules(parsed35.rules)).errors.length === 0 &&
    rules35.parseCustomRules('(rule "x" (constraint nope (min 1mm)))').errors.length > 0,
);
check(
  'MCP custom rules tools projected (slice 35)',
  ['customRulesCatalogue', 'customRulesParse', 'customRulesTest', 'customRulesResolve'].every(
    (name) => kicadTools.some((tool) => tool.name === `dockflow_kicad_setup_${name}`),
  ),
);

// Slice 36: design-rule settings (teardrops/tuning/via protection) + MCP.
const designRules36 = {
  ...(await import('../../packages/client/src/lib/kicad/default-design-rule-settings')),
  ...(await import('../../packages/client/src/lib/kicad/design-rule-settings-report')),
  ...(await import('../../packages/client/src/lib/kicad/normalize-design-rule-settings')),
  ...(await import('../../packages/client/src/lib/kicad/resolve-net-display')),
  ...(await import('../../packages/client/src/lib/kicad/resolve-via-protection')),
};
const setup36 = (
  await import('../../packages/client/src/lib/kicad/board-setup')
).defaultBoardDesignSetup();
const settings36 = designRules36.defaultDesignRuleSettings();
settings36.teardrops.enabled = true;
settings36.tuningProfiles = [
  { name: 'HS', netClasses: ['Default'], defaultDelayPsPerMm: 7, layerDelayPsPerMm: {} },
];
setup36.designRules = settings36;
const report36 = designRules36.designRuleSettingsReport(board, setup36);
check(
  'design-rule settings normalize/report/delay (slice 36)',
  designRules36.normalizeDesignRuleSettings({ teardrops: { lengthRatio: 99 } }).teardrops
    .lengthRatio === 10 &&
    report36.problems.length === 0 &&
    designRules36.resolveViaProtection(setup36, 'GND').front.tenting === true &&
    designRules36.resolveNetDisplay(setup36, 'GND').visible === true &&
    report36.delays.every((entry) => entry.delayPs >= 0),
);
check(
  'MCP design-rule settings tools projected (slice 36)',
  ['designRulesCatalogue', 'designRulesResolve', 'designRulesReport'].every((name) =>
    kicadTools.some((tool) => tool.name === `dockflow_kicad_setup_${name}`),
  ),
);

// Slice 37: placement depth (properties/swap/locks/groups/ratsnest/halos) + MCP.
const placement37 = {
  ...(await import('../../packages/client/src/lib/kicad/courtyard-halos')),
  ...(await import('../../packages/client/src/lib/kicad/create-group')),
  ...(await import('../../packages/client/src/lib/kicad/move-group')),
  ...(await import('../../packages/client/src/lib/kicad/ratsnest-view')),
  ...(await import('../../packages/client/src/lib/kicad/set-footprint-properties')),
};
const boardLib37 = await import('../../packages/client/src/lib/kicad/board');
const fp37 = board.footprints[0];
const props37 = fp37
  ? placement37.setFootprintProperties(board, fp37.uuid, {
      fields: { MPN: 'SMOKE-1' },
      dnp: true,
    })
  : null;
const group37 =
  fp37 && props37
    ? placement37.createGroup(props37.board, 'Smoke', [
        fp37.uuid,
        ...board.tracks.slice(0, 1).map((t) => t.uuid),
      ])
    : null;
const moved37 = group37 ? placement37.moveGroup(group37.board, group37.group.uuid, 1, 1) : null;
const roundTrip37 = moved37
  ? boardLib37.parseBoard(boardLib37.serializeBoard(moved37.board))
  : null;
check(
  'placement depth properties/group/round-trip (slice 37)',
  Boolean(
    fp37 &&
      props37?.footprint.fields?.MPN === 'SMOKE-1' &&
      roundTrip37?.groups?.[0]?.name === 'Smoke' &&
      roundTrip37?.footprints.find((fp) => fp.uuid === fp37.uuid)?.dnp === true &&
      placement37.courtyardHalos(board, 0.25).halos.length === board.footprints.length &&
      placement37.ratsnestView(board, { mode: 'all' }).every((line) => line.visible),
  ),
);
check(
  'MCP placement depth tools projected (slice 37)',
  [
    'properties',
    'swapFootprint',
    'updateFromLibrary',
    'setItemsLocked',
    'group',
    'ratsnestView',
    'courtyardHalos',
  ].every((name) => kicadTools.some((tool) => tool.name === `dockflow_kicad_placement_${name}`)),
);

// Slice 38: schematic directives (pin swap/auto-place/net-class/SPICE) + MCP.
const directives38 = {
  ...(await import('../../packages/client/src/lib/kicad/auto-place-remaining-units')),
  ...(await import('../../packages/client/src/lib/kicad/classify-schematic-text')),
  ...(await import('../../packages/client/src/lib/kicad/place-net-class-directive')),
  ...(await import('../../packages/client/src/lib/kicad/swap-pins')),
};
const symbols38 = { ...(await import('../../packages/client/src/lib/kicad/place-symbol-unit')) };
const library38 = await import('../../packages/client/src/lib/kicad/symbol-library');
const gate38 = library38.BUILTIN_SYMBOLS.find((symbol) => symbol.libId === 'Logic:74HC00');
const placed38 = gate38
  ? symbols38.placeSymbolUnit(emptySchematic(), gate38, { x: 50.8, y: 50.8 })
  : null;
const swapped38 = placed38
  ? directives38.swapPins(placed38.schematic, placed38.placed.uuid, '1', '2')
  : null;
const auto38 = swapped38
  ? directives38.autoPlaceRemainingUnits(swapped38.schematic, 'U1', { columns: 2 })
  : null;
const flag38 = auto38
  ? directives38.placeNetClassDirective(auto38.schematic, {
      x: 50.8,
      y: 46.99,
      netClass: 'Power',
      ruleParams: { clearance: 0.3 },
    })
  : null;
check(
  'schematic directives swap/auto-place/flag/classify (slice 38)',
  Boolean(
    swapped38?.pinSwaps['1'] === '2' &&
      auto38?.placed.length === 4 &&
      flag38?.directive?.kind === 'netclass_flag' &&
      directives38.classifySchematicText('.tran 1u 10m') === 'spice' &&
      directives38.classifySchematicText('netclass: Power') === 'netclass',
  ),
);
check(
  'MCP schematic directives tools projected (slice 38)',
  [
    'pinGroups',
    'swapPins',
    'clearPinSwaps',
    'autoPlaceUnits',
    'placeDirective',
    'updateDirective',
    'removeDirective',
    'assignments',
    'inventory',
    'classify',
  ].every((name) =>
    kicadTools.some((tool) => tool.name === `dockflow_kicad_schematicDirectives_${name}`),
  ),
);

// Slice 39: project settings (.kicad_pro net classes/constraints/paths) + MCP.
const settings39 = {
  ...(await import('../../packages/client/src/lib/kicad/read-project-settings')),
  ...(await import('../../packages/client/src/lib/kicad/resolve-search-paths')),
  ...(await import('../../packages/client/src/lib/kicad/upsert-net-class')),
  ...(await import('../../packages/client/src/lib/kicad/validate-project-settings')),
  ...(await import('../../packages/client/src/lib/kicad/write-project-settings')),
};
const project39 = {
  ...(await import('../../packages/client/src/lib/kicad/default-project')),
  ...(await import('../../packages/client/src/lib/kicad/parse-project')),
  ...(await import('../../packages/client/src/lib/kicad/serialize-project')),
};
const setup39 = { ...(await import('../../packages/client/src/lib/kicad/default-net-class')) };
let ps39 = settings39.readProjectSettings(project39.defaultProject('smoke'));
ps39 = settings39.upsertNetClass(ps39, {
  ...setup39.defaultNetClass('Power'),
  clearance: 0.4,
  patterns: ['VBUS*'],
  members: ['VBUS'],
}).settings;
ps39 = {
  ...ps39,
  modelSearchPaths: ['${KIPRJMOD}/models'],
  spiceLibraryPaths: ['${KIPRJMOD}/spice'],
};
const written39 = settings39.writeProjectSettings(project39.defaultProject('smoke'), ps39);
const reread39 = settings39.readProjectSettings(
  project39.parseProject(project39.serializeProject(written39)),
);
check(
  'project settings net class/paths round-trip (slice 39)',
  Boolean(
    reread39.netClasses[1]?.name === 'Power' &&
      reread39.netClasses[1]?.members[0] === 'VBUS' &&
      reread39.modelSearchPaths[0] === '${KIPRJMOD}/models' &&
      settings39.resolveSearchPaths(reread39.spiceLibraryPaths, {}, '/proj')[0]?.resolved ===
        '/proj/spice' &&
      settings39.validateProjectSettings(reread39).length === 0,
  ),
);
check(
  'MCP project settings tools projected (slice 39)',
  ['read', 'write', 'validate', 'resolvePaths', 'libraryTables'].every((name) =>
    kicadTools.some((tool) => tool.name === `dockflow_kicad_projectSettings_${name}`),
  ),
);

// Slice 40: board navigation (filter/find/measure/inspect) + MCP.
const nav40 = {
  ...(await import('../../packages/client/src/lib/kicad/cycle-at-point')),
  ...(await import('../../packages/client/src/lib/kicad/find-on-board')),
  ...(await import('../../packages/client/src/lib/kicad/inspect-net')),
  ...(await import('../../packages/client/src/lib/kicad/measure')),
  ...(await import('../../packages/client/src/lib/kicad/normalize-selection-filter')),
};
const board40 = await import('../../packages/client/src/lib/kicad/board');
const b40: Board = {
  ...board40.emptyBoard(),
  nets: [{ id: 1, name: 'VBUS' }],
  footprints: [
    {
      uuid: 'fp1',
      libId: 'R_0603',
      reference: 'R1',
      value: '10k',
      x: 10,
      y: 10,
      angle: 0,
      layer: 'F.Cu',
      courtyardWidth: 3,
      courtyardHeight: 2,
      pads: [
        {
          number: '1',
          type: 'smd',
          shape: 'rect',
          x: -0.8,
          y: 0,
          width: 0.8,
          height: 0.8,
          layers: ['F.Cu'],
          netId: 1,
        },
      ],
    },
  ],
  tracks: [{ uuid: 't1', start: [9.2, 10], end: [20, 10], width: 0.5, layer: 'F.Cu', netId: 1 }],
};
check(
  'board navigation find/measure/inspect (slice 40)',
  Boolean(
    nav40.findOnBoard(b40, 'R1')[0]?.label === 'R1' &&
      nav40.findOnBoard(b40, 'vbus')[0]?.kind === 'net' &&
      nav40.measure(b40, [9.4, 10.1], [20, 10]).distance > 10 &&
      nav40.inspectNet(b40, 1).trackLengthMm > 10 &&
      nav40.cycleAtPoint(b40, [9.2, 10], nav40.normalizeSelectionFilter(null))?.kind === 'pad',
  ),
);
check(
  'MCP navigation tools projected (slice 40)',
  [
    'catalogue',
    'filter',
    'boxSelect',
    'cycle',
    'find',
    'measure',
    'inspectNet',
    'inspectLength',
    'inspectClearance',
    'zoomFit',
  ].every((name) => kicadTools.some((tool) => tool.name === `dockflow_kicad_navigation_${name}`)),
);

// Slice 41: project home (recent/tree/gallery/scan/title block) + MCP.
const home41 = {
  ...(await import('../../packages/client/src/lib/kicad/apply-title-block-to-board')),
  ...(await import('../../packages/client/src/lib/kicad/normalize-recent-projects')),
  ...(await import('../../packages/client/src/lib/kicad/project-tree-groups')),
  ...(await import('../../packages/client/src/lib/kicad/scan-user-templates')),
  ...(await import('../../packages/client/src/lib/kicad/template-gallery')),
};
const recent41 = home41.normalizeRecentProjects(
  [
    { path: 'projects/alpha', name: 'Alpha', openedAt: 1 },
    { path: 'projects/beta', name: 'Beta', pinned: true, openedAt: 2 },
  ],
  ['projects/alpha'],
);
const scan41 = home41.scanUserTemplates([
  { path: 'tpl/mine/template.json', text: JSON.stringify({ id: 'mine', name: 'Mine' }) },
  { path: 'tpl/mine/icon.svg', text: '<svg/>' },
  { path: 'tpl/bad/template.json', text: '{nope' },
]);
const board41 = home41.applyTitleBlockToBoard(board40.emptyBoard(), {
  paper: 'A3',
  titleBlock: { title: 'Demo', revision: 'B' },
});
check(
  'project home recent/tree/gallery/scan/title block (slice 41)',
  Boolean(
    recent41[0]?.name === 'Beta' &&
      recent41[0]?.missing === true &&
      home41.projectTreeGroups(['a/a.kicad_sch', 'a/a.kicad_pcb', 'a/out.gbr']).length === 3 &&
      home41.templateGallery({ query: 'raspberry' }).cards.length === 1 &&
      scan41.templates.length === 1 &&
      scan41.templates[0]?.hasIcon === true &&
      scan41.errors.length === 1 &&
      board40.serializeBoard(board41).includes('(title "Demo")') &&
      board40.parseBoard(board40.serializeBoard(board41)).pageSetup?.paper === 'A3',
  ),
);
check(
  'MCP project home tools projected (slice 41)',
  ['recent', 'tree', 'gallery', 'scanUserTemplates', 'titleBlock'].every((name) =>
    kicadTools.some((tool) => tool.name === `dockflow_kicad_projectHome_${name}`),
  ),
);

// Slice 42: schematic canvas (pan/zoom/grid/snap/cursor/rulers) + MCP.
const canvas42 = {
  ...(await import('../../packages/client/src/lib/kicad/coordinate-readout')),
  ...(await import('../../packages/client/src/lib/kicad/cursor-geometry')),
  ...(await import('../../packages/client/src/lib/kicad/grid-step-mm')),
  ...(await import('../../packages/client/src/lib/kicad/ruler-ticks')),
  ...(await import('../../packages/client/src/lib/kicad/screen-to-sheet')),
  ...(await import('../../packages/client/src/lib/kicad/snap-sheet-point')),
  ...(await import('../../packages/client/src/lib/kicad/visible-grid')),
  ...(await import('../../packages/client/src/lib/kicad/schematic-canvas-zoom-at-point')),
};
const view42 = { x: 40, y: 40, scale: 4 };
const zoomed42 = canvas42.zoomAtPoint(view42, { x: 300, y: 200 }, 2);
const grid42 = canvas42.visibleGrid(view42, { width: 800, height: 600 }, 1.27);
check(
  'schematic canvas zoom/grid/snap/cursor/rulers/readout (slice 42)',
  Boolean(
    Math.abs(canvas42.screenToSheet(zoomed42, { x: 300, y: 200 }).x - 65) < 1e-9 &&
      canvas42.gridStepMm(50, 'mil') === 1.27 &&
      grid42.stepMm === 1.27 &&
      grid42.xs.length > 100 &&
      canvas42.snapSheetPoint({ x: 1.4, y: 2.6 }, 1.27, true).x === 1.27 &&
      canvas42.snapSheetPoint({ x: 1.4, y: 2.6 }, 1.27, true, true).x === 1.4 &&
      canvas42.cursorGeometry('full-crosshair', { x: 10, y: 10 }, view42, {
        width: 800,
        height: 600,
      }).segments.length === 2 &&
      canvas42.rulerTicks(view42, { width: 800, height: 600 }, 'x').some((tick) => tick.major) &&
      canvas42.coordinateReadout({ x: 13, y: 14 }, { x: 10, y: 10 }).distanceMm === 5,
  ),
);
check(
  'MCP schematic canvas tools projected (slice 42)',
  ['pan', 'zoomAt', 'pinch', 'wheel', 'grid', 'rulers', 'cursor', 'snap', 'readout'].every((name) =>
    kicadTools.some((tool) => tool.name === `dockflow_kicad_schematicCanvas_${name}`),
  ),
);

// Slice 43: schematic clipboard (copy/cut/paste special) + drag keeps
// connections + MCP.
const clip43 = {
  ...(await import('../../packages/client/src/lib/kicad/clipboard-to-text')),
  ...(await import('../../packages/client/src/lib/kicad/copy-to-clipboard')),
  ...(await import('../../packages/client/src/lib/kicad/drag-selection')),
  ...(await import('../../packages/client/src/lib/kicad/parse-clipboard-text')),
  ...(await import('../../packages/client/src/lib/kicad/paste-clipboard')),
};
const sch43 = {
  ...emptySchematic(),
  symbols: [
    {
      uuid: 'r1',
      libId: 'Device:R',
      reference: 'R1',
      value: '10k',
      footprint: 'Resistor_SMD:R_0603',
      x: 25.4,
      y: 25.4,
      angle: 0,
    },
  ],
  wires: [
    {
      uuid: 'w1',
      points: [
        [25.4, 21.59],
        [25.4, 12.7],
      ] as Array<[number, number]>,
    },
  ],
  labels: [{ uuid: 'l1', text: 'VCC', x: 25.4, y: 12.7, kind: 'global_label' as const }],
};
const copied43 = clip43.copyToClipboard(sch43, ['r1', 'w1', 'l1']);
const parsed43 = clip43.parseClipboardText(clip43.clipboardToText(copied43.payload));
const pasted43 = parsed43
  ? clip43.pasteClipboard(sch43, parsed43, { annotation: 'reannotate', at: [80, 60] })
  : null;
const kept43 = parsed43 ? clip43.pasteClipboard(sch43, parsed43, { annotation: 'keep' }) : null;
const dragged43 = clip43.dragSelection(sch43, ['r1'], 5.08, 0);
check(
  'schematic clipboard copy/paste-special/drag-keep-connections (slice 43)',
  Boolean(
    copied43.counts.total === 3 &&
      parsed43 !== null &&
      clip43.parseClipboardText('not a payload') === null &&
      pasted43?.schematic.symbols.map((placed) => placed.reference).join(',') === 'R1,R2' &&
      kept43?.warnings.length === 1 &&
      dragged43.stretchedWireUuids.join(',') === 'w1' &&
      Math.abs((dragged43.schematic.wires[0]?.points[0]?.[0] ?? 0) - 30.48) < 0.001 &&
      compileNets(dragged43.schematic)
        .find((net) => net.name === 'VCC')
        ?.pins.some((pin) => pin.reference === 'R1' && pin.pin === '1'),
  ),
);
check(
  'MCP schematic clipboard tools projected (slice 43)',
  ['copy', 'cut', 'parse', 'paste', 'drag'].every((name) =>
    kicadTools.some((tool) => tool.name === `dockflow_kicad_schematicClipboard_${name}`),
  ),
);

// PCB slice 42: routing remainder (predefined sizes, via shove,
// snap/optimize, mid-route via, net highlight, skew tuning) + MCP.
const routing42 = await import('../../packages/client/src/lib/kicad/routing');
const setup42 = {
  ...(await import('../../packages/client/src/lib/kicad/default-board-design-setup')),
};
const board42: Board = {
  ...board40.emptyBoard(),
  nets: [
    { id: 1, name: 'SIG' },
    { id: 2, name: 'GND' },
    { id: 3, name: 'USB_P' },
    { id: 4, name: 'USB_N' },
  ],
  tracks: [
    { uuid: 'stub42', start: [5, 0.3], end: [5, 4], width: 0.25, layer: 'F.Cu', netId: 2 },
    { uuid: 'p42', start: [0, 10], end: [20, 10], width: 0.2, layer: 'F.Cu', netId: 3 },
    { uuid: 'n42', start: [0, 12], end: [14, 12], width: 0.2, layer: 'F.Cu', netId: 4 },
  ],
  vias: [
    { uuid: 'via42', x: 5, y: 0.3, size: 0.6, drill: 0.3, layers: ['F.Cu', 'B.Cu'], netId: 2 },
  ],
};
const sizes42 = routing42.predefinedSizeChoices(setup42.defaultBoardDesignSetup(), 'SIG');
const shoved42 = routing42.shoveTracks(
  board42,
  [
    [0, 0],
    [10, 0],
  ],
  0.25,
  'F.Cu',
  1,
  0.2,
);
const midVia42 = routing42.midRouteVia(
  board42,
  [8, 8],
  1,
  'through',
  'F.Cu',
  setup42.defaultBoardDesignSetup(),
  { diameter: 0.8, drill: 0.4 },
);
const skew42 = routing42.tuneDiffPairSkew(board42, 'USB');
check(
  'routing remainder predefined/shove-via/snap-optimize/mid-via/highlight/skew (PCB slice 42)',
  Boolean(
    sizes42.viaSizes.length > 1 &&
      sizes42.diffPairs[0]?.source === 'net-class' &&
      shoved42.moved.includes('via42') &&
      (shoved42.board.vias[0]?.y ?? 0) > 0.3 &&
      routing42.optimizeRoutePoints(
        [
          [0, 0],
          [5, 0],
          [10, 0],
        ],
        {
          optimize: false,
          removeRedundant: true,
        },
      ).length === 2 &&
      midVia42.valid &&
      midVia42.continueLayer === 'B.Cu' &&
      midVia42.via.size === 0.8 &&
      routing42
        .netHighlightView(board42, 1, { 1: '#12ab34' }, true)
        .find((entry) => entry.netId === 2)?.visible === false &&
      skew42.ok &&
      skew42.skewAfterMm < skew42.skewBeforeMm,
  ),
);
check(
  'MCP routing remainder tools projected (PCB slice 42)',
  ['predefinedSizes', 'optimizePath', 'midRouteVia', 'netHighlight', 'tuneSkew'].every((name) =>
    kicadTools.some((tool) => tool.name === `dockflow_kicad_routing_${name}`),
  ),
);
console.log(`  kicad tools total: ${kicadTools.length}`);

console.log(`  tools: ${kicadTools.map((tool) => tool.name).join(', ')}`);

if (failures > 0) {
  console.error(`${failures} kicad smoke check(s) failed`);
  process.exit(1);
}
console.log('kicad smoke: all ok');
