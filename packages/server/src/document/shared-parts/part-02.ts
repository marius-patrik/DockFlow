import { analyseReferences } from '@dockflow/client/lib/document/analyse-references';
import { applySubdocumentOp } from '@dockflow/client/lib/document/apply-subdocument-op';
import { bibliographyEntries } from '@dockflow/client/lib/document/bibliography-entries';
import { collectSections } from '@dockflow/client/lib/document/collect-sections';
import { concordanceMarks } from '@dockflow/client/lib/document/concordance-marks';
import { convertNotes } from '@dockflow/client/lib/document/convert-notes';
import { deleteSectionBreak } from '@dockflow/client/lib/document/delete-section-break';
import {
  AUTO_CAPTION_OBJECT_TYPES,
  applyAutoCaptions,
  DEFAULT_AUTO_CAPTION_SETTINGS,
} from '@dockflow/client/lib/document/auto-caption';
import {
  applyCitationEdit,
  collectCitationInstances,
  convertCitationToStaticText,
} from '@dockflow/client/lib/document/citation-edit';
import {
  BACKGROUND_PATTERNS,
  BACKGROUND_TEXTURES,
  BORDER_ART,
  COLOUR_SETS,
  DOCUMENT_THEMES,
  designCssVariables,
  designStyleOverrides,
  designTypst,
  EFFECTS_SETS,
  FONT_PAIRS,
  normalizeDocumentDesign,
  parseThmxXml,
  SPACING_SETS,
  STYLE_SETS,
  themeToThmxXml,
  WATERMARK_GALLERY,
} from '@dockflow/client/lib/document/design';
import { extractPrintStyles } from '@dockflow/client/lib/document/extract-print-styles';
import { formatCitation } from '@dockflow/client/lib/document/format-citation';
import { insertSectionBreak } from '@dockflow/client/lib/document/insert-section-break';
import { normalizeNoteOptions } from '@dockflow/client/lib/document/normalize-note-options';
import { normalizePrintSettings } from '@dockflow/client/lib/document/normalize-print-settings';
import { normalizeSectionProperties } from '@dockflow/client/lib/document/normalize-section-properties';
import { normalizeSource } from '@dockflow/client/lib/document/normalize-source';
import { normalizeSubdocuments } from '@dockflow/client/lib/document/normalize-subdocuments';
import { normalizeTocOptions } from '@dockflow/client/lib/document/normalize-toc-options';
import { parsePageRange } from '@dockflow/client/lib/document/parse-page-range';
import { parseSectPrXml } from '@dockflow/client/lib/document/parse-sect-pr-xml';
import { patchSectionProperties } from '@dockflow/client/lib/document/patch-section-properties';
import { planPrintJob } from '@dockflow/client/lib/document/plan-print-job';
import { prepareDocForPrint } from '@dockflow/client/lib/document/prepare-doc-for-print';
import { previewModel } from '@dockflow/client/lib/document/preview-model';
import { printRenderManifest } from '@dockflow/client/lib/document/print-render-manifest';
import { printToPdfOptions } from '@dockflow/client/lib/document/print-to-pdf-options';
import { printWhatContent } from '@dockflow/client/lib/document/print-what-content';
import { printingCatalogue } from '@dockflow/client/lib/document/printing-catalogue';
import {
  AUTHORITY_CATEGORIES,
  CAPTION_LABELS,
  CITATION_STYLES,
  SOURCE_TYPES,
  TOC_GALLERY,
  TOC_STYLES,
} from '@dockflow/client/lib/document/references';
import { resolvePageNumbering } from '@dockflow/client/lib/document/resolve-page-numbering';
import { sectPrXml } from '@dockflow/client/lib/document/sect-pr-xml';
import { sectionTypstClause } from '@dockflow/client/lib/document/section-typst-clause';
import { SECTION_CATALOGUE, type SubdocumentOp } from '@dockflow/client/lib/document/sections';
import { setLinkToPrevious } from '@dockflow/client/lib/document/set-link-to-previous';
import { setSectionStartType } from '@dockflow/client/lib/document/set-section-start-type';
import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { protectedProcedure, t } from '../../procedure';
import { asTiptapNode, designInput, pageSetupFrom } from './part-01';

