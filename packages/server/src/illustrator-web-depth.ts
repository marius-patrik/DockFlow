import { omitUndefined } from '@dockflow/lib/omit-undefined';
import { addEntry } from '@dockflow/plugin-vector/functions/illustrator/add-entry';
import { addSlice } from '@dockflow/plugin-vector/functions/illustrator/add-slice';
import { autoSlices } from '@dockflow/plugin-vector/functions/illustrator/auto-slices';
import { batchAdvance } from '@dockflow/plugin-vector/functions/illustrator/batch-advance';
import { batchCancel } from '@dockflow/plugin-vector/functions/illustrator/batch-cancel';
import { batchPlan } from '@dockflow/plugin-vector/functions/illustrator/batch-plan';
import { batchProgress } from '@dockflow/plugin-vector/functions/illustrator/batch-progress';
import { colourTable } from '@dockflow/plugin-vector/functions/illustrator/colour-table';
import { deleteEntry } from '@dockflow/plugin-vector/functions/illustrator/delete-entry';
import { divideSlice } from '@dockflow/plugin-vector/functions/illustrator/divide-slice';
import { editEntryColour } from '@dockflow/plugin-vector/functions/illustrator/edit-entry-colour';
import { normalizeDocument } from '@dockflow/plugin-vector/functions/illustrator/model';
import { pdfLinkAnnotationDict } from '@dockflow/plugin-vector/functions/illustrator/pdf-link-annotation-dict';
import { pdfLinkAnnotations } from '@dockflow/plugin-vector/functions/illustrator/pdf-link-annotations';
import { remapToTable } from '@dockflow/plugin-vector/functions/illustrator/remap-to-table';
import { setEntryLocked } from '@dockflow/plugin-vector/functions/illustrator/set-entry-locked';
import { setSliceOptions } from '@dockflow/plugin-vector/functions/illustrator/set-slice-options';
import { sliceFromDrag } from '@dockflow/plugin-vector/functions/illustrator/slice-from-drag';
import { sortColourTable } from '@dockflow/plugin-vector/functions/illustrator/sort-colour-table';
import type {
  BatchItem,
  ColourTableEntry,
} from '@dockflow/plugin-vector/functions/illustrator/web-depth';
import { webSafeEntry } from '@dockflow/plugin-vector/functions/illustrator/web-safe-entry';
import { z } from 'zod';
import { jsonObjectWithinBytes } from './json-object-within-bytes';
import { protectedProcedure } from './procedure';

/** Illustrator slice-36 procedures (parity §22 Web/Export completion),
 * auto-MCP. Pure computation over supplied JSON; no host/DB access. */
const documentInput = jsonObjectWithinBytes(4 * 1024 * 1024);
const entryInput = z.object({
  colour: z.string().max(32),
  locked: z.boolean(),
  count: z.number().int().min(0).max(1_000_000),
});
const batchItemInput = z.object({
  filename: z.string().max(300),
  bytes: z.number().int().min(0).max(1_000_000_000),
  state: z.enum(['queued', 'running', 'done', 'failed', 'cancelled']),
  error: z.string().max(500).optional(),
});

export const illustratorWebDepthProcedures = {
  webDepthCatalogue: protectedProcedure.query(async () => ({
    sliceTypes: ['image', 'no-image', 'html-text'],
    colourTableSorts: ['hue', 'luminance', 'popularity'],
    batchStates: ['queued', 'running', 'done', 'failed', 'cancelled'],
  })),
  webDepthOp: protectedProcedure
    .input(
      z.object({
        op: z.enum([
          'slice-from-drag',
          'slice-options',
          'slice-divide',
          'auto-slices',
          'colour-table',
          'colour-edit',
          'colour-lock',
          'colour-add',
          'colour-delete',
          'colour-sort',
          'colour-web-safe',
          'colour-remap',
          'pdf-links',
          'batch-plan',
          'batch-advance',
          'batch-cancel',
        ]),
        document: documentInput.optional(),
        from: z.object({ x: z.number(), y: z.number() }).optional(),
        to: z.object({ x: z.number(), y: z.number() }).optional(),
        sliceId: z.string().max(200).optional(),
        patch: jsonObjectWithinBytes(64 * 1024).optional(),
        rows: z.number().int().min(1).max(64).optional(),
        columns: z.number().int().min(1).max(64).optional(),
        palette: z.array(z.string().max(32)).max(256).optional(),
        table: z.array(entryInput).max(256).optional(),
        colour: z.string().max(32).optional(),
        nextColour: z.string().max(32).optional(),
        locked: z.boolean().optional(),
        sortBy: z.enum(['hue', 'luminance', 'popularity']).optional(),
        colours: z.array(z.string().max(32)).max(4096).optional(),
        filenames: z
          .array(z.object({ filename: z.string().max(300), bytes: z.number().optional() }))
          .max(1000)
          .optional(),
        items: z.array(batchItemInput).max(1000).optional(),
        settle: z
          .object({ ok: z.boolean(), bytes: z.number().optional(), error: z.string().optional() })
          .optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const doc = input.document ? normalizeDocument(input.document) : null;
      const table: ColourTableEntry[] = input.table ?? colourTable(input.palette ?? []);
      switch (input.op) {
        case 'slice-from-drag': {
          if (!doc || !input.from || !input.to) return { document: doc, slice: null };
          const slice = sliceFromDrag(doc, input.from, input.to);
          return { document: slice ? addSlice(doc, slice) : doc, slice };
        }
        case 'slice-options':
          return {
            document:
              doc && input.sliceId
                ? setSliceOptions(
                    doc,
                    input.sliceId,
                    (input.patch ?? {}) as Partial<Parameters<typeof setSliceOptions>[2]>,
                  )
                : doc,
          };
        case 'slice-divide':
          return {
            document:
              doc && input.sliceId
                ? divideSlice(doc, input.sliceId, input.rows ?? 1, input.columns ?? 1)
                : doc,
          };
        case 'auto-slices':
          return { slices: doc ? autoSlices(doc) : [] };
        case 'colour-table':
          return { table };
        case 'colour-edit':
          return editEntryColour(table, input.colour ?? '', input.nextColour ?? '');
        case 'colour-lock':
          return { table: setEntryLocked(table, input.colour ?? '', input.locked ?? false) };
        case 'colour-add':
          return { table: addEntry(table, input.colour ?? '') };
        case 'colour-delete':
          return { table: deleteEntry(table, input.colour ?? '') };
        case 'colour-sort':
          return { table: sortColourTable(table, input.sortBy ?? 'hue') };
        case 'colour-web-safe':
          return webSafeEntry(table, input.colour ?? '');
        case 'colour-remap':
          return { mapping: remapToTable(input.colours ?? [], table) };
        case 'pdf-links': {
          const annotations = doc ? pdfLinkAnnotations(doc) : [];
          return { annotations, dicts: annotations.map(pdfLinkAnnotationDict) };
        }
        case 'batch-plan': {
          const items = batchPlan((input.filenames ?? []).map((file) => omitUndefined(file)));
          return { items, progress: batchProgress(items) };
        }
        case 'batch-advance': {
          const items = batchAdvance(
            (input.items ?? []) as BatchItem[],
            input.settle ? omitUndefined(input.settle) : undefined,
          );
          return { items, progress: batchProgress(items) };
        }
        case 'batch-cancel': {
          const items = batchCancel((input.items ?? []) as BatchItem[]);
          return { items, progress: batchProgress(items) };
        }
      }
    }),
};
