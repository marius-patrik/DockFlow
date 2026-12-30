/**
 * KiCad library-file procedures (slice 8): `.kicad_sym`, `.pretty/.kicad_mod`,
 * `.kicad_dru`, `.kicad_wks`, paper/title block. Spread into the kicad router
 * as `kicad.library.*`, auto-projected as MCP tools.
 */

import { defaultWorksheet } from '@dockflow/client/lib/kicad/default-worksheet';
import {
  type FootprintDef,
  PAPER_SIZES,
  parseFootprint,
  parsePrettyLibrary,
  serializeFootprint,
  serializePrettyLibrary,
} from '@dockflow/client/lib/kicad/library-files';
import { paperDimensions } from '@dockflow/client/lib/kicad/paper-dimensions';
import { parseDesignRules } from '@dockflow/client/lib/kicad/parse-design-rules';
import { parseSymbolLibraryText } from '@dockflow/client/lib/kicad/parse-symbol-library-text';
import { parseTitleBlock } from '@dockflow/client/lib/kicad/parse-title-block';
import { parseWorksheet } from '@dockflow/client/lib/kicad/parse-worksheet';
import { serializeDesignRules } from '@dockflow/client/lib/kicad/serialize-design-rules';
import { serializeSymbolLibrary } from '@dockflow/client/lib/kicad/serialize-symbol-library';
import { serializeTitleBlock } from '@dockflow/client/lib/kicad/serialize-title-block';
import { serializeWorksheet } from '@dockflow/client/lib/kicad/serialize-worksheet';
import { BUILTIN_SYMBOLS } from '@dockflow/client/lib/kicad/symbol-library';
import { validateDesignRules } from '@dockflow/client/lib/kicad/validate-design-rules';
import { z } from 'zod';
import { protectedProcedure, t } from './procedure';

const text = z.string().max(16_000_000);
const files = z
  .array(z.object({ path: z.string().max(500), text: z.string().max(16_000_000) }))
  .max(5000);

const footprintInput = z.object({
  name: z.string().min(1).max(200),
  layer: z.string().max(50).default('F.Cu'),
  description: z.string().max(2000).default(''),
  tags: z.string().max(500).default(''),
  attributes: z.array(z.string().max(50)).max(20).default([]),
  pads: z
    .array(
      z.object({
        number: z.string().max(20),
        type: z.string().max(30),
        shape: z.string().max(30),
        x: z.number(),
        y: z.number(),
        angle: z.number().default(0),
        width: z.number().positive(),
        height: z.number().positive(),
        drill: z.number().positive().optional(),
        layers: z.array(z.string().max(50)).max(40),
      }),
    )
    .max(2000)
    .default([]),
  graphics: z.array(z.record(z.string(), z.unknown())).max(5000).default([]),
  models: z.array(z.string().max(1000)).max(50).default([]),
});

export const kicadLibraryRouter = t.router({
  parseSymbolLibrary: protectedProcedure
    .input(z.object({ text }))
    .mutation(({ input }) => parseSymbolLibraryText(input.text)),
  serializeSymbolLibrary: protectedProcedure
    .input(z.object({ builtinOnly: z.boolean().default(true) }))
    .mutation(({ input }) => ({
      text: serializeSymbolLibrary(input.builtinOnly ? BUILTIN_SYMBOLS : []),
    })),
  parseFootprint: protectedProcedure
    .input(z.object({ text }))
    .mutation(({ input }) => parseFootprint(input.text)),
  serializeFootprint: protectedProcedure
    .input(z.object({ footprint: footprintInput }))
    .mutation(({ input }) => ({
      text: serializeFootprint({ ...input.footprint, preserved: [] } as unknown as FootprintDef),
    })),
  parsePrettyLibrary: protectedProcedure
    .input(z.object({ files }))
    .mutation(({ input }) => parsePrettyLibrary(input.files)),
  serializePrettyLibrary: protectedProcedure
    .input(z.object({ footprints: z.array(footprintInput).max(5000) }))
    .mutation(({ input }) => ({
      files: serializePrettyLibrary(
        input.footprints.map((fp) => ({ ...fp, preserved: [] }) as unknown as FootprintDef),
      ),
    })),
  parseDesignRules: protectedProcedure.input(z.object({ text })).mutation(({ input }) => {
    const file = parseDesignRules(input.text);
    return { ...file, validation: validateDesignRules(file) };
  }),
  serializeDesignRules: protectedProcedure
    .input(
      z.object({
        version: z.number().int().min(1).max(99).default(1),
        rules: z
          .array(
            z.object({
              name: z.string().min(1).max(200),
              condition: z.string().max(2000).default(''),
              severity: z.enum(['error', 'warning', 'ignore']).optional(),
              constraints: z
                .array(
                  z.object({
                    type: z.string().min(1).max(60),
                    min: z.string().max(30).optional(),
                    opt: z.string().max(30).optional(),
                    max: z.string().max(30).optional(),
                    value: z.string().max(200).optional(),
                  }),
                )
                .max(100),
            }),
          )
          .max(1000),
      }),
    )
    .mutation(({ input }) => {
      const validation = validateDesignRules(input);
      return { text: serializeDesignRules(input), validation };
    }),
  parseWorksheet: protectedProcedure
    .input(z.object({ text }))
    .mutation(({ input }) => parseWorksheet(input.text)),
  defaultWorksheet: protectedProcedure.query(() => ({
    worksheet: defaultWorksheet(),
    text: serializeWorksheet(defaultWorksheet()),
  })),
  serializeWorksheet: protectedProcedure
    .input(
      z.object({
        setup: z.record(z.string(), z.number()).default({}),
        items: z.array(z.record(z.string(), z.unknown())).max(5000).default([]),
      }),
    )
    .mutation(({ input }) => ({
      text: serializeWorksheet(input as unknown as Parameters<typeof serializeWorksheet>[0]),
    })),
  parseTitleBlock: protectedProcedure
    .input(z.object({ text }))
    .mutation(({ input }) => parseTitleBlock(input.text)),
  serializeTitleBlock: protectedProcedure
    .input(
      z.object({
        paper: z.string().max(30).default('A4'),
        portrait: z.boolean().default(false),
        title: z.string().max(500).default(''),
        date: z.string().max(100).default(''),
        revision: z.string().max(100).default(''),
        company: z.string().max(500).default(''),
        comments: z.array(z.string().max(1000)).max(9).default([]),
      }),
    )
    .mutation(({ input }) => ({
      text: serializeTitleBlock(input),
      dimensions: paperDimensions(input.paper, input.portrait),
    })),
  paperSizes: protectedProcedure.query(() => ({ sizes: PAPER_SIZES })),
});
