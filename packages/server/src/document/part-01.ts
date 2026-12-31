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
import {
  alignRects,
  arrangeCatalogue,
  arrangeCssStyle,
  arrangeTypst,
  collectDocumentObjects,
  distributeRects,
  groupObjects,
  moveZOrder,
  normalizeObjectArrange,
} from '@dockflow/client/lib/document/arrange';
import {
  BUILTIN_PENS,
  DRAWING_WRAPS,
  drawingSvg,
  drawingToInkMl,
  ERASER_MODES,
  INK_EFFECTS,
  normalizeDocumentDrawing,
  PEN_KINDS,
  parseInkMl,
} from '@dockflow/client/lib/document/draw';
import {
  applyMathAutoCorrect,
  convertEquationFormat,
  equationsCatalogue,
  equationToMathMl,
  equationToNormalText,
  equationToOmml,
  latexToEquation,
  mathMlToEquation,
  normalizeEquationOptions,
  normalTextToEquation,
  numberEquations,
  ommlToEquation,
  validateEquation,
} from '@dockflow/client/lib/document/equations';
import {
  collectFields,
  evaluateField,
  fieldCatalogue,
  parseFieldInstruction,
  updateAllFields,
} from '@dockflow/client/lib/document/fields';
import {
  hyphenationCandidates,
  layoutCatalogue,
  layoutTypst,
  resolveLayout,
} from '@dockflow/client/lib/document/layout';
import {
  addressBlock,
  ENVELOPES,
  greetingLine,
  LABELS,
  labelSheet,
  mailingsCatalogue,
  matchFields,
  normalizeRecipientTable,
  parseRecipientText,
  runMerge,
  validateRecipients,
} from '@dockflow/client/lib/document/mailings';
import {
  applyCommentOp,
  canEdit,
  combineRevisions,
  compareDocuments,
  normalizeComment,
  normalizeProtect,
  normalizeRevision,
  reviewCatalogue,
  reviewingSummary,
  thesaurusLookup,
  wordCountStats,
} from '@dockflow/client/lib/document/review';
import {
  browseTargets,
  immersiveTransform,
  navigationSearch,
  normalizeViewSettings,
  outlineEntries,
  pageEstimates,
  statusStats,
  viewCatalogue,
  visibleOutline,
  zoomFitPercent,
} from '@dockflow/client/lib/document/view';
import { omitUndefined } from '@dockflow/lib/omit-undefined';
import { canEditRestricted } from '@dockflow/plugin-document/functions/can-edit-restricted';
import { dictationLanguages } from '@dockflow/plugin-document/functions/dictation-languages';
import { editableRangesFor } from '@dockflow/plugin-document/functions/editable-ranges-for';
import { checkMerge, findInPreview } from '@dockflow/plugin-document/functions/mailings-check';
import {
  type CreateMergeLinkInput,
  createMergeDataSourceLink,
  dataSourceLinkCatalogue,
  normalizeMergeDataSourceLink,
  relinkMergeDataSource,
  removeMergeData,
  reopenMergeDocument,
} from '@dockflow/plugin-document/functions/mailings-data-source';
import {
  docxFieldMarkersToTemplate,
  extractMailMergeFieldsFromDocumentXml,
  mailMergeFieldToFldSimpleXml,
  mailMergeFieldToTemplate,
  templateToDocxFieldMarkers,
  templateToMailMergeFields,
} from '@dockflow/plugin-document/functions/mailings-docx-fields';
import {
  EDIT_FILTER_OPERATORS,
  editRecipients,
} from '@dockflow/plugin-document/functions/mailings-edit';
import {
  addEnvelopeSection,
  envelopePlan,
  envelopesLabelsCatalogue,
  labelsDocumentPlan,
} from '@dockflow/plugin-document/functions/mailings-envelopes-labels';
import {
  EMAIL_MERGE_FORMATS,
  finishMergeCatalogue,
  planFinishMergeEmail,
  planFinishMergePrint,
  type RecordRangeSelection,
} from '@dockflow/plugin-document/functions/mailings-finish';
import { renderLabelSheet } from '@dockflow/plugin-document/functions/mailings-labels';
import {
  listMailingRules,
  runMailingRules,
} from '@dockflow/plugin-document/functions/mailings-rules';
import { updateLabels } from '@dockflow/plugin-document/functions/mailings-update-labels';
import { normalizeRestrictEditing } from '@dockflow/plugin-document/functions/normalize-restrict-editing';
import { parseDictation } from '@dockflow/plugin-document/functions/parse-dictation';
import { analyzeProofing } from '@dockflow/plugin-document/functions/proofing';
import { recognizeMath } from '@dockflow/plugin-document/functions/recognize-math';
import { recognizeText } from '@dockflow/plugin-document/functions/recognize-text';
import { restrictEditingSummary } from '@dockflow/plugin-document/functions/restrict-editing-summary';
import { validateRestrictEditing } from '@dockflow/plugin-document/functions/validate-restrict-editing';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { protectedProcedure, t } from '../procedure';
import { pdfProcedures, stylesProcedures, typstProcedures } from './shared';

