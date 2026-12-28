/**
 * KiCad server API (docs/plans/kicad-editor.md §5). Every procedure is
 * automatically an MCP tool (docs/plans/mcp-app-api.md), so agents get
 * the same schematic control as the panel.
 */
import JSZip from 'jszip';
import { z } from 'zod';
import {
  boardFromSchematic,
  emptyBoard,
  FOOTPRINT_LIBRARY,
  instantiateFootprint,
  netIdFor,
  parseBoard,
  ratsnest,
  routePoints,
  runDrc,
  serializeBoard,
  updateBoardFromSchematic,
} from '../lib/kicad/board';
import {
  attenuator,
  boardProperties,
  calculatorSummary,
  chipLandPattern,
  coax,
  coplanarWaveguide,
  electricalSpacing,
  eSeriesFinder,
  fixedRegulator,
  microstrip,
  rectangularWaveguide,
  reflection,
  regulatorDivider,
  resistorColourDecode,
  resistorColourEncode,
  rfConversions,
  stripline,
  trackCurrentCapacity,
  trackWidth,
  twistedPair,
  viaProperties,
} from '../lib/kicad/calculators';
import {
  archiveManifest,
  defaultProject,
  expandPathVariables,
  newProjectFiles,
  parseProject,
  parseProjectLocal,
  projectTree,
  serializeProject,
  serializeProjectLocal,
  setTextVariable,
  substituteTextVariables,
  textVariables,
} from '../lib/kicad/project';
import { checkArchiveEntries, safeArchivePath } from '../lib/kicad/project-archive';
import {
  addRecentProject,
  BUILTIN_TEMPLATES,
  clearRecentProjects,
  instantiateTemplate,
  markRecentMissing,
  parseUserTemplate,
  type RecentProject,
  removeRecentProject,
  saveAsTemplate,
  templateById,
  templatesByCategory,
  toggleRecentPin,
} from '../lib/kicad/project-templates';
import {
  compileNets,
  emptySchematic,
  newUuid,
  nextReference,
  parseSchematic,
  runErc,
  serializeSchematic,
} from '../lib/kicad/schematic';
import {
  annotateSchematic,
  ercReport,
  exportNetlist,
  runErcFull,
} from '../lib/kicad/schematic-checks';
import { parseSexpr } from '../lib/kicad/sexpr';
import {
  BUILTIN_SYMBOLS,
  parseSymbolLibrary,
  type SymbolDef,
  searchSymbols,
  symbolBodyStyles,
  symbolUnitCount,
} from '../lib/kicad/symbol-library';
import { boardInput, pointInput as point, toBoard } from './kicad-board-input';
import { kicadBoardSyncRouter } from './kicad-board-sync';
import { kicadCustomisationRouter } from './kicad-customisation';
import { kicadDesignBlocksRouter } from './kicad-design-blocks';
import { kicadFootprintRouter } from './kicad-footprint';
import { kicadGraphicsRouter } from './kicad-graphics';
import { kicadLibrariesRouter } from './kicad-libraries';
import { kicadLibraryRouter } from './kicad-library';
import { kicadNavigationRouter } from './kicad-navigation';
import { kicadOutputRouter } from './kicad-output';
import { kicadPlacementRouter } from './kicad-placement';
import { kicadProjectHomeRouter } from './kicad-project-home';
import { kicadProjectLifecycleRouter } from './kicad-project-lifecycle';
import { kicadProjectSettingsRouter } from './kicad-project-settings';
import { kicadRoutingRouter } from './kicad-routing';
import { kicadSchematicCanvasRouter } from './kicad-schematic-canvas';
import { kicadSchematicChecksRouter } from './kicad-schematic-checks';
import { kicadSchematicClipboardRouter } from './kicad-schematic-clipboard';
import { kicadSchematicDirectivesRouter } from './kicad-schematic-directives';
import { kicadSchematicEditorRouter } from './kicad-schematic-editor';
import { kicadSchematicFieldsRouter } from './kicad-schematic-fields';
import { kicadSchematicGraphicsRouter } from './kicad-schematic-graphics';
import { kicadSchematicHierarchyRouter } from './kicad-schematic-hierarchy';
import { schematicInput, schematicText, toSchematic } from './kicad-schematic-input';
import { kicadSchematicSymbolsRouter } from './kicad-schematic-symbols';
import { kicadSchematicWiringRouter } from './kicad-schematic-wiring';
import { kicadScriptingRouter } from './kicad-scripting';
import { kicadSetupRouter } from './kicad-setup';
import { kicadSpiceRouter } from './kicad-spice';
import { kicadSymbolRouter } from './kicad-symbol';
import { kicadTransferRouter } from './kicad-transfer';
import { kicadVerifyRouter } from './kicad-verify';
import { kicadView3dRouter } from './kicad-view3d';
import { kicadZonesRouter } from './kicad-zones';
import { protectedProcedure, t } from './procedure';

