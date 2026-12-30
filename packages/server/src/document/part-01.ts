import {
  accessibilityCatalogue,
  accessibilityGate,
  announcementFor,
  applyAltText,
  checkAccessibility,
  collectAltTextTargets,
  designateTableHeader,
  generateAltDescription,
  headingTree,
  normalizeA11yMetadata,
  normalizeA11ySettings,
  readingOrder,
  structureTree,
  validateCaptions,
} from '@dockflow/client/lib/document/accessibility';
import { addressBlock } from '@dockflow/client/lib/document/address-block';
import { alignRects } from '@dockflow/client/lib/document/align-rects';
import { applyCommentOp } from '@dockflow/client/lib/document/apply-comment-op';
import { applyMathAutoCorrect } from '@dockflow/client/lib/document/apply-math-auto-correct';
import { arrangeCatalogue } from '@dockflow/client/lib/document/arrange-catalogue';
import { arrangeCssStyle } from '@dockflow/client/lib/document/arrange-css-style';
import { arrangeTypst } from '@dockflow/client/lib/document/arrange-typst';
import { browseTargets } from '@dockflow/client/lib/document/browse-targets';
import { canEdit } from '@dockflow/client/lib/document/can-edit';
import { canEditRestricted } from '@dockflow/client/lib/document/can-edit-restricted';
import { collectDocumentObjects } from '@dockflow/client/lib/document/collect-document-objects';
import { combineRevisions } from '@dockflow/client/lib/document/combine-revisions';
import { compareDocuments } from '@dockflow/client/lib/document/compare-documents';
import { convertEquationFormat } from '@dockflow/client/lib/document/convert-equation-format';
import { dictationLanguages } from '@dockflow/client/lib/document/dictation-languages';
import { distributeRects } from '@dockflow/client/lib/document/distribute-rects';
import {
  BUILTIN_PENS,
  DRAWING_WRAPS,
  ERASER_MODES,
  INK_EFFECTS,
  PEN_KINDS,
} from '@dockflow/client/lib/document/draw';
import { drawingSvg } from '@dockflow/client/lib/document/drawing-svg';
import { drawingToInkMl } from '@dockflow/client/lib/document/drawing-to-ink-ml';
import { editableRangesFor } from '@dockflow/client/lib/document/editable-ranges-for';
import { equationToMathMl } from '@dockflow/client/lib/document/equation-to-math-ml';
import { equationToNormalText } from '@dockflow/client/lib/document/equation-to-normal-text';
import { equationToOmml } from '@dockflow/client/lib/document/equation-to-omml';
import { equationsCatalogue } from '@dockflow/client/lib/document/equations-catalogue';
import {
  collectFields,
  evaluateField,
  fieldCatalogue,
  parseFieldInstruction,
  updateAllFields,
} from '@dockflow/client/lib/document/fields';
import { greetingLine } from '@dockflow/client/lib/document/greeting-line';
import { groupObjects } from '@dockflow/client/lib/document/group-objects';
import { hyphenationCandidates } from '@dockflow/client/lib/document/hyphenation-candidates';
import { immersiveTransform } from '@dockflow/client/lib/document/immersive-transform';
import { labelSheet } from '@dockflow/client/lib/document/label-sheet';
import { latexToEquation } from '@dockflow/client/lib/document/latex-to-equation';
import { layoutCatalogue } from '@dockflow/client/lib/document/layout-catalogue';
import { layoutTypst } from '@dockflow/client/lib/document/layout-typst';
import { ENVELOPES, LABELS } from '@dockflow/client/lib/document/mailings';
import { mailingsCatalogue } from '@dockflow/client/lib/document/mailings-catalogue';
import { matchFields } from '@dockflow/client/lib/document/match-fields';
import { mathMlToEquation } from '@dockflow/client/lib/document/math-ml-to-equation';
import { moveZOrder } from '@dockflow/client/lib/document/move-z-order';
import { navigationSearch } from '@dockflow/client/lib/document/navigation-search';
import { normalTextToEquation } from '@dockflow/client/lib/document/normal-text-to-equation';
import { normalizeComment } from '@dockflow/client/lib/document/normalize-comment';
import { normalizeDocumentDrawing } from '@dockflow/client/lib/document/normalize-document-drawing';
import { normalizeEquationOptions } from '@dockflow/client/lib/document/normalize-equation-options';
import { normalizeObjectArrange } from '@dockflow/client/lib/document/normalize-object-arrange';
import { normalizeProtect } from '@dockflow/client/lib/document/normalize-protect';
import { normalizeRecipientTable } from '@dockflow/client/lib/document/normalize-recipient-table';
import { normalizeRestrictEditing } from '@dockflow/client/lib/document/normalize-restrict-editing';
import { normalizeRevision } from '@dockflow/client/lib/document/normalize-revision';
import { normalizeViewSettings } from '@dockflow/client/lib/document/normalize-view-settings';
import { numberEquations } from '@dockflow/client/lib/document/number-equations';
import { ommlToEquation } from '@dockflow/client/lib/document/omml-to-equation';
import { outlineEntries } from '@dockflow/client/lib/document/outline-entries';
import { pageEstimates } from '@dockflow/client/lib/document/page-estimates';
import { parseDictation } from '@dockflow/client/lib/document/parse-dictation';
import { parseInkMl } from '@dockflow/client/lib/document/parse-ink-ml';
import { parseRecipientText } from '@dockflow/client/lib/document/parse-recipient-text';
import { analyzeProofing } from '@dockflow/client/lib/document/proofing';
import { recognizeMath } from '@dockflow/client/lib/document/recognize-math';
import { recognizeText } from '@dockflow/client/lib/document/recognize-text';
import { resolveLayout } from '@dockflow/client/lib/document/resolve-layout';
import { restrictEditingSummary } from '@dockflow/client/lib/document/restrict-editing-summary';
import { reviewCatalogue } from '@dockflow/client/lib/document/review-catalogue';
import { reviewingSummary } from '@dockflow/client/lib/document/reviewing-summary';
import { runMerge } from '@dockflow/client/lib/document/run-merge';
import { statusStats } from '@dockflow/client/lib/document/status-stats';
import { thesaurusLookup } from '@dockflow/client/lib/document/thesaurus-lookup';
import { validateEquation } from '@dockflow/client/lib/document/validate-equation';
import { validateRecipients } from '@dockflow/client/lib/document/validate-recipients';
import { validateRestrictEditing } from '@dockflow/client/lib/document/validate-restrict-editing';
import { viewCatalogue } from '@dockflow/client/lib/document/view-catalogue';
import { visibleOutline } from '@dockflow/client/lib/document/visible-outline';
import { wordCountStats } from '@dockflow/client/lib/document/word-count-stats';
import { zoomFitPercent } from '@dockflow/client/lib/document/zoom-fit-percent';
import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { protectedProcedure, t } from '../procedure';
import { pdfProcedures, stylesProcedures, typstProcedures } from './shared';