type MailingsSelection =
  | { kind: 'all' }
  | { kind: 'current'; index: number }
  | { kind: 'range'; from: number; to: number }
  | undefined;

/** Procedure selection (record index / 1-based range) → engine range. */
function mailingsRange(
  selection: MailingsSelection,
  table: ReturnType<typeof normalizeRecipientTable>,
): RecordRangeSelection {
  if (!selection || selection.kind === 'all') return { mode: 'all' };
  if (selection.kind === 'range')
    return { mode: 'from-to', from: selection.from, to: selection.to };
  const included = table.records.map((_, i) => i).filter((i) => table.included[i]);
  return { mode: 'current', position: included.indexOf(selection.index) + 1 };
}

const escapeXmlText = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Template → document.xml runs: text runs plus w:fldSimple fields. */
function templateToDocxXml(template: string, record?: Record<string, string>) {
  const { fields, nonFieldPlaceholders } = templateToMailMergeFields(template);
  let xml = '';
  let cursor = 0;
  for (const entry of fields) {
    const text = template.slice(cursor, entry.index);
    if (text) xml += `<w:r><w:t xml:space="preserve">${escapeXmlText(text)}</w:t></w:r>`;
    const display =
      entry.field.kind === 'mergefield' && record
        ? (record[entry.field.name] ?? mailMergeFieldToTemplate(entry.field))
        : mailMergeFieldToTemplate(entry.field);
    xml += mailMergeFieldToFldSimpleXml(entry.field, display);
    cursor = entry.index + entry.placeholder.length;
  }
  const tail = template.slice(cursor);
  if (tail) xml += `<w:r><w:t xml:space="preserve">${escapeXmlText(tail)}</w:t></w:r>`;
  return { xml, fields: fields.map((entry) => entry.field), nonFieldPlaceholders };
}

