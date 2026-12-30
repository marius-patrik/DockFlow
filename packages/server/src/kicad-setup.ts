/**
 * KiCad board-setup procedures (slice 9): layers, stackup presets,
 * net classes, constraints, units, expanded DRC + report, statistics.
 * Spread into the kicad router as `kicad.setup.*`, auto-projected as
 * MCP tools so agents configure boards exactly like the panel.
 */

import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import {
  defaultDesignRuleSettings,
  designRuleSettingsReport,
  FALLBACK_DELAY_PS_PER_MM,
  netDelayPs,
  normalizeDesignRuleSettings,
  resolveNetDisplay,
  resolveTeardropSettings,
  resolveTuningProfile,
  resolveViaProtection,
  VIA_PROTECTION_FIELDS,
  validateDesignRuleSettings,
} from '@dockflow/client/lib/kicad/design-rule-settings';
import { omitUndefined } from '@dockflow/lib/omit-undefined';
import {
  addStackupCopperLayer,
  applyBoardTheme,
  applyLayerPreset,
  BOARD_THEMES,
  builtinLayerPresets,
  COPPER_FINISHES,
  exportBoardTheme,
  GRID_PRESETS,
  MASK_COLOURS,
  magneticSnap,
  normalizeAppearance,
  normalizeGrid,
  parseBoardTheme,
  removeStackupEntry,
  resolveLayerDisplay,
  SILK_COLOURS,
  saveLayerPreset,
  themeColours,
  updateStackupEntry,
} from '@dockflow/plugin-pcb/functions/board-appearance';
import { drcReport, runDrcFull } from '@dockflow/plugin-pcb/functions/board-drc';
import {
  applyStackupPreset,
  type BoardDesignSetup,
  boardLayersForSetup,
  boardStatistics,
  connectivitySummary,
  copperLayerNames,
  defaultBoardDesignSetup,
  diffPairs,
  effectiveClearanceMm,
  formatLength,
  parseLengthMm,
  parseStackup,
  resolveNetClass,
  STACKUP_PRESETS,
  serializeStackup,
  stackupThicknessMm,
  TECHNICAL_LAYERS,
  validateBoardDesignSetup,
} from '@dockflow/plugin-pcb/functions/board-setup';
import {
  boardRuleItems,
  CONDITION_FUNCTIONS,
  CONDITION_PROPERTIES,
  CUSTOM_RULE_CONSTRAINTS,
  CUSTOM_RULES_EXAMPLE,
  customClearanceMm,
  emptyRuleItem,
  parseCustomRules,
  resolveCustomConstraints,
  serializeCustomRules,
} from '@dockflow/plugin-pcb/functions/custom-rules';
import {
  defaultDesignRuleSettings,
  designRuleSettingsReport,
  FALLBACK_DELAY_PS_PER_MM,
  netDelayPs,
  normalizeDesignRuleSettings,
  resolveNetDisplay,
  resolveTeardropSettings,
  resolveTuningProfile,
  resolveViaProtection,
  VIA_PROTECTION_FIELDS,
  validateDesignRuleSettings,
} from '@dockflow/plugin-pcb/functions/design-rule-settings';
import { z } from 'zod';
import { boardInput, toBoard } from './kicad-board-input';
import { protectedProcedure, t } from './procedure';

const netClassInput = z.object({
  name: z.string().min(1).max(64),
  clearance: z.number().min(0).max(50),
  trackWidth: z.number().min(0).max(50),
  viaDiameter: z.number().min(0).max(50),
  viaDrill: z.number().min(0).max(50),
  diffPairWidth: z.number().min(0).max(50),
  diffPairGap: z.number().min(0).max(50),
  colour: z.string().max(32).optional(),
  visible: z.boolean().optional(),
  priority: z.number().int().min(-100).max(100).default(0),
  patterns: z.array(z.string().max(200)).max(1000).default([]),
  members: z.array(z.string().max(200)).max(10000).default([]),
});

const stackupInput = z.object({
  entries: z
    .array(
      z.object({
        kind: z.enum(['copper', 'dielectric', 'mask', 'silk', 'paste']),
        name: z.string().max(64),
        material: z.string().max(64).optional(),
        thicknessMm: z.number().positive().max(10),
        epsilonR: z.number().positive().max(100).optional(),
        lossTangent: z.number().min(0).max(1).optional(),
        colour: z.string().max(32).optional(),
      }),
    )
    .max(80),
  copperFinish: z.string().max(64),
  maskColour: z.string().max(32),
  silkColour: z.string().max(32),
  edgePlating: z.boolean(),
  castellated: z.boolean(),
});