export const sectionsProcedures = t.router({
  catalogue: protectedProcedure.query(() => SECTION_CATALOGUE),
  collect: protectedProcedure
    .input(z.object({ doc: z.unknown(), pageSetup: z.unknown().optional() }))
    .query(({ input }) => {
      const setup = pageSetupFrom(input.pageSetup);
      const sections = collectSections(input.doc, setup);
      return {
        sections,
        typst: sections.map((section) => sectionTypstClause(section)),
        sectPr: sections.map((section) => sectPrXml(section)),
      };
    }),
  applyOp: protectedProcedure
    .input(
      z.object({
        doc: z.unknown(),
        pageSetup: z.unknown().optional(),
        op: z.enum(['insert', 'delete', 'start-type', 'link', 'patch']),
        breakIndex: z.number().int().min(0).max(1000).optional(),
        atBlock: z.number().int().min(0).max(100000).optional(),
        startType: z.enum(['next-page', 'continuous', 'even-page', 'odd-page']).optional(),
        linked: z.boolean().optional(),
        properties: z.unknown().optional(),
      }),
    )
    .mutation(({ input }) => {
      const setup = pageSetupFrom(input.pageSetup);
      const breakIndex = input.breakIndex ?? 0;
      const doc =
        input.op === 'insert'
          ? insertSectionBreak(
              input.doc,
              input.atBlock ?? 0,
              input.startType ?? 'next-page',
              normalizeSectionProperties(input.properties),
            )
          : input.op === 'delete'
            ? deleteSectionBreak(input.doc, breakIndex)
            : input.op === 'start-type'
              ? setSectionStartType(input.doc, breakIndex, input.startType ?? 'next-page')
              : input.op === 'link'
                ? setLinkToPrevious(input.doc, setup, breakIndex, input.linked ?? true)
                : patchSectionProperties(
                    input.doc,
                    breakIndex,
                    normalizeSectionProperties(input.properties),
                  );
      return { doc, sections: collectSections(doc, setup) };
    }),
  numbering: protectedProcedure
    .input(
      z.object({
        doc: z.unknown(),
        pageSetup: z.unknown().optional(),
        pagesPerSection: z.array(z.number().int().min(0).max(100000)).max(1000),
      }),
    )
    .query(({ input }) => {
      const setup = pageSetupFrom(input.pageSetup);
      return resolvePageNumbering(collectSections(input.doc, setup), input.pagesPerSection);
    }),
  sectPr: protectedProcedure
    .input(z.object({ xml: z.string().max(20000) }))
    .query(({ input }) => parseSectPrXml(input.xml)),
  balanceColumns: protectedProcedure
    .input(
      z.object({
        doc: z.unknown(),
        pageSetup: z.unknown().optional(),
        blockHeights: z
          .array(
            z.union([
              z.number(),
              z.object({
                height: z.number().optional(),
                lines: z.number().optional(),
                columnBreakBefore: z.boolean().optional(),
                keepWithNext: z.boolean().optional(),
              }),
            ]),
          )
          .max(500)
          .optional(),
        columnCapacity: z.number().positive().max(100000).optional(),
      }),
    )
    .query(({ input }) => ({
      sections: planSectionColumns(
        input.doc,
        pageSetupFrom(input.pageSetup),
        input.blockHeights ?? [],
        input.columnCapacity,
      ),
    })),
  subdocuments: protectedProcedure
    .input(
      z.object({
        list: z.unknown(),
        op: z.object({
          kind: z.enum([
            'insert',
            'expand',
            'collapse',
            'lock',
            'unlock',
            'remove',
            'merge',
            'split',
            'relink',
          ]),
          id: z.string().max(64).optional(),
          ids: z.array(z.string().max(64)).max(200).optional(),
          path: z.string().max(500).optional(),
          paths: z.array(z.string().max(500)).max(50).optional(),
          title: z.string().max(200).optional(),
          at: z.number().int().min(0).max(1000).optional(),
        }),
      }),
    )
    .mutation(({ input }) => {
      const raw = input.op;
      let op: SubdocumentOp;
      switch (raw.kind) {
        case 'insert':
          if (!raw.path) throw new TRPCError({ code: 'BAD_REQUEST', message: 'path is required' });
          op = omitUndefined({
            kind: 'insert' as const,
            path: raw.path,
            title: raw.title,
            at: raw.at,
          });
          break;
        case 'expand':
        case 'collapse':
        case 'lock':
        case 'unlock':
        case 'remove':
          if (!raw.id) throw new TRPCError({ code: 'BAD_REQUEST', message: 'id is required' });
          op = { kind: raw.kind, id: raw.id };
          break;
        case 'merge':
          if (!raw.ids?.length)
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'ids are required' });
          op = { kind: 'merge', ids: raw.ids };
          break;
        case 'split':
          if (!raw.id || !raw.paths?.length)
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'id and paths are required' });
          op = { kind: 'split', id: raw.id, paths: raw.paths };
          break;
        case 'relink':
          if (!raw.id || !raw.path)
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'id and path are required' });
          op = { kind: 'relink', id: raw.id, path: raw.path };
          break;
      }
      return {
        subdocuments: applySubdocumentOp(normalizeSubdocuments(input.list), op),
      };
    }),
});