function symbolSummary(def: SymbolDef) {
  return {
    libId: def.libId,
    name: def.name,
    referencePrefix: def.referencePrefix,
    description: def.description,
    keywords: def.keywords,
    footprint: def.footprint,
    datasheet: def.datasheet ?? '',
    footprintFilters: def.footprintFilters ?? [],
    unitCount: symbolUnitCount(def),
    bodyStyles: symbolBodyStyles(def),
    pins: def.pins,
    graphics: def.graphics,
  };
}

export const kicadRouter = t.router({
  files: kicadLibraryRouter,
  setup: kicadSetupRouter,
  placement: kicadPlacementRouter,
  routing: kicadRoutingRouter,
  zones: kicadZonesRouter,
  graphics: kicadGraphicsRouter,
  schematicEditor: kicadSchematicEditorRouter,
  schematicCanvas: kicadSchematicCanvasRouter,
  schematicClipboard: kicadSchematicClipboardRouter,
  schematicSymbols: kicadSchematicSymbolsRouter,
  schematicWiring: kicadSchematicWiringRouter,
  schematicHierarchy: kicadSchematicHierarchyRouter,
  schematicChecks: kicadSchematicChecksRouter,
  schematicDirectives: kicadSchematicDirectivesRouter,
  projectSettings: kicadProjectSettingsRouter,
  navigation: kicadNavigationRouter,
  projectHome: kicadProjectHomeRouter,
  boardSync: kicadBoardSyncRouter,
  schematicGraphics: kicadSchematicGraphicsRouter,
  designBlocks: kicadDesignBlocksRouter,
  view3d: kicadView3dRouter,
  symbol: kicadSymbolRouter,
  footprint: kicadFootprintRouter,
  spice: kicadSpiceRouter,
  library: t.router({
    search: protectedProcedure
      .input(z.object({ query: z.string().max(200).default('') }))
      .query(({ input }) => searchSymbols(input.query).map(symbolSummary)),
    parse: protectedProcedure
      .input(z.object({ text: schematicText }))
      .mutation(({ input }) => parseSymbolLibrary(parseSexpr(input.text)).map(symbolSummary)),
  }),
  schematic: t.router({
    create: protectedProcedure
      .input(z.object({ paper: z.string().max(20).default('A4') }).optional())
      .mutation(({ input }) => {
        const schematic = emptySchematic();
        if (input?.paper) schematic.paper = input.paper;
        return { schematic, text: serializeSchematic(schematic) };
      }),
    parse: protectedProcedure.input(z.object({ text: schematicText })).mutation(({ input }) => {
      const schematic = parseSchematic(input.text);
      return {
        schematic: { ...schematic, preserved: undefined },
        nets: compileNets(schematic),
        erc: runErc(schematic),
      };
    }),
    serialize: protectedProcedure
      .input(z.object({ schematic: schematicInput }))
      .mutation(({ input }) => ({ text: serializeSchematic(toSchematic(input.schematic)) })),
    placeSymbol: protectedProcedure
      .input(
        z.object({
          schematic: schematicInput,
          libId: z.string().max(200),
          x: z.number(),
          y: z.number(),
          value: z.string().max(200).optional(),
        }),
      )
      .mutation(({ input }) => {
        const schematic = toSchematic(input.schematic);
        const def = BUILTIN_SYMBOLS.find((symbol) => symbol.libId === input.libId);
        if (!def) throw new Error(`Unknown symbol ${input.libId}; search the library first`);
        const placed = {
          uuid: newUuid(),
          libId: def.libId,
          reference: def.referencePrefix.startsWith('#')
            ? `${def.referencePrefix}PWR${schematic.symbols.length + 1}`
            : nextReference(schematic, def.referencePrefix),
          value: input.value ?? def.name,
          footprint: def.footprint,
          x: input.x,
          y: input.y,
          angle: 0,
        };
        schematic.symbols.push(placed);
        return { placed, schematic, text: serializeSchematic(schematic) };
      }),
    addWire: protectedProcedure
      .input(
        z.object({
          schematic: schematicInput,
          points: z
            .array(z.tuple([z.number(), z.number()]))
            .min(2)
            .max(1000),
        }),
      )
      .mutation(({ input }) => {
        const schematic = toSchematic(input.schematic);
        const wire = { uuid: newUuid(), points: input.points };
        schematic.wires.push(wire);
        return { wire, schematic, nets: compileNets(schematic) };
      }),
    addLabel: protectedProcedure
      .input(
        z.object({
          schematic: schematicInput,
          text: z.string().min(1).max(200),
          x: z.number(),
          y: z.number(),
          kind: z.enum(['label', 'global_label', 'hierarchical_label']).default('label'),
        }),
      )
      .mutation(({ input }) => {
        const schematic = toSchematic(input.schematic);
        const label = {
          uuid: newUuid(),
          text: input.text,
          x: input.x,
          y: input.y,
          kind: input.kind,
        };
        schematic.labels.push(label);
        return { label, schematic, nets: compileNets(schematic) };
      }),
    annotate: protectedProcedure
      .input(
        z.object({
          schematic: schematicInput,
          scope: z.enum(['all', 'selected']).default('all'),
          selectedUuids: z.array(z.string().max(64)).max(10000).optional(),
          order: z.enum(['x-then-y', 'y-then-x']).default('x-then-y'),
          existing: z.enum(['keep', 'reset']).default('keep'),
          fillGaps: z.boolean().default(true),
        }),
      )
      .mutation(({ input }) => {
        const { schematic, changes } = annotateSchematic(toSchematic(input.schematic), input);
        return { schematic, changes, text: serializeSchematic(schematic) };
      }),
    erc: protectedProcedure
      .input(
        z.object({
          schematic: schematicInput,
          severities: z
            .record(z.string().max(64), z.enum(['error', 'warning', 'ignore']))
            .optional(),
          exclusions: z
            .array(
              z.object({
                rule: z.string().max(64),
                reference: z.string().max(64).optional(),
                message: z.string().max(500).optional(),
                comment: z.string().max(500).optional(),
              }),
            )
            .max(10000)
            .optional(),
          report: z.enum(['text', 'json']).optional(),
        }),
      )
      .mutation(({ input }) => {
        const markers = runErcFull(toSchematic(input.schematic), input);
        return {
          markers,
          ...(input.report ? { report: ercReport(markers, input.report) } : {}),
        };
      }),
    netlist: protectedProcedure
      .input(z.object({ schematic: schematicInput }))
      .mutation(({ input }) => ({ nets: compileNets(toSchematic(input.schematic)) })),
    netlistExport: protectedProcedure
      .input(
        z.object({
          schematic: schematicInput,
          format: z.enum(['kicad', 'cadstar', 'orcadpcb2', 'pads', 'spice']).default('kicad'),
        }),
      )
      .mutation(({ input }) => ({
        format: input.format,
        filename: `netlist.${input.format === 'spice' ? 'cir' : 'net'}`,
        content: exportNetlist(toSchematic(input.schematic), input.format),
      })),
    fields: kicadSchematicFieldsRouter,
  }),
  board: t.router({
    create: protectedProcedure.mutation(() => {
      const board = emptyBoard();
      return { board: { ...board, preserved: undefined }, text: serializeBoard(board) };
    }),
    parse: protectedProcedure.input(z.object({ text: schematicText })).mutation(({ input }) => {
      const board = parseBoard(input.text);
      return {
        board: { ...board, preserved: undefined },
        ratsnest: ratsnest(board),
        drc: runDrc(board),
      };
    }),
    serialize: protectedProcedure
      .input(z.object({ board: boardInput }))
      .mutation(({ input }) => ({ text: serializeBoard(toBoard(input.board)) })),
    fromSchematic: protectedProcedure
      .input(z.object({ schematic: schematicInput }))
      .mutation(({ input }) => {
        const board = boardFromSchematic(toSchematic(input.schematic));
        return { board: { ...board, preserved: undefined }, ratsnest: ratsnest(board) };
      }),
    updateFromSchematic: protectedProcedure
      .input(z.object({ board: boardInput, schematic: schematicInput }))
      .mutation(({ input }) => {
        const result = updateBoardFromSchematic(toBoard(input.board), toSchematic(input.schematic));
        return {
          ...result,
          board: { ...result.board, preserved: undefined },
          ratsnest: ratsnest(result.board),
        };
      }),
    footprints: protectedProcedure
      .input(z.object({ query: z.string().max(200).default('') }))
      .query(({ input }) =>
        Object.keys(FOOTPRINT_LIBRARY).filter((libId) =>
          libId.toLowerCase().includes(input.query.toLowerCase()),
        ),
      ),
    placeFootprint: protectedProcedure
      .input(
        z.object({
          board: boardInput,
          libId: z.string().max(200),
          reference: z.string().max(64),
          value: z.string().max(200).default(''),
          x: z.number(),
          y: z.number(),
        }),
      )
      .mutation(({ input }) => {
        const board = toBoard(input.board);
        const footprint = instantiateFootprint(
          input.libId,
          input.reference,
          input.value,
          input.x,
          input.y,
        );
        board.footprints.push(footprint);
        return { footprint, board: { ...board, preserved: undefined } };
      }),
    route: protectedProcedure
      .input(
        z.object({
          board: boardInput,
          net: z.string().max(200),
          start: point,
          end: point,
          layer: z.string().max(20).default('F.Cu'),
          width: z.number().optional(),
        }),
      )
      .mutation(({ input }) => {
        const board = toBoard(input.board);
        const netId = netIdFor(board, input.net);
        const points = routePoints(input.start, input.end);
        const tracks = points.slice(1).map((end, i) => ({
          uuid: newUuid(),
          start: points[i] as [number, number],
          end,
          width: input.width ?? board.setup.trackWidth,
          layer: input.layer,
          netId,
        }));
        board.tracks.push(...tracks);
        return {
          tracks,
          board: { ...board, preserved: undefined },
          ratsnest: ratsnest(board),
          drc: runDrc(board),
        };
      }),
    addVia: protectedProcedure
      .input(
        z.object({
          board: boardInput,
          net: z.string().max(200),
          x: z.number(),
          y: z.number(),
        }),
      )
      .mutation(({ input }) => {
        const board = toBoard(input.board);
        const via = {
          uuid: newUuid(),
          x: input.x,
          y: input.y,
          size: board.setup.viaSize,
          drill: board.setup.viaDrill,
          layers: ['F.Cu', 'B.Cu'] as [string, string],
          netId: netIdFor(board, input.net),
        };
        board.vias.push(via);
        return { via, board: { ...board, preserved: undefined }, ratsnest: ratsnest(board) };
      }),
    addZone: protectedProcedure
      .input(
        z.object({
          board: boardInput,
          net: z.string().max(200),
          layer: z.string().max(20).default('F.Cu'),
          polygon: z.array(point).min(3).max(10000),
        }),
      )
      .mutation(({ input }) => {
        const board = toBoard(input.board);
        const zone = {
          uuid: newUuid(),
          netId: netIdFor(board, input.net),
          layer: input.layer,
          priority: 0,
          clearance: 0.5,
          polygon: input.polygon,
        };
        board.zones.push(zone);
        return { zone, board: { ...board, preserved: undefined } };
      }),
    drc: protectedProcedure
      .input(z.object({ board: boardInput }))
      .mutation(({ input }) => ({ markers: runDrc(toBoard(input.board)) })),
    ratsnest: protectedProcedure
      .input(z.object({ board: boardInput }))
      .mutation(({ input }) => ({ lines: ratsnest(toBoard(input.board)) })),
  }),
  output: kicadOutputRouter,
  transfer: kicadTransferRouter,
  libraries: kicadLibrariesRouter,
  scripting: kicadScriptingRouter,
  customisation: kicadCustomisationRouter,
  verify: kicadVerifyRouter,
  calculator: t.router({
    trackWidth: protectedProcedure
      .input(
        z.object({
          currentA: z.number(),
          temperatureRiseC: z.number(),
          copperThicknessUm: z.number(),
          layer: z.enum(['external', 'internal']),
          lengthMm: z.number().optional(),
          ambientC: z.number().optional(),
        }),
      )
      .mutation(({ input }) => {
        const result = trackWidth(input);
        return { ...result, summary: calculatorSummary('Track width', result) };
      }),
    trackCurrentCapacity: protectedProcedure
      .input(
        z.object({
          widthMm: z.number(),
          copperThicknessUm: z.number(),
          temperatureRiseC: z.number(),
          layer: z.enum(['external', 'internal']),
        }),
      )
      .mutation(({ input }) => trackCurrentCapacity(input)),
    via: protectedProcedure
      .input(
        z.object({
          drillMm: z.number(),
          platingThicknessUm: z.number(),
          boardThicknessMm: z.number(),
          temperatureRiseC: z.number().optional(),
        }),
      )
      .mutation(({ input }) => viaProperties(input)),
    electricalSpacing: protectedProcedure
      .input(
        z.object({
          voltageV: z.number(),
          location: z.enum(['internal', 'externalUncoated', 'externalCoated']),
        }),
      )
      .mutation(({ input }) => electricalSpacing(input)),
    microstrip: protectedProcedure
      .input(
        z.object({
          widthMm: z.number(),
          heightMm: z.number(),
          thicknessUm: z.number().optional(),
          dielectricConstant: z.number(),
          frequencyGhz: z.number().optional(),
        }),
      )
      .mutation(({ input }) => microstrip(input)),
    stripline: protectedProcedure
      .input(
        z.object({
          widthMm: z.number(),
          planeSpacingMm: z.number(),
          thicknessUm: z.number().optional(),
          dielectricConstant: z.number(),
        }),
      )
      .mutation(({ input }) => stripline(input)),
    coplanarWaveguide: protectedProcedure
      .input(
        z.object({
          widthMm: z.number(),
          gapMm: z.number(),
          heightMm: z.number(),
          dielectricConstant: z.number(),
          grounded: z.boolean(),
        }),
      )
      .mutation(({ input }) => coplanarWaveguide(input)),
    twistedPair: protectedProcedure
      .input(
        z.object({
          wireDiameterMm: z.number(),
          separationMm: z.number(),
          dielectricConstant: z.number(),
        }),
      )
      .mutation(({ input }) => twistedPair(input)),
    coax: protectedProcedure
      .input(
        z.object({
          innerDiameterMm: z.number(),
          outerDiameterMm: z.number(),
          dielectricConstant: z.number(),
        }),
      )
      .mutation(({ input }) => coax(input)),
    rectangularWaveguide: protectedProcedure
      .input(
        z.object({ broadWallMm: z.number(), narrowWallMm: z.number(), frequencyGhz: z.number() }),
      )
      .mutation(({ input }) => rectangularWaveguide(input)),
    attenuator: protectedProcedure
      .input(
        z.object({
          topology: z.enum(['pi', 't', 'bridged-t']),
          attenuationDb: z.number(),
          impedanceOhm: z.number(),
        }),
      )
      .mutation(({ input }) => attenuator(input)),
    reflection: protectedProcedure
      .input(z.object({ vswr: z.number().optional(), returnLossDb: z.number().optional() }))
      .mutation(({ input }) => reflection(input)),
    regulatorDivider: protectedProcedure
      .input(
        z.object({
          referenceV: z.number(),
          targetOutputV: z.number(),
          r1Ohm: z.number(),
          adjustCurrentUa: z.number().optional(),
        }),
      )
      .mutation(({ input }) => regulatorDivider(input)),
    fixedRegulator: protectedProcedure
      .input(z.object({ part: z.string().max(20), inputV: z.number(), loadCurrentA: z.number() }))
      .mutation(({ input }) => fixedRegulator(input)),
    eSeriesFinder: protectedProcedure
      .input(
        z.object({ targetOhm: z.number(), series: z.enum(['E6', 'E12', 'E24', 'E96']).optional() }),
      )
      .mutation(({ input }) => eSeriesFinder(input)),
    resistorColourDecode: protectedProcedure
      .input(z.object({ bands: z.array(z.string().max(20)).min(4).max(5) }))
      .mutation(({ input }) => resistorColourDecode(input.bands)),
    resistorColourEncode: protectedProcedure
      .input(
        z.object({
          resistanceOhm: z.number(),
          tolerancePercent: z.number(),
          bands: z.union([z.literal(4), z.literal(5)]).optional(),
        }),
      )
      .mutation(({ input }) => resistorColourEncode(input)),
    rfConversions: protectedProcedure
      .input(
        z.object({
          frequencyMhz: z.number(),
          powerDbm: z.number().optional(),
          dielectricConstant: z.number().optional(),
        }),
      )
      .mutation(({ input }) => rfConversions(input)),
    boardProperties: protectedProcedure
      .input(
        z.object({
          widthMm: z.number(),
          heightMm: z.number(),
          copperThicknessUm: z.number(),
          coveragePercent: z.number().optional(),
          padDiameterMm: z.number().optional(),
          drillMm: z.number().optional(),
          etchDepthUm: z.number().optional(),
          etchUndercutUm: z.number().optional(),
        }),
      )
      .mutation(({ input }) => boardProperties(input)),
    chipLandPattern: protectedProcedure
      .input(
        z.object({
          bodyLengthMm: z.number(),
          bodyWidthMm: z.number(),
          terminalLengthMm: z.number(),
          density: z.enum(['A', 'B', 'C']),
        }),
      )
      .mutation(({ input }) => chipLandPattern(input)),
  }),
  project: t.router({
    create: protectedProcedure
      .input(z.object({ name: z.string().min(1).max(100) }))
      .mutation(({ input }) => {
        const project = defaultProject(input.name);
        return { name: project.name, files: newProjectFiles(input.name), textVariables: {} };
      }),
    parse: protectedProcedure
      .input(z.object({ text: z.string().max(2_000_000) }))
      .mutation(({ input }) => {
        const project = parseProject(input.text);
        return { name: project.name, textVariables: textVariables(project), raw: project.raw };
      }),
    serialize: protectedProcedure
      .input(z.object({ name: z.string().min(1).max(100), raw: z.record(z.string(), z.unknown()) }))
      .mutation(({ input }) => ({ text: serializeProject({ name: input.name, raw: input.raw }) })),
    setTextVariable: protectedProcedure
      .input(
        z.object({
          text: z.string().max(2_000_000),
          name: z.string().min(1).max(100),
          value: z.string().max(1000),
        }),
      )
      .mutation(({ input }) => {
        const project = setTextVariable(parseProject(input.text), input.name, input.value);
        return { text: serializeProject(project), textVariables: textVariables(project) };
      }),
    substitute: protectedProcedure
      .input(
        z.object({ text: z.string().max(100_000), variables: z.record(z.string(), z.string()) }),
      )
      .mutation(({ input }) => ({ text: substituteTextVariables(input.text, input.variables) })),
    expandPath: protectedProcedure
      .input(
        z.object({
          path: z.string().max(2000),
          variables: z.record(z.string(), z.string()).default({}),
          projectDir: z.string().max(2000).default(''),
        }),
      )
      .mutation(({ input }) => ({
        path: expandPathVariables(input.path, input.variables, input.projectDir),
      })),
    parseLocal: protectedProcedure
      .input(z.object({ text: z.string().max(2_000_000) }))
      .mutation(({ input }) => ({ raw: parseProjectLocal(input.text).raw })),
    serializeLocal: protectedProcedure
      .input(z.object({ raw: z.record(z.string(), z.unknown()) }))
      .mutation(({ input }) => ({ text: serializeProjectLocal({ raw: input.raw }) })),
    tree: protectedProcedure
      .input(z.object({ paths: z.array(z.string().max(500)).max(10000) }))
      .query(({ input }) => projectTree(input.paths)),
    archiveManifest: protectedProcedure
      .input(
        z.object({
          files: z
            .array(z.object({ path: z.string().max(500), text: z.string().max(2_000_000) }))
            .max(1000),
        }),
      )
      .mutation(({ input }) => archiveManifest(input.files)),
    templates: protectedProcedure.query(() => ({
      categories: templatesByCategory(),
      templates: BUILTIN_TEMPLATES,
    })),
    instantiateTemplate: protectedProcedure
      .input(
        z.object({
          templateId: z.string().min(1).max(100),
          name: z.string().min(1).max(100),
          variables: z.record(z.string(), z.string()).default({}),
        }),
      )
      .mutation(({ input }) => ({
        files: instantiateTemplate(templateById(input.templateId), input.name, input.variables),
      })),
    saveAsTemplate: protectedProcedure
      .input(
        z.object({
          files: z
            .array(z.object({ path: z.string().max(500), text: z.string().max(2_000_000) }))
            .max(1000),
          name: z.string().min(1).max(100),
          description: z.string().max(2000).default(''),
        }),
      )
      .mutation(({ input }) => ({
        files: saveAsTemplate(input.files, { name: input.name, description: input.description }),
      })),
    parseUserTemplate: protectedProcedure
      .input(z.object({ text: z.string().max(100_000) }))
      .mutation(({ input }) => parseUserTemplate(input.text)),
    archive: protectedProcedure
      .input(
        z.object({
          name: z.string().min(1).max(100),
          files: z
            .array(z.object({ path: z.string().max(500), text: z.string().max(16_000_000) }))
            .max(1000),
        }),
      )
      .mutation(async ({ input }) => {
        const check = checkArchiveEntries(
          input.files.map((file) => ({
            path: file.path,
            bytes: new TextEncoder().encode(file.text).length,
          })),
        );
        if (!check.ok) throw new Error(`Archive refused: ${check.errors.join('; ')}`);
        const zip = new JSZip();
        for (const file of input.files) {
          const safe = safeArchivePath(file.path);
          if (safe) zip.file(safe, file.text);
        }
        const base64 = await zip.generateAsync({ type: 'base64', compression: 'DEFLATE' });
        return { filename: `${input.name}.zip`, base64, manifest: archiveManifest(input.files) };
      }),
    unarchive: protectedProcedure
      .input(z.object({ base64: z.string().max(90_000_000) }))
      .mutation(async ({ input }) => {
        const zip = await JSZip.loadAsync(input.base64, { base64: true });
        const entries = Object.values(zip.files).filter((entry) => !entry.dir);
        const files: Array<{ path: string; text: string }> = [];
        for (const entry of entries) {
          const safe = safeArchivePath(entry.name);
          if (!safe) throw new Error(`Archive refused: unsafe path ${entry.name}`);
          files.push({ path: safe, text: await entry.async('string') });
        }
        const check = checkArchiveEntries(
          files.map((file) => ({
            path: file.path,
            bytes: new TextEncoder().encode(file.text).length,
          })),
        );
        if (!check.ok) throw new Error(`Archive refused: ${check.errors.join('; ')}`);
        return { files, tree: projectTree(files.map((file) => file.path)) };
      }),
    recent: protectedProcedure
      .input(
        z.object({
          list: z
            .array(
              z.object({
                path: z.string().max(2000),
                name: z.string().max(200),
                pinned: z.boolean(),
                missing: z.boolean(),
                openedAt: z.number(),
              }),
            )
            .max(100),
          action: z.enum(['add', 'remove', 'togglePin', 'clear', 'markMissing']),
          path: z.string().max(2000).default(''),
          name: z.string().max(200).default(''),
          existingPaths: z.array(z.string().max(2000)).max(1000).default([]),
        }),
      )
      .mutation(({ input }) => {
        const list = input.list as RecentProject[];
        switch (input.action) {
          case 'add':
            return { list: addRecentProject(list, { path: input.path, name: input.name }) };
          case 'remove':
            return { list: removeRecentProject(list, input.path) };
          case 'togglePin':
            return { list: toggleRecentPin(list, input.path) };
          case 'clear':
            return { list: clearRecentProjects(list) };
          case 'markMissing':
            return { list: markRecentMissing(list, input.existingPaths) };
        }
      }),
    lifecycle: kicadProjectLifecycleRouter,
  }),
});
