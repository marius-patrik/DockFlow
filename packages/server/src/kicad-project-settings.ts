/**
 * KiCad project settings procedures (slice 39): typed `.kicad_pro`
 * settings read/write/validate, search-path resolution and the
 * global+project library-table view over the shared pure engine.
 * Spread into the kicad router as `kicad.projectSettings.*`, auto-MCP.
 */

import { defaultProject } from '@dockflow/client/lib/kicad/default-project';
import { libraryTablesView } from '@dockflow/client/lib/kicad/library-tables-view';
import { parseProject } from '@dockflow/client/lib/kicad/parse-project';
import { readProjectSettings } from '@dockflow/client/lib/kicad/read-project-settings';
import { resolveSearchPaths } from '@dockflow/client/lib/kicad/resolve-search-paths';
import { serializeProject } from '@dockflow/client/lib/kicad/serialize-project';
import { validateProjectSettings } from '@dockflow/client/lib/kicad/validate-project-settings';
import { writeProjectSettings } from '@dockflow/client/lib/kicad/write-project-settings';
import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { z } from 'zod';
import { protectedProcedure, t } from './procedure';

const projectText = z.string().max(2_000_000);
const paths = z.array(z.string().max(1024)).max(64);
const positive = z.number().positive().max(1000);

const settingsInput = z.object({
  netClasses: z
    .array(
      z.object({
        name: z.string().max(200),
        clearance: positive,
        trackWidth: positive,
        viaDiameter: positive,
        viaDrill: positive,
        diffPairWidth: positive,
        diffPairGap: positive,
        colour: z.string().max(64).optional(),
        visible: z.boolean().optional(),
        priority: z.number().int(),
        patterns: z.array(z.string().max(500)).max(256),
        members: z.array(z.string().max(500)).max(4096),
      }),
    )
    .max(256),
  constraints: z.object({
    minClearance: z.number().min(0).max(100),
    minTrackWidth: z.number().min(0).max(100),
    minViaDiameter: z.number().min(0).max(100),
    minViaDrill: z.number().min(0).max(100),
    minAnnularRing: z.number().min(0).max(100),
    holeToHole: z.number().min(0).max(100),
    copperToEdge: z.number().min(0).max(100),
    silkClearance: z.number().min(0).max(100),
    minTextHeight: z.number().min(0).max(100),
    minTextThickness: z.number().min(0).max(100),
    maxDiffPairSkewMm: z.number().min(0).max(1000),
  }),
  schematicDefaults: z.object({
    textSizeMm: positive,
    lineThickness: positive,
    pinSymbolSizeMm: positive,
    junctionSizeChoice: z.number().int().min(0).max(5),
    labelSizeRatio: positive,
    textOffsetRatio: z.number().min(0).max(10),
  }),
  boardDefaults: z.object({
    textSizeMm: positive,
    textThicknessMm: positive,
    lineWidthMm: positive,
    silkTextSizeMm: positive,
    copperTextSizeMm: positive,
  }),
  fieldTemplates: z
    .array(z.object({ name: z.string().max(200), visible: z.boolean(), builtin: z.boolean() }))
    .max(256),
  spiceLibraryPaths: paths,
  spiceExternalCommand: z.string().max(1000),
  spiceAdjustPassiveVals: z.boolean(),
  modelSearchPaths: paths,
  pinnedSymbolLibs: paths,
  pinnedFootprintLibs: paths,
  // Named simulation setups stored in the project file
  // (`schematic.simulation_setups`); entry internals stay open
  // (analysis/models/probes shapes evolve with the simulator).
  simulationSetups: z
    .array(
      z
        .object({
          name: z.string().min(1).max(200),
          analysis: z.object({ kind: z.string().max(32) }).passthrough(),
          models: z.array(z.object({ reference: z.string().max(200) }).passthrough()).max(4096),
          probes: z.array(z.object({ kind: z.string().max(32) }).passthrough()).max(4096),
          optionsPreset: z.string().max(64),
          directives: z.array(z.string().max(4096)).max(1024),
        })
        .passthrough(),
    )
    .max(256)
    .default([]),
});

const parse = (text: string | undefined, name: string | undefined) =>
  text ? parseProject(text, name ?? 'untitled') : defaultProject(name ?? 'untitled');

export const kicadProjectSettingsRouter = t.router({
  read: protectedProcedure
    .input(z.object({ text: projectText.optional(), name: z.string().max(200).optional() }))
    .query(({ input }) => {
      const project = parse(input.text, input.name);
      const settings = readProjectSettings(project);
      return { name: project.name, settings, problems: validateProjectSettings(settings) };
    }),
  write: protectedProcedure
    .input(
      z.object({
        text: projectText.optional(),
        name: z.string().max(200).optional(),
        settings: settingsInput,
      }),
    )
    .mutation(({ input }) => {
      const project = parse(input.text, input.name);
      const written = writeProjectSettings(project, {
        ...input.settings,
        simulationSetups: input.settings.simulationSetups as SimulationSetup[],
      });
      return {
        name: written.name,
        text: serializeProject(written),
        problems: validateProjectSettings({
          ...input.settings,
          simulationSetups: input.settings.simulationSetups as SimulationSetup[],
        }),
      };
    }),
  validate: protectedProcedure.input(z.object({ settings: settingsInput })).query(({ input }) => ({
    problems: validateProjectSettings({
      ...input.settings,
      simulationSetups: input.settings.simulationSetups as SimulationSetup[],
    }),
  })),
  resolvePaths: protectedProcedure
    .input(
      z.object({
        paths,
        vars: z.record(z.string().max(200), z.string().max(4096)).optional(),
        projectDir: z.string().max(4096).optional(),
      }),
    )
    .query(({ input }) => ({
      resolved: resolveSearchPaths(input.paths, input.vars ?? {}, input.projectDir ?? ''),
    })),
  libraryTables: protectedProcedure
    .input(
      z.object({
        globalSymbol: projectText.optional(),
        globalFootprint: projectText.optional(),
        projectSymbol: projectText.optional(),
        projectFootprint: projectText.optional(),
      }),
    )
    .query(({ input }) => libraryTablesView(omitUndefined(input))),
});