const constraintsInput = z.object({
  minClearance: z.number().min(0).max(50),
  minTrackWidth: z.number().min(0).max(50),
  minViaDiameter: z.number().min(0).max(50),
  minViaDrill: z.number().min(0).max(50),
  minAnnularRing: z.number().min(0).max(50),
  holeToHole: z.number().min(0).max(50),
  copperToEdge: z.number().min(0).max(50),
  silkClearance: z.number().min(0).max(50),
  minTextHeight: z.number().min(0).max(50),
  minTextThickness: z.number().min(0).max(50),
  maxDiffPairSkewMm: z.number().min(0).max(1000),
});

/** Partial setup merged over defaults, so callers send only what changes. */
export const setupInput = z
  .object({
    copperLayers: z.number().int().min(1).max(32).optional(),
    layerTypes: z
      .record(z.string().max(20), z.enum(['signal', 'power', 'mixed', 'jumper']))
      .optional(),
    userLayerNames: z.record(z.string().max(20), z.string().max(64)).optional(),
    disabledTechnicalLayers: z.array(z.string().max(20)).max(32).optional(),
    stackup: stackupInput.optional(),
    netClasses: z.array(netClassInput).max(200).optional(),
    constraints: constraintsInput.partial().optional(),
    predefinedTrackWidths: z.array(z.number().positive().max(50)).max(100).optional(),
    predefinedViaSizes: z
      .array(z.object({ diameter: z.number().positive(), drill: z.number().positive() }))
      .max(100)
      .optional(),
    predefinedDiffPairs: z
      .array(z.object({ width: z.number().positive(), gap: z.number().positive() }))
      .max(100)
      .optional(),
    units: z.enum(['mm', 'mil', 'inch']).optional(),
    appearance: z
      .object({
        themeId: z.string().max(64),
        customColours: z.record(z.string().max(20), z.string().max(16)),
        opacity: z.record(z.string().max(20), z.number().min(0).max(1)),
        highContrast: z.boolean(),
        soloLayer: z.string().max(20).nullable(),
        favourites: z.array(z.string().max(20)).max(64),
      })
      .optional(),
    layerPresets: z
      .array(z.object({ name: z.string().max(64), visible: z.array(z.string().max(20)).max(64) }))
      .max(100)
      .optional(),
    grid: z
      .object({
        presetId: z.string().max(32),
        xMm: z.number().positive().max(100),
        yMm: z.number().positive().max(100),
        magnetic: z.object({
          pads: z.boolean(),
          trackEnds: z.boolean(),
          graphics: z.boolean(),
          origin: z.boolean(),
        }),
      })
      .optional(),
    customRules: z.string().max(200_000).optional(),
    designRules: z
      .object({
        teardrops: z
          .object({
            enabled: z.boolean(),
            pads: z.boolean(),
            vias: z.boolean(),
            lengthRatio: z.number().min(0.1).max(10),
            widthRatio: z.number().min(0.1).max(2),
            maxLengthMm: z.number().min(0.05).max(20),
            curved: z.boolean(),
            perNetClass: z
              .record(
                z.string().max(64),
                z
                  .object({
                    enabled: z.boolean().optional(),
                    pads: z.boolean().optional(),
                    vias: z.boolean().optional(),
                    lengthRatio: z.number().min(0.1).max(10).optional(),
                    widthRatio: z.number().min(0.1).max(2).optional(),
                    maxLengthMm: z.number().min(0.05).max(20).optional(),
                    curved: z.boolean().optional(),
                  })
                  .strict(),
              )
              .default({}),
            perPad: z.record(z.string().max(128), z.boolean()).default({}),
            perVia: z.record(z.string().max(128), z.boolean()).default({}),
          })
          .strict(),
        tuningProfiles: z
          .array(
            z.object({
              name: z.string().min(1).max(64),
              netClasses: z.array(z.string().max(64)).max(100).default([]),
              defaultDelayPsPerMm: z.number().min(0.1).max(100),
              layerDelayPsPerMm: z
                .record(z.string().max(20), z.number().min(0.1).max(100))
                .default({}),
            }),
          )
          .max(100)
          .default([]),
        viaProtection: z
          .object({
            front: z.object({
              tenting: z.boolean(),
              covering: z.boolean(),
              plugging: z.boolean(),
              filling: z.boolean(),
            }),
            back: z.object({
              tenting: z.boolean(),
              covering: z.boolean(),
              plugging: z.boolean(),
              filling: z.boolean(),
            }),
            perNetClass: z
              .record(
                z.string().max(64),
                z.object({
                  front: z
                    .object({
                      tenting: z.boolean().optional(),
                      covering: z.boolean().optional(),
                      plugging: z.boolean().optional(),
                      filling: z.boolean().optional(),
                    })
                    .optional(),
                  back: z
                    .object({
                      tenting: z.boolean().optional(),
                      covering: z.boolean().optional(),
                      plugging: z.boolean().optional(),
                      filling: z.boolean().optional(),
                    })
                    .optional(),
                }),
              )
              .default({}),
          })
          .strict(),
      })
      .strict()
      .optional(),
    origin: z.tuple([z.number(), z.number()]).optional(),
    auxOrigin: z.tuple([z.number(), z.number()]).optional(),
    gridOrigin: z.tuple([z.number(), z.number()]).optional(),
  })
  .optional();