export const printSectionInput = z.object({
  startPage: z.number().int().min(1).max(100000),
  pageCount: z.number().int().min(1).max(100000),
});

export const printingProcedures = t.router({
  catalogue: protectedProcedure.query(() => printingCatalogue()),
  plan: protectedProcedure
    .input(
      z.object({
        settings: z.unknown().optional(),
        pageCount: z.number().int().min(1).max(100000),
        currentPage: z.number().int().min(1).max(100000).optional(),
        sections: z.array(printSectionInput).max(1000).optional(),
        zoomPercent: z.number().min(10).max(400).optional(),
      }),
    )
    .query(({ input }) => {
      const info = omitUndefined({
        pageCount: input.pageCount,
        currentPage: input.currentPage,
        sections: input.sections,
      });
      const plan = planPrintJob(input.settings, info);
      return {
        plan,
        preview: previewModel(plan, input.zoomPercent ?? 100),
        manifest: printRenderManifest(plan),
        pdfOptions: printToPdfOptions(input.settings, info),
        settings: normalizePrintSettings(input.settings),
      };
    }),
  parseRange: protectedProcedure
    .input(
      z.object({
        spec: z.string().max(500),
        pageCount: z.number().int().min(1).max(100000),
        sections: z.array(printSectionInput).max(1000).optional(),
      }),
    )
    .query(({ input }) => parsePageRange(input.spec, input.pageCount, input.sections ?? [])),
  prepare: protectedProcedure
    .input(z.object({ doc: z.unknown(), settings: z.unknown().optional() }))
    .mutation(({ input }) => prepareDocForPrint(input.doc, input.settings)),
  printWhat: protectedProcedure
    .input(
      z.object({
        what: z.enum([
          'document',
          'properties',
          'tracked-changes',
          'styles',
          'autotext',
          'key-assignments',
        ]),
        doc: z.unknown().optional(),
        data: z.unknown().optional(),
      }),
    )
    .query(({ input }) => {
      const data = (input.data ?? {}) as NonNullable<Parameters<typeof printWhatContent>[1]>;
      if (input.what === 'styles' && input.doc !== undefined && !data.styles) {
        data.styles = extractPrintStyles(input.doc);
      }
      return printWhatContent(input.what, data);
    }),
});

