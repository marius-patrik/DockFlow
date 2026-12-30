import {
  addSwatchesToGroup,
  COLOR_MODES,
  colorValues,
  colourVariations,
  convertColors,
  createColorGroup,
  createTintSwatch,
  defineColor,
  deleteColorGroup,
  duplicateSwatch,
  editColors,
  ensureRegistrationAndNone,
  exportSwatchLibrary,
  gamutWarning,
  importSwatchLibrary,
  labInGamut,
  limitToSwatches,
  mergeSwatches,
  openSwatchLibrary,
  randomiseColors,
  recolorAssign,
  reduceColors,
  renameColorGroup,
  resolveSwatchColor,
  SWATCH_LIBRARIES,
  setGroupHarmony,
  setPersistentLibrary,
  setSwatchOptions,
  sortSwatches,
} from '@dockflow/plugin-vector/functions/illustrator/colour-system';
import { harmonyColors } from '@dockflow/plugin-vector/functions/illustrator/harmony-colors';
import {
  normalizeDocument,
  type VectorDocument,
} from '@dockflow/plugin-vector/functions/illustrator/model';
import { usedColors } from '@dockflow/plugin-vector/functions/illustrator/used-colors';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { jsonObjectWithinBytes } from './json-object-within-bytes';
import { protectedProcedure } from './procedure';

/**
 * Illustrator slice-21 procedures (parity §8 colour system): colour
 * definition, swatch operations/libraries/groups, Colour Guide,
 * Recolor Artwork, Edit Colours — server-side over the shared pure
 * engine, auto-projected as MCP tools.
 */
const documentInput = jsonObjectWithinBytes(16 * 1024 * 1024);
const doc = (input: { document: unknown }): VectorDocument => normalizeDocument(input.document);
const id = z.string().min(1).max(200);
const colorMode = z.enum(['cmyk', 'rgb', 'hsb', 'web', 'lab', 'grayscale']);
const harmonyRule = z.enum([
  'complementary',
  'analogous',
  'monochromatic',
  'triad',
  'tetrad',
  'shades',
]);