export function toSetup(input: z.infer<typeof setupInput>): BoardDesignSetup {
  const defaults = defaultBoardDesignSetup();
  if (!input) return defaults;
  return {
    ...defaults,
    ...input,
    constraints: { ...defaults.constraints, ...input.constraints },
  } as BoardDesignSetup;
}

const ruleItemInput = z
  .object({
    type: z
      .enum(['track', 'via', 'pad', 'zone', 'footprint', 'graphic', 'text', 'hole'])
      .default('track'),
    net: z.string().max(200).default(''),
    netClass: z.string().max(64).default('Default'),
    layer: z.string().max(20).default('F.Cu'),
    reference: z.string().max(64).default(''),
    value: z.string().max(200).default(''),
    widthMm: z.number().min(0).max(100).default(0),
    holeMm: z.number().min(0).max(100).default(0),
    diameterMm: z.number().min(0).max(100).default(0),
    x: z.number().default(0),
    y: z.number().default(0),
  })
  .partial()
  .default({});

const setupSummary = (setup: BoardDesignSetup) => ({
  setup: { ...setup, designRules: normalizeDesignRuleSettings(setup.designRules) },
  layers: boardLayersForSetup(setup),
  thicknessMm: stackupThicknessMm(setup.stackup),
  problems: [...validateBoardDesignSetup(setup), ...validateDesignRuleSettings(setup)],
});