export const referencesProcedures = t.router({
  catalogue: protectedProcedure.query(() => ({
    tocStyles: TOC_STYLES,
    tocGallery: TOC_GALLERY,
    citationStyles: CITATION_STYLES,
    sourceTypes: SOURCE_TYPES,
    captionLabels: CAPTION_LABELS,
    autoCaptionObjectTypes: AUTO_CAPTION_OBJECT_TYPES,
    autoCaptionDefaults: DEFAULT_AUTO_CAPTION_SETTINGS,
    authorityCategories: AUTHORITY_CATEGORIES,
  })),
  autoCaption: protectedProcedure
    .input(z.object({ doc: z.unknown(), settings: z.unknown().optional() }))
    .mutation(({ input }) => applyAutoCaptions(asTiptapNode(input.doc), input.settings)),
  analyse: protectedProcedure
    .input(
      z.object({
        doc: z.unknown(),
        tocOptions: z.unknown().optional(),
        noteOptions: z.unknown().optional(),
      }),
    )
    .query(({ input }) =>
      analyseReferences(
        asTiptapNode(input.doc),
        normalizeTocOptions(input.tocOptions),
        normalizeNoteOptions(input.noteOptions),
      ),
    ),
  formatCitation: protectedProcedure
    .input(
      z.object({
        source: z.unknown(),
        style: z.enum(CITATION_STYLES),
        pages: z.string().max(100).optional(),
      }),
    )
    .query(({ input }) => ({
      citation: formatCitation(
        normalizeSource(input.source),
        input.style,
        omitUndefined({ pages: input.pages }),
      ),
    })),
  bibliography: protectedProcedure
    .input(z.object({ doc: z.unknown(), style: z.enum(CITATION_STYLES) }))
    .mutation(({ input }) => ({
      entries: bibliographyEntries(asTiptapNode(input.doc), input.style),
    })),
  convertNotes: protectedProcedure
    .input(
      z.object({
        doc: z.unknown(),
        to: z.enum(['footnote', 'endnote']),
        ids: z.array(z.string().max(100)).max(1000).optional(),
      }),
    )
    .mutation(({ input }) => convertNotes(asTiptapNode(input.doc), input.to, input.ids)),
  /** Edit Citation + Convert to Static Text (§7); pure, auto-MCP. */
  citationEdit: protectedProcedure
    .input(
      z.object({
        doc: z.unknown(),
        selector: z.union([
          z.object({ index: z.number().int().min(0).max(100_000) }),
          z.object({
            sourceId: z.string().max(200),
            occurrence: z.number().int().min(0).max(100_000).optional(),
          }),
        ]),
        op: z.enum(['list', 'edit', 'convert-static']),
        patch: z
          .object({
            pages: z.string().max(100).nullable().optional(),
            suppressAuthor: z.boolean().optional(),
            suppressYear: z.boolean().optional(),
            suppressTitle: z.boolean().optional(),
            prefix: z.string().max(200).nullable().optional(),
            suffix: z.string().max(200).nullable().optional(),
          })
          .optional(),
      }),
    )
    .mutation(({ input }) => {
      const doc = asTiptapNode(input.doc);
      if (input.op === 'list') return { citations: collectCitationInstances(doc) };
      if (input.op === 'convert-static') {
        return convertCitationToStaticText(doc, omitUndefined(input.selector));
      }
      return applyCitationEdit(
        doc,
        omitUndefined(input.selector),
        omitUndefined(input.patch ?? {}),
      );
    }),
  concordance: protectedProcedure
    .input(z.object({ doc: z.unknown(), concordance: z.string().max(100000) }))
    .mutation(({ input }) => ({
      marks: concordanceMarks(asTiptapNode(input.doc), input.concordance),
    })),
});

export const designProcedures = t.router({
  catalogue: protectedProcedure.query(() => ({
    themes: DOCUMENT_THEMES,
    colourSets: COLOUR_SETS,
    fontPairs: FONT_PAIRS,
    effects: EFFECTS_SETS,
    styleSets: STYLE_SETS,
    spacingSets: SPACING_SETS,
    watermarks: WATERMARK_GALLERY,
    borderArt: BORDER_ART,
    patterns: BACKGROUND_PATTERNS,
    textures: BACKGROUND_TEXTURES,
  })),
  design: protectedProcedure.input(z.object({ design: z.unknown() })).mutation(({ input }) => {
    if (JSON.stringify(input.design ?? null).length > 4_500_000) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: 'Design is too large.' });
    }
    const design = normalizeDocumentDesign(input.design);
    return {
      design,
      styleOverrides: designStyleOverrides(design),
      cssVariables: designCssVariables(design),
      typst: designTypst(design, (text) => text),
    };
  }),
  themeFile: protectedProcedure
    .input(
      z.object({
        xml: z.string().max(500_000).optional(),
        design: designInput.optional(),
      }),
    )
    .mutation(({ input }) => {
      if (input.xml) {
        const design = parseThmxXml(input.xml);
        if (!design) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'No OOXML theme scheme found in that file.',
          });
        }
        return { design, xml: themeToThmxXml(design) };
      }
      const design = normalizeDocumentDesign(input.design);
      return { design, xml: themeToThmxXml(design) };
    }),
});
