import { omitUndefined } from '@dockflow/lib/omit-undefined';
import { applyPatternToSelection } from '@dockflow/plugin-vector/functions/illustrator/apply-pattern-to-selection';
import { builtinPatternLibraries } from '@dockflow/plugin-vector/functions/illustrator/builtin-pattern-libraries';
import { defaultPatternPaint } from '@dockflow/plugin-vector/functions/illustrator/default-pattern-paint';
import { expandPattern } from '@dockflow/plugin-vector/functions/illustrator/expand-pattern';
import { exportPatternLibrary } from '@dockflow/plugin-vector/functions/illustrator/export-pattern-library';
import { importPatternLibrary } from '@dockflow/plugin-vector/functions/illustrator/import-pattern-library';
import {
  normalizeDocument,
  normalizePaint,
  type PatternPaint,
  type VectorDocument,
} from '@dockflow/plugin-vector/functions/illustrator/model';
import { patternFromSelection } from '@dockflow/plugin-vector/functions/illustrator/pattern-from-selection';
import { patternPlacements } from '@dockflow/plugin-vector/functions/illustrator/pattern-placements';
import { transformPatternOnly } from '@dockflow/plugin-vector/functions/illustrator/transform-pattern-only';
import { updatePatternSwatch } from '@dockflow/plugin-vector/functions/illustrator/update-pattern-swatch';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { jsonObjectWithinBytes } from './json-object-within-bytes';
import { protectedProcedure } from './procedure';

/** Illustrator slice-24 procedures (parity §8 Patterns), auto-MCP. */
const documentInput = jsonObjectWithinBytes(16 * 1024 * 1024);
const doc = (input: { document: unknown }): VectorDocument => normalizeDocument(input.document);
const id = z.string().min(1).max(200);
const num = z.number().finite();
const paintInput = jsonObjectWithinBytes(1024 * 1024).optional();

function paintOf(input: { paint?: unknown }): PatternPaint {
  if (input.paint) {
    const paint = normalizePaint(input.paint);
    if (paint.type === 'pattern') return paint;
  }
  return defaultPatternPaint();
}

export const illustratorPatternProcedures = {
  patternOp: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        op: z.enum(['apply', 'transform-only', 'expand', 'placements', 'update-swatch']),
        nodeIds: z.array(id).max(512).default([]),
        nodeId: id.optional(),
        paint: paintInput,
        target: z.enum(['fill', 'stroke']).default('fill'),
        swatchId: id.optional(),
        transform: z
          .object({
            dx: num.optional(),
            dy: num.optional(),
            rotation: num.optional(),
            scaleX: num.optional(),
            scaleY: num.optional(),
          })
          .optional(),
        bounds: z.object({ x: num, y: num, width: num, height: num }).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      let document = doc(input);
      let paint = paintOf(input);
      switch (input.op) {
        case 'apply':
          document = applyPatternToSelection(document, input.nodeIds, paint, input.target);
          break;
        case 'transform-only':
          paint = transformPatternOnly(paint, omitUndefined(input.transform ?? {}));
          if (input.nodeIds.length)
            document = applyPatternToSelection(document, input.nodeIds, paint, input.target);
          break;
        case 'expand':
          if (!input.nodeId)
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'nodeId is required' });
          document = expandPattern(document, input.nodeId);
          break;
        case 'update-swatch':
          if (!input.swatchId)
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'swatchId is required' });
          document = updatePatternSwatch(document, input.swatchId, paint);
          break;
        case 'placements':
          break;
      }
      return {
        document,
        paint,
        placements: patternPlacements(
          paint,
          input.bounds ?? { x: 0, y: 0, width: 240, height: 240 },
        ),
      };
    }),
  patternMaker: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        nodeIds: z.array(id).min(1).max(512),
        name: z.string().min(1).max(120).default('New Pattern'),
      }),
    )
    .mutation(async ({ input }) => {
      try {
        return patternFromSelection(doc(input), input.nodeIds, input.name);
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'Pattern maker failed',
        });
      }
    }),
  patternLibraries: protectedProcedure
    .input(
      z.object({
        document: documentInput.optional(),
        op: z.enum(['builtin', 'export', 'import']).default('builtin'),
        text: z
          .string()
          .max(4 * 1024 * 1024)
          .optional(),
        name: z.string().max(120).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      if (input.op === 'builtin') return { libraries: builtinPatternLibraries() };
      if (!input.document)
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'document is required' });
      const document = doc({ document: input.document });
      if (input.op === 'export') return { text: exportPatternLibrary(document, input.name) };
      if (!input.text) throw new TRPCError({ code: 'BAD_REQUEST', message: 'text is required' });
      try {
        return importPatternLibrary(document, input.text);
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'Import failed',
        });
      }
    }),
};