export const kicadSetupRouter = t.router({
  defaults: protectedProcedure.query(() => ({
    ...setupSummary(defaultBoardDesignSetup()),
    presets: STACKUP_PRESETS.map(({ id, name, copperLayers }) => ({ id, name, copperLayers })),
    technicalLayers: TECHNICAL_LAYERS,
  })),
  validate: protectedProcedure
    .input(z.object({ setup: setupInput }))
    .mutation(({ input }) => setupSummary(toSetup(input.setup))),
  applyPreset: protectedProcedure
    .input(z.object({ setup: setupInput, presetId: z.string().max(64) }))
    .mutation(({ input }) =>
      setupSummary(applyStackupPreset(toSetup(input.setup), input.presetId)),
    ),
  layers: protectedProcedure.input(z.object({ setup: setupInput })).mutation(({ input }) => ({
    copper: copperLayerNames(toSetup(input.setup).copperLayers),
    layers: boardLayersForSetup(toSetup(input.setup)),
  })),
  resolveNetClass: protectedProcedure
    .input(z.object({ setup: setupInput, net: z.string().max(200) }))
    .mutation(({ input }) => resolveNetClass(toSetup(input.setup), input.net)),
  effectiveClearance: protectedProcedure
    .input(z.object({ setup: setupInput, netA: z.string().max(200), netB: z.string().max(200) }))
    .mutation(({ input }) => ({
      clearanceMm: effectiveClearanceMm(toSetup(input.setup), input.netA, input.netB),
    })),
  parseLength: protectedProcedure
    .input(
      z.object({
        text: z.string().max(64),
        fallbackUnit: z.enum(['mm', 'mil', 'inch']).default('mm'),
      }),
    )
    .mutation(({ input }) => {
      const mm = parseLengthMm(input.text, input.fallbackUnit);
      return { mm, formatted: formatLength(mm, input.fallbackUnit) };
    }),
  serializeStackup: protectedProcedure
    .input(z.object({ setup: setupInput }))
    .mutation(({ input }) => ({ text: serializeStackup(toSetup(input.setup).stackup) })),
  parseStackup: protectedProcedure
    .input(z.object({ text: z.string().max(1_000_000) }))
    .mutation(({ input }) => {
      const stackup = parseStackup(input.text);
      return { stackup, thicknessMm: stackupThicknessMm(stackup) };
    }),
  drc: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        setup: setupInput,
        severities: z.record(z.string().max(64), z.enum(['error', 'warning', 'ignore'])).optional(),
        exclusions: z
          .array(
            z.object({
              rule: z.string().max(64),
              message: z.string().max(500).optional(),
              comment: z.string().max(500).optional(),
            }),
          )
          .max(10000)
          .optional(),
        report: z.enum(['text', 'json', 'html']).optional(),
      }),
    )
    .mutation(({ input }) => {
      const markers = runDrcFull(toBoard(input.board), toSetup(input.setup), omitUndefined(input));
      return { markers, ...(input.report ? { report: drcReport(markers, input.report) } : {}) };
    }),
  appearanceCatalogue: protectedProcedure.query(() => ({
    themes: BOARD_THEMES,
    gridPresets: GRID_PRESETS,
    copperFinishes: COPPER_FINISHES,
    maskColours: MASK_COLOURS,
    silkColours: SILK_COLOURS,
    technicalLayers: TECHNICAL_LAYERS,
  })),
  resolveDisplay: protectedProcedure
    .input(
      z.object({
        setup: setupInput,
        hidden: z.array(z.string().max(20)).max(64).default([]),
        activeLayer: z.string().max(20).optional(),
      }),
    )
    .mutation(({ input }) => {
      const setup = toSetup(input.setup);
      return {
        appearance: normalizeAppearance(setup.appearance),
        grid: normalizeGrid(setup.grid),
        colours: themeColours(setup),
        display: Object.fromEntries(
          boardLayersForSetup(setup).map((layer) => [
            layer.name,
            resolveLayerDisplay(
              setup,
              layer.name,
              omitUndefined({ hidden: input.hidden, activeLayer: input.activeLayer }),
            ),
          ]),
        ),
        presets: [...builtinLayerPresets(setup), ...(setup.layerPresets ?? [])],
      };
    }),
  layerPreset: protectedProcedure
    .input(
      z.object({
        setup: setupInput,
        name: z.string().max(64),
        hidden: z.array(z.string().max(20)).max(64).optional(),
      }),
    )
    .mutation(({ input }) => {
      const setup = toSetup(input.setup);
      if (input.hidden) return setupSummary(saveLayerPreset(setup, input.name, input.hidden));
      const preset = [...builtinLayerPresets(setup), ...(setup.layerPresets ?? [])].find(
        (entry) => entry.name === input.name,
      );
      if (!preset) throw new Error(`Unknown layer preset ${input.name}`);
      return { preset, hidden: applyLayerPreset(setup, preset) };
    }),
  magneticSnap: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        setup: setupInput,
        point: z.tuple([z.number(), z.number()]),
        radiusMm: z.number().min(0).max(50).default(1),
      }),
    )
    .mutation(({ input }) =>
      magneticSnap(toBoard(input.board), toSetup(input.setup), input.point, input.radiusMm),
    ),
  themeExport: protectedProcedure
    .input(z.object({ setup: setupInput, name: z.string().max(64).default('Custom') }))
    .mutation(({ input }) => ({ text: exportBoardTheme(toSetup(input.setup), input.name) })),
  themeImport: protectedProcedure
    .input(z.object({ setup: setupInput, text: z.string().max(100_000) }))
    .mutation(({ input }) =>
      setupSummary(applyBoardTheme(toSetup(input.setup), parseBoardTheme(input.text))),
    ),
  stackupOp: protectedProcedure
    .input(
      z.object({
        setup: setupInput,
        op: z.enum(['update', 'addCopper', 'remove']),
        index: z.number().int().min(0).max(80).optional(),
        patch: z
          .object({
            name: z.string().max(64).optional(),
            material: z.string().max(64).optional(),
            thicknessMm: z.number().positive().max(10).optional(),
            epsilonR: z.number().positive().max(100).optional(),
            lossTangent: z.number().min(0).max(1).optional(),
          })
          .optional(),
      }),
    )
    .mutation(({ input }) => {
      const setup = toSetup(input.setup);
      if (input.op === 'addCopper') return setupSummary(addStackupCopperLayer(setup));
      if (input.index === undefined) throw new Error('stackupOp needs an entry index');
      return setupSummary(
        input.op === 'remove'
          ? removeStackupEntry(setup, input.index)
          : updateStackupEntry(setup, input.index, omitUndefined(input.patch ?? {})),
      );
    }),

  customRulesCatalogue: protectedProcedure.query(() => ({
    constraints: CUSTOM_RULE_CONSTRAINTS,
    properties: CONDITION_PROPERTIES,
    functions: CONDITION_FUNCTIONS,
    example: CUSTOM_RULES_EXAMPLE,
  })),
  customRulesParse: protectedProcedure
    .input(z.object({ text: z.string().max(200_000) }))
    .mutation(({ input }) => {
      const parsed = parseCustomRules(input.text);
      return { ...parsed, canonical: serializeCustomRules(parsed.rules) };
    }),
  customRulesTest: protectedProcedure
    .input(
      z.object({
        text: z.string().max(200_000),
        a: ruleItemInput,
        b: ruleItemInput.optional(),
        board: boardInput.optional(),
        setup: setupInput,
      }),
    )
    .mutation(({ input }) => {
      const parsed = parseCustomRules(input.text);
      const board = input.board ? toBoard(input.board) : undefined;
      const resolution = resolveCustomConstraints(
        parsed.rules,
        emptyRuleItem(omitUndefined(input.a)),
        input.b ? emptyRuleItem(omitUndefined(input.b)) : undefined,
        board,
      );
      return {
        errors: parsed.errors,
        ...resolution,
        ...(board
          ? { boardItems: boardRuleItems(board, toSetup(input.setup)).map((entry) => entry.label) }
          : {}),
      };
    }),
  customRulesResolve: protectedProcedure
    .input(
      z.object({
        setup: setupInput,
        netA: z.string().max(200),
        netB: z.string().max(200),
        layer: z.string().max(20).default('F.Cu'),
      }),
    )
    .mutation(({ input }) => {
      const setup = toSetup(input.setup);
      const floor = effectiveClearanceMm(setup, input.netA, input.netB);
      const parsed = parseCustomRules(setup.customRules ?? '');
      const item = (net: string) =>
        emptyRuleItem({
          type: 'track',
          net,
          netClass: resolveNetClass(setup, net).name,
          layer: input.layer,
        });
      return {
        floorMm: floor,
        errors: parsed.errors,
        ...customClearanceMm(parsed.rules, item(input.netA), item(input.netB), floor),
      };
    }),
  designRulesCatalogue: protectedProcedure.query(() => ({
    defaults: defaultDesignRuleSettings(),
    viaProtectionFields: VIA_PROTECTION_FIELDS,
    fallbackDelayPsPerMm: FALLBACK_DELAY_PS_PER_MM,
  })),
  designRulesResolve: protectedProcedure
    .input(
      z.object({
        setup: setupInput,
        net: z.string().max(200),
        pad: z.string().max(128).optional(),
        via: z.string().max(128).optional(),
        board: boardInput.optional(),
      }),
    )
    .mutation(({ input }) => {
      const setup = toSetup(input.setup);
      return {
        display: resolveNetDisplay(setup, input.net),
        teardrop: resolveTeardropSettings(setup, input.net, omitUndefined(input)),
        tuningProfile: resolveTuningProfile(setup, input.net),
        viaProtection: resolveViaProtection(setup, input.net),
        ...(input.board ? { delay: netDelayPs(toBoard(input.board), setup, input.net) } : {}),
      };
    }),
  designRulesReport: protectedProcedure
    .input(z.object({ board: boardInput, setup: setupInput }))
    .mutation(({ input }) => designRuleSettingsReport(toBoard(input.board), toSetup(input.setup))),
  statistics: protectedProcedure.input(z.object({ board: boardInput })).mutation(({ input }) => {
    const board = toBoard(input.board);
    return {
      statistics: boardStatistics(board),
      connectivity: connectivitySummary(board),
      diffPairs: diffPairs(board),
    };
  }),
});
