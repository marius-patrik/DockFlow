/**
 * KiCad schematic clipboard procedures (slice 43): copy/cut/paste
 * special (keep vs re-annotate) over the versioned clipboard payload
 * text form, payload parsing, and drag-keep-connections, over the
 * shared pure engine. Spread into the kicad router as
 * `kicad.schematicClipboard.*`, auto-MCP.
 */

import { clipboardCounts } from '@dockflow/client/lib/kicad/clipboard-counts';
import { clipboardToText } from '@dockflow/client/lib/kicad/clipboard-to-text';
import { copyToClipboard } from '@dockflow/client/lib/kicad/copy-to-clipboard';
import { cutToClipboard } from '@dockflow/client/lib/kicad/cut-to-clipboard';
import { dragSelection } from '@dockflow/client/lib/kicad/drag-selection';
import { parseClipboardText } from '@dockflow/client/lib/kicad/parse-clipboard-text';
import { pasteClipboard } from '@dockflow/client/lib/kicad/paste-clipboard';
import { z } from 'zod';
import { schematicInput, toSchematic } from './kicad-schematic-input';
import { protectedProcedure, t } from './procedure';

const uuids = z.array(z.string().max(64)).max(10000);
const clipboardText = z.string().max(4 * 1024 * 1024);
const strip = (schematic: ReturnType<typeof toSchematic>) => ({
  ...schematic,
  preserved: undefined,
});

export const kicadSchematicClipboardRouter = t.router({
  copy: protectedProcedure
    .input(z.object({ schematic: schematicInput, uuids }))
    .query(({ input }) => {
      const { payload, counts } = copyToClipboard(toSchematic(input.schematic), input.uuids);
      return { text: clipboardToText(payload), counts, origin: payload.origin };
    }),
  cut: protectedProcedure
    .input(z.object({ schematic: schematicInput, uuids }))
    .mutation(({ input }) => {
      const result = cutToClipboard(toSchematic(input.schematic), input.uuids);
      return {
        text: clipboardToText(result.payload),
        counts: result.counts,
        schematic: strip(result.schematic),
      };
    }),
  parse: protectedProcedure.input(z.object({ text: clipboardText })).query(({ input }) => {
    const payload = parseClipboardText(input.text);
    return payload
      ? {
          valid: true,
          counts: clipboardCounts(payload),
          origin: payload.origin,
          references: payload.symbols.map((placed) => placed.reference),
        }
      : { valid: false, counts: null, origin: null, references: [] as string[] };
  }),
  paste: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        text: clipboardText,
        annotation: z.enum(['keep', 'reannotate']).default('reannotate'),
        at: z.tuple([z.number(), z.number()]).optional(),
        dx: z.number().optional(),
        dy: z.number().optional(),
      }),
    )
    .mutation(({ input }) => {
      const payload = parseClipboardText(input.text);
      if (!payload) throw new Error('Clipboard text is not a Dockflow schematic payload');
      const result = pasteClipboard(toSchematic(input.schematic), payload, {
        annotation: input.annotation,
        ...(input.at ? { at: input.at } : {}),
        ...(input.dx !== undefined ? { dx: input.dx } : {}),
        ...(input.dy !== undefined ? { dy: input.dy } : {}),
      });
      return {
        schematic: strip(result.schematic),
        newUuids: result.newUuids,
        counts: result.counts,
        referenceMap: result.referenceMap,
        warnings: result.warnings,
      };
    }),
  drag: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        uuids,
        dx: z.number(),
        dy: z.number(),
      }),
    )
    .mutation(({ input }) => {
      const result = dragSelection(toSchematic(input.schematic), input.uuids, input.dx, input.dy);
      return {
        schematic: strip(result.schematic),
        stretchedWireUuids: result.stretchedWireUuids,
        followed: result.followed,
      };
    }),
});