export const documentProceduresPart01 = {
  pdf: pdfProcedures,
  typst: typstProcedures,
  styles: stylesProcedures,
  /** Editor proofing (.agents/requirements/document-dictate-editor.md), server-side. */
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
  /** Mailings §8 (.agents/requirements/document-mailings.md), server-side merge. */
  mailings: t.router({
    catalogue: protectedProcedure.query(() => mailingsCatalogue()),
    docxFieldCatalogue: protectedProcedure.query(() => ({
      fieldKinds: ['mergefield', 'addressblock', 'greetingline'],
      instructions: ['MERGEFIELD', 'ADDRESSBLOCK', 'GREETINGLINE'],
      finish: finishMergeCatalogue(),
    })),
    templateToDocx: protectedProcedure
      .input(
        z.object({
          template: z.string().max(2_000_000),
          record: z.record(z.string(), z.string()).optional(),
        }),
      )
      .mutation(({ input }) => templateToDocxXml(input.template, input.record)),
    docxToTemplate: protectedProcedure
      .input(z.object({ xml: z.string().max(2_000_000) }))
      .mutation(({ input }) => {
        const extracted = extractMailMergeFieldsFromDocumentXml(input.xml);
        return {
          ...extracted,
          templateFields: extracted.fields.map((entry) => mailMergeFieldToTemplate(entry.field)),
        };
      }),
    docxRoundTrip: protectedProcedure
      .input(
        z.object({
          template: z.string().max(2_000_000),
          record: z.record(z.string(), z.string()).optional(),
        }),
      )
      .mutation(({ input }) => {
        const markers = templateToDocxFieldMarkers(input.template);
        const back = docxFieldMarkersToTemplate(markers.text);
        return {
          xml: templateToDocxXml(input.template, input.record).xml,
          template: back.text,
          fields: back.fields,
          nonFieldPlaceholders: markers.nonFieldPlaceholders,
          refused: back.refused,
          preserved: back.text === input.template,
        };
      }),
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
      .mutation(({ input }) =>
        listMailingRules(input.template)
          .filter((rule) => rule.kind === 'ask' || rule.kind === 'fill-in')
          .map((rule) => ({
            kind: rule.kind,
            bookmark: rule.bookmark ?? null,
            prompt: rule.prompt ?? '',
            defaultValue: rule.defaultValue ?? null,
            once: rule.once ?? rule.kind === 'ask',
          })),
      ),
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
      .mutation(({ input }) => {
        const fillInQueues = new Map<string, string[]>(
          Object.entries(input.fillIns ?? {}).map(([prompt, value]) => [
            prompt,
            Array.isArray(value) ? [...value] : [value],
          ]),
        );
        return runMailingRules(input.template, normalizeRecipientTable(input.table), {
          answers: (prompt, bookmark) => {
            const queue = fillInQueues.get(prompt);
            if (queue && queue.length > 0) return queue.shift();
            return (bookmark ? input.answers?.[bookmark] : undefined) ?? input.answers?.[prompt];
          },
        });
      }),
    checkErrors: protectedProcedure
      .input(z.object({ template: z.string().max(2_000_000), table: z.unknown() }))
      .mutation(({ input }) => checkMerge(input.template, normalizeRecipientTable(input.table))),
    findRecipient: protectedProcedure
      .input(
        z.object({
          table: z.unknown(),
          query: z.string().max(500),
          from: z.number().int().min(-1).max(4999).optional(),
          direction: z.enum(['next', 'previous']).optional(),
        }),
      )
      .mutation(({ input }) => {
        const table = normalizeRecipientTable(input.table);
        const mapping = matchFields(table.fields);
        const documents = table.records
          .map((record, index) => ({
            index,
            text: `${addressBlock(record, mapping, { country: true })}\n${greetingLine(record, mapping)}`,
          }))
          .filter((_, index) => table.included[index]);
        if (input.direction === 'previous') {
          const reversed = [...documents].reverse();
          const startAfter =
            input.from === undefined || input.from < 0
              ? -1
              : reversed.findIndex((doc) => doc.index === input.from);
          const hit = findInPreview(reversed, input.query, startAfter);
          return hit ? { position: documents.length - 1 - hit.position, index: hit.index } : null;
        }
        const startAfter =
          input.from === undefined || input.from < 0
            ? -1
            : documents.findIndex((doc) => doc.index === input.from);
        return findInPreview(documents, input.query, startAfter);
      }),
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
        const result = updateLabels(
          input.grid,
          omitUndefined({
            source: input.source
              ? { row: input.source.row - 1, column: input.source.column - 1 }
              : undefined,
            nextRecordMarker: input.marker === 'braces' ? '{{NextRecord}}' : '«Next Record»',
          }),
        );
        return {
          ...result,
          rendered:
            input.table === undefined
              ? null
              : renderLabelSheet(result.grid, normalizeRecipientTable(input.table)),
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
          format: z.enum(EMAIL_MERGE_FORMATS).optional(),
          attachmentName: z.string().max(200).optional(),
        }),
      )
      .mutation(({ input }) => {
        const table = normalizeRecipientTable(input.table);
        const range = mailingsRange(input.selection, table);
        if (input.mode === 'print')
          return planFinishMergePrint(
            input.template,
            table,
            omitUndefined({ range, copies: input.copies }),
          );
        if (input.mode === 'email')
          return {
            ...planFinishMergeEmail(
              input.template,
              table,
              omitUndefined({
                range,
                toField: input.toField,
                subject: input.subject,
                format: input.format,
              }),
            ),
            attachmentName: input.attachmentName ?? null,
          };
        const plan = planFinishMergePrint(input.template, table, { range, copies: 1 });
        const separator =
          input.sectionBreak === 'continuous'
            ? '\n'
            : input.sectionBreak === 'none'
              ? ''
              : '\n\f\n';
        return {
          ok: plan.ok,
          documents: plan.jobs.map((job) => ({ index: job.index, text: job.text })),
          text: plan.jobs.map((job) => job.text).join(separator),
          skipped: plan.skipped,
          issues: plan.issues,
          sectionBreak: input.sectionBreak ?? 'next-page',
        };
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
        editRecipients(
          normalizeRecipientTable(input.table),
          omitUndefined({
            conditions: input.conditions?.map((condition) => omitUndefined(condition)),
            sort: input.sort?.map((key) => omitUndefined(key)),
            excludeDuplicates: input.excludeDuplicates,
          }),
        ),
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
        decision: reopenMergeDocument(
          input.link,
          omitUndefined({
            sourceAvailable: input.sourceAvailable,
            currentTable:
              input.currentTable === undefined
                ? undefined
                : normalizeRecipientTable(input.currentTable),
          }),
        ),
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
        relinkMergeDataSource(
          input.link,
          omitUndefined({
            sourceKind: input.sourceKind,
            fileName: input.fileName,
            table: normalizeRecipientTable(input.table),
          }),
        ),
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
  /** Draw tab ink (.agents/requirements/document-draw.md); recognition server-side. */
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
  /** Layout tab (.agents/requirements/document-layout.md); pure computation. */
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
  /** Layout > Arrange (.agents/requirements/document-arrange.md); pure computation. */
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
  /** Review tab (.agents/requirements/document-review.md); pure computation. */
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
  /** View tab (.agents/requirements/document-view.md); pure computation. */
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
  /** Fields (.agents/requirements/document-fields.md); pure computation. */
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
  /** Equations §16 (.agents/requirements/document-equations.md); auto-MCP. */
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
  /** Accessibility §17 (.agents/requirements/document-accessibility.md); auto-MCP. */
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