export const illustratorColourProcedures = {
  /** Define/read a colour in CMYK/RGB/HSB/Web/Lab/Grayscale + gamut. */
  colourDefine: protectedProcedure
    .input(
      z.object({
        mode: colorMode,
        values: z.array(z.number()).max(4).optional(),
        color: z.string().max(64).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const color = input.values
        ? defineColor(input.mode, input.values)
        : (input.color ?? '#000000');
      return {
        color,
        mode: input.mode,
        values: colorValues(color, input.mode),
        allModes: Object.fromEntries(COLOR_MODES.map((m) => [m, colorValues(color, m)])),
        gamutWarning: gamutWarning(color),
        labInGamut:
          input.mode === 'lab' && input.values
            ? labInGamut(input.values[0] ?? 0, input.values[1] ?? 0, input.values[2] ?? 0)
            : null,
      };
    }),
  /** Swatch duplicate/merge/options/tint/registration-none/sort. */
  swatchOp: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        op: z.enum(['duplicate', 'merge', 'options', 'tint', 'registration-none', 'sort']),
        swatchId: id.optional(),
        mergeIds: z.array(id).max(512).optional(),
        tint: z.number().min(0).max(100).optional(),
        sort: z.enum(['name', 'kind', 'none']).optional(),
        patch: z
          .object({
            name: z.string().max(200).optional(),
            kind: z.enum(['process', 'spot', 'gradient', 'pattern']).optional(),
            global: z.boolean().optional(),
            colorMode: colorMode.optional(),
            values: z.array(z.number()).max(4).optional(),
            alternate: z
              .object({ mode: z.enum(['lab', 'cmyk']), values: z.array(z.number()).max(4) })
              .optional(),
            tint: z.number().min(0).max(100).optional(),
          })
          .optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const document = doc(input);
      const needId = () => {
        if (!input.swatchId)
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'swatchId is required' });
        return input.swatchId;
      };
      switch (input.op) {
        case 'duplicate':
          return { document: duplicateSwatch(document, needId()) };
        case 'merge':
          return { document: mergeSwatches(document, needId(), input.mergeIds ?? []) };
        case 'options':
          return { document: setSwatchOptions(document, needId(), input.patch ?? {}) };
        case 'tint': {
          const result = createTintSwatch(document, needId(), input.tint ?? 50);
          if (!result.swatch)
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: 'Tint needs a process/spot parent swatch',
            });
          return { document: result.document, swatch: result.swatch };
        }
        case 'registration-none':
          return { document: ensureRegistrationAndNone(document) };
        case 'sort':
          return {
            document,
            swatches: sortSwatches(document.swatches, input.sort ?? 'name').map((s) => ({
              ...s,
              resolvedColor: resolveSwatchColor(document, s),
            })),
          };
      }
    }),
  /** Swatch libraries: catalogue/open/export/import/persistent pin. */
  swatchLibrary: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        op: z.enum(['catalogue', 'open', 'export', 'import', 'persistent']),
        libraryId: id.optional(),
        name: z.string().max(200).optional(),
        json: z
          .string()
          .max(4 * 1024 * 1024)
          .optional(),
        persistent: z.boolean().optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const document = doc(input);
      switch (input.op) {
        case 'catalogue':
          return {
            document,
            libraries: SWATCH_LIBRARIES.map((l) => ({
              id: l.id,
              name: l.name,
              count: l.swatches.length,
              persistent: (document.persistentSwatchLibraries ?? []).includes(l.name),
            })),
          };
        case 'open':
          if (!input.libraryId)
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'libraryId is required' });
          return { document: openSwatchLibrary(document, input.libraryId) };
        case 'export':
          return { document, json: exportSwatchLibrary(document, input.name) };
        case 'import': {
          if (!input.json)
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'json is required' });
          try {
            return { document: importSwatchLibrary(document, input.json) };
          } catch (error) {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: error instanceof Error ? error.message : 'Import failed',
            });
          }
        }
        case 'persistent':
          return {
            document: setPersistentLibrary(document, input.name ?? '', input.persistent ?? true),
          };
      }
    }),
  /** Colour groups: create/rename/delete/add/harmony-link. */
  colorGroupOp: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        op: z.enum(['create', 'rename', 'delete', 'add', 'harmony']),
        groupId: id.optional(),
        name: z.string().max(200).optional(),
        swatchIds: z.array(id).max(512).optional(),
        harmony: harmonyRule.nullable().optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const document = doc(input);
      const needGroup = () => {
        if (!input.groupId)
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'groupId is required' });
        return input.groupId;
      };
      switch (input.op) {
        case 'create': {
          const result = createColorGroup(
            document,
            input.name ?? 'Colour group',
            input.swatchIds ?? [],
          );
          return { document: result.document, group: result.group };
        }
        case 'rename':
          return { document: renameColorGroup(document, needGroup(), input.name ?? '') };
        case 'delete':
          return { document: deleteColorGroup(document, needGroup()) };
        case 'add':
          return { document: addSwatchesToGroup(document, needGroup(), input.swatchIds ?? []) };
        case 'harmony':
          return { document: setGroupHarmony(document, needGroup(), input.harmony ?? null) };
      }
    }),
  /** Colour Guide: harmony + variations, optionally library-limited. */
  colourGuide: protectedProcedure
    .input(
      z.object({
        document: documentInput.optional(),
        base: z.string().max(64).optional(),
        rule: harmonyRule.default('complementary'),
        variation: z.enum(['tints-shades', 'warm-cool', 'vivid-muted']).default('tints-shades'),
        limitToLibrary: z.boolean().default(false),
      }),
    )
    .mutation(async ({ input }) => {
      const document = input.document ? doc({ document: input.document }) : null;
      const base = input.base ?? (document ? (usedColors(document)[0] ?? '#4f8ff7') : '#4f8ff7');
      let harmony = harmonyColors(base, input.rule);
      let variations = colourVariations(base, input.variation);
      if (input.limitToLibrary && document) {
        harmony = limitToSwatches(harmony, document.swatches);
        variations = variations.map((row) => limitToSwatches(row, document.swatches));
      }
      return { base, harmony, variations };
    }),
  /** Recolor Artwork: assign rows / reduce / convert / randomise. */
  recolorArtwork: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        op: z.enum(['assign', 'reduce', 'convert', 'randomise']),
        mapping: z.record(z.string().max(64), z.string().max(64)).optional(),
        preserveTints: z.boolean().optional(),
        preserveSpotGlobal: z.boolean().optional(),
        count: z.number().int().min(1).max(512).optional(),
        sort: z.enum(['frequency', 'lightness']).optional(),
        convertTo: z.enum(['grayscale', 'spot', 'process']).optional(),
        randomiseMode: z.enum(['order', 'brightness', 'saturation']).optional(),
        seed: z.number().int().optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const document = doc(input);
      switch (input.op) {
        case 'assign':
          return {
            document: recolorAssign(document, input.mapping ?? {}, {
              preserveTints: input.preserveTints,
              preserveSpotGlobal: input.preserveSpotGlobal,
            }),
          };
        case 'reduce': {
          const result = reduceColors(document, input.count ?? 8, input.sort ?? 'frequency');
          return { document: result.document, mapping: result.mapping };
        }
        case 'convert':
          return { document: convertColors(document, input.convertTo ?? 'grayscale') };
        case 'randomise':
          return {
            document: randomiseColors(document, input.randomiseMode ?? 'order', input.seed ?? 1),
          };
      }
    }),
  /** Edit > Edit Colors operations. */
  editColors: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        op: z.enum([
          'adjust-balance',
          'blend-front-to-back',
          'blend-horizontal',
          'blend-vertical',
          'convert-cmyk',
          'convert-rgb',
          'convert-grayscale',
          'invert',
          'saturate',
          'overprint-black',
        ]),
        red: z.number().min(-255).max(255).optional(),
        green: z.number().min(-255).max(255).optional(),
        blue: z.number().min(-255).max(255).optional(),
        amount: z.number().min(-100).max(100).optional(),
        threshold: z.number().min(0).max(100).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const document = doc(input);
      const edit =
        input.op === 'adjust-balance'
          ? {
              op: input.op,
              red: input.red ?? 0,
              green: input.green ?? 0,
              blue: input.blue ?? 0,
            }
          : input.op === 'saturate'
            ? { op: input.op, amount: input.amount ?? 25 }
            : input.op === 'overprint-black'
              ? { op: input.op, threshold: input.threshold ?? 95 }
              : { op: input.op };
      return { document: editColors(document, edit) };
    }),
};