export const documentProceduresPart01 = {
  pdf: pdfProcedures,
  typst: typstProcedures,
  styles: stylesProcedures,
  /** Editor proofing (.agents/notes/requirements/document-dictate-editor.md), server-side. */
  proofing: t.router({
    analyze: protectedProcedure
      .input(
        z.object({
          paragraphs: z.array(z.string().max(100_000)).max(5000),
          longSentenceWords: z.number().int().min(10).max(100).optional(),
        }),
      )
      .mutation(({ input }) =>
        analyzeProofing(input.paragraphs, { longSentenceWords: input.longSentenceWords }),
      ),
  }),
  /** Mailings §8 (.agents/notes/requirements/document-mailings.md), server-side merge. */
  mailings: t.router({
    catalogue: protectedProcedure.query(() => mailingsCatalogue()),
    docxFieldCatalogue: protectedProcedure.query(() => docxMergeFieldCatalogue()),
    templateToDocx: protectedProcedure
      .input(
        z.object({
          template: z.string().max(2_000_000),
          record: z.record(z.string(), z.string()).optional(),
        }),
      )
      .mutation(({ input }) =>
        templateToDocxXml(input.template, omitUndefined({ record: input.record })),
      ),
    docxToTemplate: protectedProcedure
      .input(z.object({ xml: z.string().max(2_000_000) }))
      .mutation(({ input }) => docxXmlToSegments(input.xml)),
    docxRoundTrip: protectedProcedure
      .input(
        z.object({
          template: z.string().max(2_000_000),
          record: z.record(z.string(), z.string()).optional(),
        }),
      )
      .mutation(({ input }) =>
        mailingsDocxRoundTrip(input.template, omitUndefined({ record: input.record })),
      ),
    parseRecipients: protectedProcedure
      .input(z.object({ text: z.string().max(2_000_000) }))
      .mutation(({ input }) => parseRecipientText(input.text)),
    validate: protectedProcedure
      .input(z.object({ table: z.unknown() }))
      .mutation(({ input }) => validateRecipients(normalizeRecipientTable(input.table))),
    preview: protectedProcedure
      .input(z.object({ table: z.unknown(), index: z.number().int().min(0).max(4999) }))
      .mutation(({ input }) => {
        const table = normalizeRecipientTable(input.table);
        const record = table.records[input.index] ?? {};
        const mapping = matchFields(table.fields);
        return {
          addressBlock: addressBlock(record, mapping, { country: true }),
          greetingLine: greetingLine(record, mapping),
          mapping,
        };
      }),
    merge: protectedProcedure
      .input(z.object({ template: z.string().max(2_000_000), table: z.unknown() }))
      .mutation(({ input }) => runMerge(input.template, normalizeRecipientTable(input.table))),
    prompts: protectedProcedure
      .input(z.object({ template: z.string().max(2_000_000) }))
      .mutation(({ input }) => collectMergePrompts(input.template)),
    mergeWithRules: protectedProcedure
      .input(
        z.object({
          template: z.string().max(2_000_000),
          table: z.unknown(),
          answers: z.record(z.string().max(200), z.string().max(10_000)).optional(),
          fillIns: z
            .record(
              z.string().max(500),
              z.union([z.string().max(10_000), z.array(z.string().max(10_000)).max(5000)]),
            )
            .optional(),
        }),
      )
      .mutation(({ input }) =>
        runMergeWithRules(input.template, normalizeRecipientTable(input.table), {
          answers: input.answers,
          fillIns: input.fillIns,
        }),
      ),
    checkErrors: protectedProcedure
      .input(z.object({ template: z.string().max(2_000_000), table: z.unknown() }))
      .mutation(({ input }) =>
        checkMergeErrors(input.template, normalizeRecipientTable(input.table)),
      ),
    findRecipient: protectedProcedure
      .input(
        z.object({
          table: z.unknown(),
          query: z.string().max(500),
          from: z.number().int().min(-1).max(4999).optional(),
          direction: z.enum(['next', 'previous']).optional(),
        }),
      )
      .mutation(({ input }) =>
        findRecipientInPreview(
          normalizeRecipientTable(input.table),
          input.query,
          omitUndefined({ from: input.from, direction: input.direction }),
        ),
      ),
    envelope: protectedProcedure
      .input(
        z.object({
          table: z.unknown(),
          sizeId: z.string().max(32),
          returnAddress: z.string().max(2000).optional(),
        }),
      )
      .mutation(({ input }) => {
        const table = normalizeRecipientTable(input.table);
        const mapping = matchFields(table.fields);
        return {
          size: ENVELOPES.find((e) => e.id === input.sizeId) ?? ENVELOPES[0],
          returnAddress: input.returnAddress ?? '',
          addresses: table.records
            .filter((_, i) => table.included[i])
            .map((r) => addressBlock(r, mapping, { country: true })),
        };
      }),
    labels: protectedProcedure
      .input(z.object({ table: z.unknown(), labelId: z.string().max(32) }))
      .mutation(({ input }) => {
        const table = normalizeRecipientTable(input.table);
        const mapping = matchFields(table.fields);
        const label = LABELS.find((l) => l.id === input.labelId) ?? LABELS[0];
        const addresses = table.records
          .filter((_, i) => table.included[i])
          .map((r) => addressBlock(r, mapping));
        return { label, sheet: label ? labelSheet(label, addresses) : [] };
      }),
    updateLabels: protectedProcedure
      .input(
        z.object({
          grid: z.unknown(),
          source: z
            .object({
              row: z.number().int().min(1).max(200),
              column: z.number().int().min(1).max(50),
            })
            .optional(),
          marker: z.enum(['guillemet', 'braces']).optional(),
          table: z.unknown().optional(),
        }),
      )
      .mutation(({ input }) => {
        const result = updateLabels(input.grid, { source: input.source, marker: input.marker });
        return {
          ...result,
          rendered:
            input.table === undefined
              ? null
              : renderLabelGrid(result.grid, normalizeRecipientTable(input.table)),
        };
      }),
    finish: protectedProcedure
      .input(
        z.object({
          template: z.string().max(2_000_000),
          table: z.unknown(),
          mode: z.enum(['new-document', 'print', 'email']),
          selection: z
            .union([
              z.object({ kind: z.literal('all') }),
              z.object({ kind: z.literal('current'), index: z.number().int().min(0).max(4999) }),
              z.object({
                kind: z.literal('range'),
                from: z.number().int().min(-9999).max(9999),
                to: z.number().int().min(-9999).max(9999),
              }),
            ])
            .optional(),
          sectionBreak: z.enum(['next-page', 'continuous', 'none']).optional(),
          copies: z.number().int().min(1).max(99).optional(),
          toField: z.string().max(200).optional(),
          subject: z.string().max(2000).optional(),
          format: z.enum(EMAIL_FORMATS).optional(),
          attachmentName: z.string().max(200).optional(),
        }),
      )
      .mutation(({ input }) => {
        const table = normalizeRecipientTable(input.table);
        if (input.mode === 'print')
          return finishMergePrintPlan(input.template, table, {
            selection: input.selection,
            copies: input.copies,
          });
        if (input.mode === 'email')
          return finishMergeEmailPlan(input.template, table, {
            selection: input.selection,
            toField: input.toField,
            subject: input.subject,
            format: input.format,
            attachmentName: input.attachmentName,
          });
        return finishMergeToDocument(input.template, table, {
          selection: input.selection,
          sectionBreak: input.sectionBreak,
        });
      }),
    editRecipients: protectedProcedure
      .input(
        z.object({
          table: z.unknown(),
          conditions: z
            .array(
              z.object({
                field: z.string().max(200),
                operator: z.enum(EDIT_FILTER_OPERATORS),
                value: z.string().max(2000).optional(),
                join: z.enum(['and', 'or']).optional(),
              }),
            )
            .max(32)
            .optional(),
          sort: z
            .array(z.object({ field: z.string().max(200), descending: z.boolean().optional() }))
            .max(3)
            .optional(),
          excludeDuplicates: z.boolean().optional(),
        }),
      )
      .mutation(({ input }) =>
        editRecipients(normalizeRecipientTable(input.table), {
          conditions: input.conditions,
          sort: input.sort,
          excludeDuplicates: input.excludeDuplicates,
        }),
      ),
    envelopesLabelsCatalogue: protectedProcedure.query(() => envelopesLabelsCatalogue()),
    envelopePlan: protectedProcedure
      .input(z.object({ input: z.unknown(), sections: z.unknown().optional() }))
      .mutation(({ input }) => {
        const plan = envelopePlan(input.input);
        return {
          ...plan,
          document: input.sections === undefined ? null : addEnvelopeSection(input.sections, plan),
        };
      }),
    labelsPlan: protectedProcedure
      .input(z.object({ input: z.unknown() }))
      .mutation(({ input }) => labelsDocumentPlan(input.input)),
    dataSourceCatalogue: protectedProcedure.query(() => dataSourceLinkCatalogue()),
    createDataSourceLink: protectedProcedure
      .input(z.object({ input: z.unknown() }))
      .mutation(({ input }) =>
        createMergeDataSourceLink((input.input ?? {}) as CreateMergeLinkInput),
      ),
    reopenMerge: protectedProcedure
      .input(
        z.object({
          link: z.unknown(),
          sourceAvailable: z.boolean().optional(),
          currentTable: z.unknown().optional(),
        }),
      )
      .mutation(({ input }) => ({
        link: normalizeMergeDataSourceLink(input.link),
        decision: reopenMergeDocument(input.link, {
          sourceAvailable: input.sourceAvailable,
          currentTable:
            input.currentTable === undefined
              ? undefined
              : normalizeRecipientTable(input.currentTable),
        }),
      })),
    relinkDataSource: protectedProcedure
      .input(
        z.object({
          link: z.unknown(),
          sourceKind: z.enum(['new-list', 'existing-list', 'contacts']).optional(),
          fileName: z.string().max(500).optional(),
          table: z.unknown(),
        }),
      )
      .mutation(({ input }) =>
        relinkMergeDataSource(input.link, {
          sourceKind: input.sourceKind,
          fileName: input.fileName,
          table: normalizeRecipientTable(input.table),
        }),
      ),
    removeMergeData: protectedProcedure
      .input(z.object({ link: z.unknown(), template: z.string().max(2_000_000).optional() }))
      .mutation(({ input }) => removeMergeData(input.link, input.template ?? '')),
  }),
  /** Dictation command parsing, identical to the Dictate bar. */
  dictation: t.router({
    languages: protectedProcedure.query(() => dictationLanguages()),
    parse: protectedProcedure
      .input(
        z.object({
          transcript: z.string().max(100_000),
          capitalizeFirst: z.boolean().optional(),
        }),
      )
      .mutation(({ input }) =>
        parseDictation(input.transcript, { capitalizeFirst: input.capitalizeFirst }),
      ),
  }),
  /** Draw tab ink (.agents/notes/requirements/document-draw.md); recognition server-side. */
  draw: t.router({
    catalogue: protectedProcedure.query(() => ({
      pens: BUILTIN_PENS,
      penKinds: PEN_KINDS,
      effects: INK_EFFECTS,
      wraps: DRAWING_WRAPS,
      erasers: ERASER_MODES,
    })),
    drawing: protectedProcedure.input(z.object({ drawing: z.unknown() })).mutation(({ input }) => {
      if (JSON.stringify(input.drawing ?? null).length > 2_000_000) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Drawing is too large.' });
      }
      const drawing = normalizeDocumentDrawing(input.drawing);
      return { drawing, svg: drawingSvg(drawing), inkMl: drawingToInkMl(drawing) };
    }),
    recognize: protectedProcedure
      .input(
        z.object({
          drawing: z.unknown(),
          mode: z.enum(['text', 'math']),
          strokeIds: z.array(z.string().max(80)).max(500).optional(),
        }),
      )
      .mutation(({ input }) => {
        if (JSON.stringify(input.drawing ?? null).length > 2_000_000) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Drawing is too large.' });
        }
        const drawing = normalizeDocumentDrawing(input.drawing);
        const strokes = input.strokeIds
          ? drawing.strokes.filter((stroke) => input.strokeIds?.includes(stroke.id))
          : drawing.strokes;
        if (input.mode === 'math') {
          const candidates = recognizeMath(strokes);
          return { text: candidates[0]?.text ?? '', candidates, characters: [candidates] };
        }
        const result = recognizeText(strokes);
        return {
          text: result.text,
          candidates: result.characters[0] ?? [],
          characters: result.characters,
        };
      }),
    inkMl: protectedProcedure
      .input(z.object({ inkMl: z.string().max(2_000_000) }))
      .mutation(({ input }) => {
        const drawing = parseInkMl(input.inkMl);
        return { drawing, svg: drawingSvg(drawing) };
      }),
  }),
  /** Layout tab (.agents/notes/requirements/document-layout.md); pure computation. */
  layout: t.router({
    catalogue: protectedProcedure.query(() => layoutCatalogue()),
    resolve: protectedProcedure
      .input(z.object({ pageSetup: z.record(z.string(), z.unknown()) }))
      .mutation(({ input }) => {
        const setup = input.pageSetup as never;
        return { layout: resolveLayout(setup), typst: layoutTypst(setup) };
      }),
    hyphenationCandidates: protectedProcedure
      .input(
        z.object({
          text: z.string().max(200_000),
          hyphenateCaps: z.boolean().optional(),
        }),
      )
      .mutation(({ input }) =>
        hyphenationCandidates(input.text, omitUndefined({ hyphenateCaps: input.hyphenateCaps })),
      ),
  }),
  /** Layout > Arrange (.agents/notes/requirements/document-arrange.md); pure computation. */
  arrange: t.router({
    catalogue: protectedProcedure.query(() => arrangeCatalogue()),
    resolve: protectedProcedure
      .input(
        z.object({
          arrange: z.record(z.string(), z.unknown()),
          content: z.string().max(100_000).optional(),
        }),
      )
      .mutation(({ input }) => {
        const arrange = normalizeObjectArrange(input.arrange);
        return {
          arrange,
          css: arrangeCssStyle(arrange),
          typst: arrangeTypst(arrange, input.content ?? '[]'),
        };
      }),
    objects: protectedProcedure
      .input(
        z.object({
          document: z.record(z.string(), z.unknown()),
          op: z
            .object({
              kind: z.enum(['z-order', 'group', 'align', 'distribute']),
              indexes: z.array(z.number().int().min(0).max(10_000)).max(500),
              move: z.enum(['forward', 'front', 'backward', 'back']).optional(),
              groupMode: z.enum(['group', 'ungroup', 'regroup']).optional(),
              alignMode: z.enum(['left', 'centre', 'right', 'top', 'middle', 'bottom']).optional(),
              axis: z.enum(['horizontal', 'vertical']).optional(),
            })
            .optional(),
        }),
      )
      .mutation(({ input }) => {
        const objects = collectDocumentObjects(input.document);
        if (!input.op) return { objects };
        const { op } = input;
        if (op.kind === 'z-order') {
          const arranges = moveZOrder(objects, op.indexes[0] ?? -1, op.move ?? 'forward');
          return { objects: objects.map((o, i) => ({ ...o, arrange: arranges[i] })) };
        }
        if (op.kind === 'group') {
          const result = groupObjects(objects, op.indexes, op.groupMode ?? 'group');
          return {
            groupId: result.groupId,
            objects: objects.map((o, i) => ({ ...o, arrange: result.arranges[i] })),
          };
        }
        const rects = op.indexes.flatMap((index) => {
          const object = objects[index];
          return object
            ? [
                {
                  index,
                  xCm: object.arrange.horizontal.offsetCm,
                  yCm: object.arrange.vertical.offsetCm,
                  widthCm: object.arrange.widthCm ?? 8,
                  heightCm: object.arrange.heightCm ?? 5,
                },
              ]
            : [];
        });
        const positions =
          op.kind === 'align'
            ? alignRects(rects, op.alignMode ?? 'left', 'selected')
            : distributeRects(rects, op.axis ?? 'horizontal');
        return {
          objects: objects.map((object) => {
            const position = positions.get(object.index);
            return position
              ? {
                  ...object,
                  arrange: normalizeObjectArrange({
                    ...object.arrange,
                    horizontal: {
                      relativeTo: 'margin',
                      align: 'left',
                      offsetCm: position.xCm,
                    },
                    vertical: { relativeTo: 'margin', align: 'top', offsetCm: position.yCm },
                  }),
                }
              : object;
          }),
        };
      }),
  }),
  /** Review tab (.agents/notes/requirements/document-review.md); pure computation. */
  review: t.router({
    catalogue: protectedProcedure.query(() => reviewCatalogue()),
    wordCount: protectedProcedure
      .input(
        z.object({
          paragraphs: z.array(z.string().max(100_000)).max(5000),
          includeFootnotes: z.boolean().optional(),
          footnoteParagraphs: z.array(z.string().max(100_000)).max(1000).optional(),
        }),
      )
      .mutation(({ input }) => wordCountStats(input.paragraphs, omitUndefined(input))),
    thesaurus: protectedProcedure
      .input(z.object({ word: z.string().max(80) }))
      .query(({ input }) => thesaurusLookup(input.word)),
    comments: protectedProcedure
      .input(
        z.object({
          comments: z.array(z.unknown()).max(2000),
          op: z.record(z.string(), z.unknown()),
        }),
      )
      .mutation(({ input }) =>
        applyCommentOp(input.comments.map(normalizeComment), input.op as never),
      ),
    revisions: protectedProcedure
      .input(
        z.object({
          sets: z.array(z.array(z.unknown()).max(2000)).max(20),
          comments: z.array(z.unknown()).max(2000).optional(),
        }),
      )
      .mutation(({ input }) => {
        const revisions = combineRevisions(input.sets.map((set) => set.map(normalizeRevision)));
        return {
          revisions,
          summary: reviewingSummary(revisions, (input.comments ?? []).map(normalizeComment)),
        };
      }),
    compare: protectedProcedure
      .input(
        z.object({
          original: z.string().max(500_000),
          revised: z.string().max(500_000),
          author: z.string().max(120).optional(),
          ignoreCase: z.boolean().optional(),
          ignoreWhitespace: z.boolean().optional(),
        }),
      )
      .mutation(({ input }) =>
        compareDocuments(input.original, input.revised, omitUndefined(input)),
      ),
    protect: protectedProcedure
      .input(
        z.object({
          settings: z.record(z.string(), z.unknown()),
          action: z.enum(['edit', 'comment', 'revise', 'fill-form', 'format']),
          pos: z.number().optional(),
          author: z.string().max(120).optional(),
          styleId: z.string().max(80).optional(),
        }),
      )
      .mutation(({ input }) =>
        canEdit(normalizeProtect(input.settings), input.action, omitUndefined(input)),
      ),
    restrictEditing: protectedProcedure
      .input(
        z.object({
          settings: z.record(z.string(), z.unknown()),
          action: z.enum(['edit', 'comment', 'revise', 'fill-form', 'format']),
          pos: z.number().optional(),
          author: z.string().max(120).optional(),
          groups: z.array(z.string().max(120)).max(100).optional(),
          styleId: z.string().max(80).optional(),
        }),
      )
      .mutation(({ input }) => {
        const settings = normalizeRestrictEditing(input.settings);
        return {
          settings,
          summary: restrictEditingSummary(settings),
          issues: validateRestrictEditing(settings),
          decision: canEditRestricted(settings, input.action, omitUndefined(input)),
          editableRanges: editableRangesFor(settings, input.author, input.groups ?? []),
        };
      }),
  }),
  /** View tab (.agents/notes/requirements/document-view.md); pure computation. */
  view: t.router({
    catalogue: protectedProcedure.query(() => viewCatalogue()),
    normalize: protectedProcedure
      .input(z.object({ settings: z.record(z.string(), z.unknown()) }))
      .mutation(({ input }) => normalizeViewSettings(input.settings)),
    zoomFit: protectedProcedure
      .input(
        z.object({
          mode: z.enum([
            'percent',
            'fit-page',
            'text-width',
            'whole-page',
            'many-pages',
            'page-width',
            'one-page',
            'multiple-pages',
          ]),
          viewportWidth: z.number().max(100_000),
          viewportHeight: z.number().max(100_000),
          pageWidth: z.number().max(100_000),
          pageHeight: z.number().max(100_000),
          textWidth: z.number().max(100_000).optional(),
          manyPages: z.number().optional(),
          percent: z.number().optional(),
        }),
      )
      .mutation(({ input }) => ({ percent: zoomFitPercent(omitUndefined(input)) })),
    outline: protectedProcedure
      .input(
        z.object({
          doc: z.unknown(),
          showLevels: z.number().optional(),
          collapsed: z.array(z.number()).max(5000).optional(),
          query: z.string().max(500).optional(),
        }),
      )
      .mutation(({ input }) => {
        const entries = outlineEntries(input.doc);
        return {
          entries,
          visible: visibleOutline(entries, input.showLevels ?? 9, new Set(input.collapsed ?? [])),
          pages: pageEstimates(entries),
          navigation: navigationSearch(entries, input.query ?? ''),
        };
      }),
    immersive: protectedProcedure
      .input(
        z.object({
          text: z.string().max(500_000),
          settings: z.record(z.string(), z.unknown()).optional(),
        }),
      )
      .mutation(({ input }) =>
        immersiveTransform(
          input.text,
          normalizeViewSettings({ immersive: input.settings ?? {} }).immersive,
        ),
      ),
    status: protectedProcedure
      .input(
        z.object({
          doc: z.unknown(),
          selectionIndex: z.number().optional(),
          language: z.string().max(40).optional(),
          trackChanges: z.boolean().optional(),
          browseKind: z
            .enum([
              'page',
              'section',
              'comment',
              'footnote',
              'endnote',
              'field',
              'table',
              'graphic',
              'heading',
              'edit',
            ])
            .optional(),
        }),
      )
      .mutation(({ input }) => ({
        status: statusStats(
          omitUndefined({
            entries: outlineEntries(input.doc),
            selectionIndex: input.selectionIndex,
            language: input.language,
            trackChanges: input.trackChanges,
          }),
        ),
        browseTargets: browseTargets(input.doc, input.browseKind ?? 'page'),
      })),
  }),
  /** Fields (.agents/notes/requirements/document-fields.md); pure computation. */
  fields: t.router({
    catalogue: protectedProcedure.query(() => fieldCatalogue()),
    parse: protectedProcedure
      .input(z.object({ instruction: z.string().max(2000) }))
      .query(({ input }) => parseFieldInstruction(input.instruction)),
    evaluate: protectedProcedure
      .input(
        z.object({
          instruction: z.string().max(2000),
          context: z.record(z.string(), z.unknown()).optional(),
        }),
      )
      .mutation(({ input }) => ({
        result: evaluateField(input.instruction, (input.context ?? {}) as never),
      })),
    update: protectedProcedure
      .input(
        z.object({
          doc: z.unknown(),
          context: z.record(z.string(), z.unknown()).optional(),
        }),
      )
      .mutation(({ input }) => {
        const { doc, report } = updateAllFields(input.doc, (input.context ?? {}) as never);
        return { doc, report, fields: collectFields(doc) };
      }),
  }),
  /** Equations §16 (.agents/notes/requirements/document-equations.md); auto-MCP. */
  equations: t.router({
    catalogue: protectedProcedure.query(() => equationsCatalogue()),
    convert: protectedProcedure
      .input(
        z.object({
          source: z.string().max(5000),
          format: z.enum(['professional', 'linear']).optional(),
          display: z.boolean().optional(),
          options: z.unknown().optional(),
        }),
      )
      .mutation(({ input }) => {
        const linear = latexToEquation(input.source);
        return {
          linear,
          professional: convertEquationFormat(linear, 'professional'),
          converted: convertEquationFormat(linear, input.format ?? 'professional'),
          normalText: equationToNormalText(linear),
          fromNormalText: normalTextToEquation(input.source),
          omml: equationToOmml(linear),
          mathMl: equationToMathMl(linear, input.display),
          options: normalizeEquationOptions(input.options),
          validation: validateEquation(linear),
        };
      }),
    importMarkup: protectedProcedure
      .input(
        z.object({ markup: z.string().max(100_000), kind: z.enum(['omml', 'mathml', 'latex']) }),
      )
      .mutation(({ input }) => ({
        source:
          input.kind === 'omml'
            ? ommlToEquation(input.markup)
            : input.kind === 'mathml'
              ? mathMlToEquation(input.markup)
              : latexToEquation(input.markup),
      })),
    validate: protectedProcedure
      .input(z.object({ source: z.string().max(5000), context: z.string().max(32).optional() }))
      .query(({ input }) => validateEquation(input.source, input.context)),
    number: protectedProcedure
      .input(
        z.object({
          sources: z.array(z.string().max(500)).max(1000),
          options: z.unknown().optional(),
        }),
      )
      .mutation(({ input }) => ({ numbered: numberEquations(input.sources, input.options) })),
    autoCorrect: protectedProcedure
      .input(z.object({ source: z.string().max(5000), options: z.unknown().optional() }))
      .mutation(({ input }) => ({ corrected: applyMathAutoCorrect(input.source, input.options) })),
  }),
  /** Accessibility §17 (.agents/notes/requirements/document-accessibility.md); auto-MCP. */
  accessibility: t.router({
    catalogue: protectedProcedure.query(() => accessibilityCatalogue()),
    check: protectedProcedure
      .input(
        z.object({
          doc: z.unknown(),
          metadata: z.unknown().optional(),
          settings: z.unknown().optional(),
        }),
      )
      .mutation(({ input }) => {
        const metadata = normalizeA11yMetadata(input.metadata);
        const report = checkAccessibility(input.doc, metadata);
        return {
          report,
          headingTree: headingTree(input.doc),
          readingOrder: readingOrder(input.doc),
          structure: structureTree(input.doc, metadata),
          altTargets: collectAltTextTargets(input.doc),
          gate: {
            save: accessibilityGate(report, input.settings, 'save'),
            export: accessibilityGate(report, input.settings, 'export'),
          },
          settings: normalizeA11ySettings(input.settings),
        };
      }),
    altTargets: protectedProcedure
      .input(z.object({ doc: z.unknown() }))
      .query(({ input }) => ({ targets: collectAltTextTargets(input.doc) })),
    applyAlt: protectedProcedure
      .input(
        z.object({
          doc: z.unknown(),
          path: z.array(z.number().int().min(0).max(100000)).max(32),
          alt: z.unknown(),
        }),
      )
      .mutation(({ input }) => ({ doc: applyAltText(input.doc, input.path, input.alt) })),
    generateAlt: protectedProcedure
      .input(
        z.object({
          kind: z.enum([
            'picture',
            'shape',
            'textbox',
            'chart',
            'smartart',
            'drawing',
            'table',
            'equation',
            'video',
            'audio',
            'model3d',
          ]),
          context: z
            .object({
              fileName: z.string().max(300).optional(),
              chartTitle: z.string().max(300).optional(),
              seriesNames: z.array(z.string().max(120)).max(24).optional(),
              shapeText: z.string().max(1000).optional(),
              equationSource: z.string().max(1000).optional(),
              caption: z.string().max(1000).optional(),
            })
            .optional(),
        }),
      )
      .mutation(({ input }) =>
        generateAltDescription(
          omitUndefined({
            ...input,
            context: input.context ? omitUndefined(input.context) : undefined,
          }),
        ),
      ),
    fixTableHeader: protectedProcedure
      .input(
        z.object({
          doc: z.unknown(),
          path: z.array(z.number().int().min(0).max(100000)).max(32),
        }),
      )
      .mutation(({ input }) => ({ doc: designateTableHeader(input.doc, input.path) })),
    captions: protectedProcedure
      .input(
        z.object({
          webvtt: z.string().max(1_000_000),
          durationSeconds: z.number().positive().max(86400).optional(),
        }),
      )
      .mutation(({ input }) => validateCaptions(input.webvtt, input.durationSeconds)),
    announce: protectedProcedure.input(z.object({ event: z.unknown() })).mutation(({ input }) => ({
      announcement: announcementFor(input.event as Parameters<typeof announcementFor>[0]),
    })),
  }),
};
