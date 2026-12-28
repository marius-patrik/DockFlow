import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { TRPCError } from '@trpc/server';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { documentStates } from '../db/document-schema';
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
} from '../lib/document/accessibility';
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
} from '../lib/document/arrange';
import {
  CHART_CATEGORIES,
  CHART_COLOUR_SCHEMES,
  CHART_QUICK_LAYOUTS,
  CHART_STYLES,
  CHART_TYPES,
  chartDataToText,
  chartToText,
  normalizeChart,
  parseChartDataText,
} from '../lib/document/chart';
import { chartSvg } from '../lib/document/chart-svg';
import {
  applyXmlMapping,
  canEditContentControl,
  canEditLegacyFormField,
  collectContentControls,
  contentControlCatalogue,
  normalizeContentControl,
  validateContentControl,
} from '../lib/document/content-controls';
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
} from '../lib/document/design';
import { dictationLanguages, parseDictation } from '../lib/document/dictation';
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
} from '../lib/document/draw';
import { recognizeMath, recognizeText } from '../lib/document/draw-recognition';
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
} from '../lib/document/equations';
import {
  collectFields,
  evaluateField,
  fieldCatalogue,
  parseFieldInstruction,
  updateAllFields,
} from '../lib/document/fields';
import {
  FOOTER_GALLERY,
  HEADER_GALLERY,
  headerFooterTypst,
  normalizeHeaderFooter,
  PAGE_NUMBER_GALLERY,
  resolveHeaderFooter,
} from '../lib/document/header-footer';
import {
  buildCoverPage,
  COVER_TEMPLATES,
  normalizeCoverProperties,
} from '../lib/document/insert-pages';
import {
  buildEmptyTable,
  buildQuickTable,
  buildTableBlock,
  normalizeInsertTableSpec,
  QUICK_TABLES,
  tableBlockToText,
  textToTableRows,
} from '../lib/document/insert-tables';
import {
  BUILDING_BLOCK_CATEGORIES,
  BUILDING_BLOCKS,
  DATE_TIME_FORMATS,
  DOCUMENT_PROPERTIES,
  deleteBuildingBlock,
  FIELD_TYPES,
  flowLinkedText,
  formatDateTime,
  HORIZONTAL_LINE_STYLES,
  normalizeBuildingBlock,
  normalizeTextObject,
  OBJECT_TYPES,
  resolveBuildingBlock,
  searchBuildingBlocks,
  TEXT_BOX_GALLERY,
  textObjectSvg,
  textObjectToText,
  upsertBuildingBlock,
  WORDART_GALLERY,
  WORDART_TRANSFORMS,
} from '../lib/document/insert-text';
import {
  hyphenationCandidates,
  layoutCatalogue,
  layoutTypst,
  resolveLayout,
} from '../lib/document/layout';
import {
  CROSS_REFERENCE_MODES,
  collectCrossReferenceTargets,
  crossReferenceDisplay,
  HYPERLINK_KINDS,
  normalizeHyperlink,
  sortBookmarks,
  suggestBookmarkName,
  validateBookmarkName,
} from '../lib/document/links';
import {
  abstractNumXml,
  applyNumberingValue,
  BUILTIN_LIST_STYLES,
  levelMarker,
  MULTILEVEL_GALLERY,
  normalizeMultilevel,
  outlineNumber,
  parseAbstractNumXml,
  promoteDemote,
  removeListStyle,
  upsertListStyle,
} from '../lib/document/lists';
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
} from '../lib/document/mailings';
import { normalizePictureFormat, PICTURE_FORMATS } from '../lib/document/picture-format';
import {
  analyseReferences,
  AUTHORITY_CATEGORIES,
  bibliographyEntries,
  CAPTION_LABELS,
  CITATION_STYLES,
  concordanceMarks,
  convertNotes,
  formatCitation,
  normalizeNoteOptions,
  normalizeSource,
  normalizeTocOptions,
  SOURCE_TYPES,
  TOC_GALLERY,
  TOC_STYLES,
} from '../lib/document/references';
import {
  extractPrintStyles,
  normalizePrintSettings,
  parsePageRange,
  planPrintJob,
  prepareDocForPrint,
  previewModel,
  printingCatalogue,
  printRenderManifest,
  printToPdfOptions,
  printWhatContent,
} from '../lib/document/printing';
import { analyzeProofing } from '../lib/document/proofing';
import {
  AUTHORITY_CATEGORIES,
  analyseReferences,
  bibliographyEntries,
  CAPTION_LABELS,
  CITATION_STYLES,
  concordanceMarks,
  convertNotes,
  formatCitation,
  normalizeNoteOptions,
  normalizeSource,
  normalizeTocOptions,
  SOURCE_TYPES,
  TOC_GALLERY,
  TOC_STYLES,
} from '../lib/document/references';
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
} from '../lib/document/review';
import {
  applySubdocumentOp,
  collectSections,
  deleteSectionBreak,
  insertSectionBreak,
  normalizeSectionProperties,
  normalizeSubdocuments,
  parseSectPrXml,
  patchSectionProperties,
  resolvePageNumbering,
  SECTION_CATALOGUE,
  type SubdocumentOp,
  sectionTypstClause,
  sectPrXml,
  setLinkToPrevious,
  setSectionStartType,
} from '../lib/document/sections';
  normalizeProofingSession,
  reviewSessionCatalogue,
  runProofingCheck,
} from '../lib/document/review-session';
import {
  ICON_CATALOGUE,
  normalizeDocumentShape,
  SHAPE_CATALOGUE,
  SHAPE_CATEGORIES,
  SHAPE_STYLES,
  searchIcons,
  shapeSvg,
} from '../lib/document/shapes';
import {
  normalizeSmartArt,
  SMARTART_CATEGORIES,
  SMARTART_COLOUR_SCHEMES,
  SMARTART_LAYOUTS,
  SMARTART_STYLES,
  smartArtSvg,
  smartArtToShapes,
  smartArtToText,
} from '../lib/document/smartart';
import { applyStyleSet } from '../lib/document/style-sets/apply-style-set';
import { BUILTIN_STYLE_SETS } from '../lib/document/style-sets/builtin-style-sets';
import { clearDirectFormatting } from '../lib/document/style-sets/clear-direct-formatting';
import { clearStyleKeepingDirect } from '../lib/document/style-sets/clear-style-keeping-direct';
import { nextStyleId } from '../lib/document/style-sets/next-style-id';
import { normalizeStyleSets } from '../lib/document/style-sets/normalize-style-sets';
import { parseStylesXml } from '../lib/document/style-sets/parse-styles-xml';
import { resetToStyleSet } from '../lib/document/style-sets/reset-to-style-set';
import { resolveWithDirect } from '../lib/document/style-sets/resolve-with-direct';
import { saveAsStyleSet } from '../lib/document/style-sets/save-as-style-set';
import type { DocumentStyleSet } from '../lib/document/style-sets/style-set-types';
import { stylesXml } from '../lib/document/style-sets/styles-xml';
import { visibleStyles } from '../lib/document/style-sets/visible-styles';
import { withStyleSeparator } from '../lib/document/style-sets/with-style-separator';
import { DOCUMENT_STYLES, normalizeCustomStyles, styleCatalogue } from '../lib/document/styles';
import {
  EMOJI_CATEGORIES,
  EQUATION_GALLERY,
  equationPreview,
  equationTypst,
  normalizeEquation,
  recognizeInkEquation,
  SPECIAL_CHARACTERS,
  SYMBOL_FONTS,
  SYMBOL_SUBSETS,
  searchEmoji,
  searchSymbols,
} from '../lib/document/symbols';
import {
  autoFitColumnWidths,
  deleteCells,
  deleteColumns,
  deleteRows,
  distributeColumnWidths,
  evaluateTableFormula,
  insertCells,
  insertColumns,
  insertRows,
  mergeCells,
  normalizeGrid,
  normalizeTableProperties,
  resolveTableStyle,
  sortTable,
  splitCell,
  splitTableAtRow,
  TABLE_STYLES,
} from '../lib/document/tables';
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
} from '../lib/document/view';
import { DEFAULT_PAGE_SETUP, type PageSetup, type TiptapNode } from '../lib/document-types';
import { DEFAULT_PAGE_SETUP } from '../lib/document-types';
import { assertWriteBaseCurrent } from './assert-write-base-current';
import { jsonValueWithinBytes } from './bounded-json';
import { preparePicture } from './document-picture';
import {
  convertToPdf,
  DocumentToolError,
  isBinaryPandocFormat,
  PANDOC_FORMATS,
  pandocConvert,
  toolVersions,
  typstCompile,
} from './document-tools';
import { effectiveHost } from './hosts/effective-host';
import { remoteExists, remoteReadBytes, remoteWriteBytes } from './hosts/remote-source';
import {
  fillPdfForm,
  listPdfFormFields,
  mergePdfs,
  pdfPageCount,
  redactCover,
  redactRasterized,
  reorderPdfPages,
  rotatePdfPage,
  splitPdf,
} from './pdf-operations';
import { extractedTextToTiptap, extractPdfText } from './pdf-text-extraction';
import { hostProcedure, protectedProcedure, requireDb, t } from './procedure';
import { tiptapToTypst, typstToTiptap, withTypstPreamble } from './tiptap-typst';
import { assertWorkspacePathAllowed, resolveWorkspacePath } from './workspace-path';

/**
 * Document panel backend (replaces/merges the PDF tab; pdf annotations
 * stay in src/server/pdf.ts).
 *
 * - `state.*`: per-user document state CRUD (mode, Tiptap JSON, source
 *   text, page setup + comments) — autosave target alongside the
 *   workspace file.
 * - `convert`: pandoc conversion between markdown/html/latex/typst/
 *   docx/odt/plain, plus `to: 'pdf'` (pandoc -> typst -> typst compile).
 * - `compileTypst`: Typst source -> PDF bytes (live preview + export).
 * - `readFile` / `writeFile` / `upload`: workspace document files of any
 *   supported type (text inline, binary base64).
 *
 * - `pdf.*`: pdf-lib operations + pdf.js text extraction, server-side
 *   (src/server/pdf-operations.ts, src/server/pdf-text-extraction.ts).
 * - `typst.*`: Tiptap <-> Typst serialization, server-side
 *   (src/server/tiptap-typst.ts).
 * Contract: docs/plans/server-processing-phase-1.md.
 *
 * Path safety is the shared workspace-path guard: requested and
 * symlink-resolved targets are both checked (`.env*`, `.git`,
 * `.postgres-data`, escapes).
 * All procedures require a session.
 */

const MAX_FILE_BYTES = 64 * 1024 * 1024;
const MAX_UPLOAD_BASE64 = 48 * 1024 * 1024; // ~36 MB decoded
const MAX_STATE_BYTES = 4 * 1024 * 1024;

const DOCUMENT_EXTENSIONS = new Set([
  'docx',
  'md',
  'markdown',
  'typ',
  'tex',
  'pdf',
  'html',
  'htm',
  'txt',
  'odt',
]);
const BINARY_EXTENSIONS = new Set(['docx', 'odt', 'pdf']);

function extensionOf(rel: string): string {
  const base = path.posix.basename(rel);
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : '';
}

function assertDocumentPath(rel: string): string {
  const ext = extensionOf(rel);
  if (!DOCUMENT_EXTENSIONS.has(ext)) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: `Not a document file: ${rel}` });
  }
  return ext;
}

function toolError(error: unknown): TRPCError {
  if (error instanceof DocumentToolError) {
    return new TRPCError({
      code:
        error.code === 'missing'
          ? 'PRECONDITION_FAILED'
          : error.code === 'too-large'
            ? 'PAYLOAD_TOO_LARGE'
            : error.code === 'timeout'
              ? 'TIMEOUT'
              : 'BAD_REQUEST',
      message: error.message,
    });
  }
  return new TRPCError({
    code: 'INTERNAL_SERVER_ERROR',
    message: error instanceof Error ? error.message : 'Conversion failed',
  });
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

const headerFooterZonesInput = z.object({
  left: z.string().max(500),
  center: z.string().max(500),
  right: z.string().max(500),
});
const headerFooterVariantInput = z.object({
  header: headerFooterZonesInput,
  footer: headerFooterZonesInput,
});
const headerFooterInput = z.object({
  header: headerFooterZonesInput,
  footer: headerFooterZonesInput,
  differentFirstPage: z.boolean(),
  firstPage: headerFooterVariantInput,
  differentOddEven: z.boolean(),
  evenPage: headerFooterVariantInput,
  linkToPrevious: z.boolean(),
  pageNumber: z.object({
    enabled: z.boolean(),
    position: z.enum(['top', 'bottom', 'margin-left', 'margin-right']),
    alignment: z.enum(['left', 'center', 'right']),
    format: z.enum(['decimal', 'roman-lower', 'roman-upper', 'letter-lower', 'letter-upper']),
    startAt: z.number().int().min(1).max(9999).nullable(),
    chapter: z.boolean(),
    chapterSeparator: z.enum(['-', '.', ':', '–']),
  }),
});

const themeColourInput = z.string().regex(/^#[0-9a-f]{6}$/i);
const designInput = z.object({
  themeId: z.string().max(80),
  themeName: z.string().max(80),
  colours: z.object({
    text: themeColourInput,
    background: themeColourInput,
    accent1: themeColourInput,
    accent2: themeColourInput,
    accent3: themeColourInput,
    accent4: themeColourInput,
    accent5: themeColourInput,
    accent6: themeColourInput,
    hyperlink: themeColourInput,
    followedHyperlink: themeColourInput,
  }),
  fonts: z.object({ heading: z.string().max(100), body: z.string().max(100) }),
  effects: z.enum(['none', 'subtle', 'moderate', 'intense']),
  styleSet: z.string().max(40),
  spacing: z.string().max(40),
  defaults: z.object({
    fontFamily: z.string().max(100),
    fontSizePt: z.number().min(6).max(36),
    spaceAfterPt: z.number().min(0).max(72),
    lineSpacing: z.number().min(0.5).max(4),
  }),
  watermark: z.object({
    kind: z.enum(['none', 'text', 'picture']),
    text: z.string().max(100),
    fontFamily: z.string().max(100),
    sizePt: z.number().min(8).max(288),
    colour: themeColourInput,
    opacity: z.number().min(0.05).max(1),
    layout: z.enum(['diagonal', 'horizontal']),
    picture: z.string().max(2_000_000),
    scale: z.number().min(0.1).max(1),
    washout: z.boolean(),
  }),
  pageBackground: z.object({
    kind: z.enum(['none', 'fill', 'gradient', 'texture', 'pattern', 'picture']),
    colour: themeColourInput,
    colour2: themeColourInput,
    angle: z.number().min(0).max(360),
    pattern: z.string().max(40),
    picture: z.string().max(2_000_000),
  }),
  pageBorder: z.object({
    style: z.enum(['none', 'solid', 'double', 'dashed', 'dotted', 'art']),
    colour: themeColourInput,
    widthPt: z.number().min(0.25).max(12),
    art: z.enum(BORDER_ART),
    offsetPt: z.number().min(0).max(144),
    applyTo: z.enum(['all', 'first', 'section']),
  }),
  printBackground: z.boolean(),
});

const pageSetupInput = z.object({
  paper: z.enum(['a4', 'us-letter', 'a5', 'a3']),
  marginCm: z.number().min(0).max(10),
  fontFamily: z.string().max(100),
  fontSizePt: z.number().min(6).max(36),
  header: z.string().max(500),
  footer: z.string().max(500),
  pageNumbers: z.boolean(),
  headerFooter: headerFooterInput.optional(),
  design: designInput.optional(),
});

const commentInput = z.object({
  id: z.string().max(64),
  quote: z.string().max(2000),
  text: z.string().max(10_000),
  author: z.string().max(200),
  createdAt: z.string().max(64),
  resolved: z.boolean(),
});

const stateInput = z.object({
  mode: z.enum(['wysiwyg', 'typst', 'latex', 'markdown', 'pdf']),
  doc: jsonValueWithinBytes(MAX_STATE_BYTES).nullable(),
  source: z.string().max(2_000_000).nullable(),
  pageSetup: pageSetupInput,
  comments: z.array(commentInput).max(1000),
  styles: z.array(z.unknown()).max(200).optional().default([]),
  styleSets: z.array(z.unknown()).max(50).optional().default([]),
  activeStyleSetId: z.string().max(80).nullable().optional().default(null),
  title: z.string().max(500),
  updatedAt: z.string().max(64),
});

function rowToState(row: typeof documentStates.$inferSelect) {
  const settings = (row.settings ?? {}) as {
    pageSetup?: z.infer<typeof pageSetupInput> | undefined;
    comments?: z.infer<typeof commentInput>[] | undefined;
    styles?: unknown | undefined;
    styleSets?: unknown | undefined;
    activeStyleSetId?: unknown | undefined;
  };
  return {
    mode: row.mode as z.infer<typeof stateInput>['mode'],
    doc: row.content ?? null,
    source: row.sourceText,
    pageSetup: settings.pageSetup ?? {
      paper: 'a4' as const,
      marginCm: 2.5,
      fontFamily: 'DejaVu Serif',
      fontSizePt: 11,
      header: '',
      footer: '',
      pageNumbers: true,
    },
    comments: settings.comments ?? [],
    styles: normalizeCustomStyles(settings.styles),
    styleSets: normalizeStyleSets(settings.styleSets),
    activeStyleSetId:
      typeof settings.activeStyleSetId === 'string' ? settings.activeStyleSetId : null,
    title: row.title,
    updatedAt: row.updatedAt.toISOString(),
  };
}

const fileKeyInput = z.string().min(1).max(512);

// ---------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// PDF operations + Typst serialization (server processing phase 1)
// ---------------------------------------------------------------------------

const pdfDataInput = z.string().min(1).max(MAX_UPLOAD_BASE64);

function decodePdf(dataBase64: string): Buffer {
  const bytes = Buffer.from(dataBase64, 'base64');
  const head = bytes.subarray(0, 1024).toString('latin1');
  if (!head.includes('%PDF-')) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Not a PDF file' });
  }
  return bytes;
}

async function pdfResult(operation: () => Promise<Uint8Array>) {
  try {
    const bytes = await operation();
    return {
      dataBase64: Buffer.from(bytes).toString('base64'),
      bytes: bytes.length,
      pageCount: await pdfPageCount(bytes),
    };
  } catch (error) {
    if (error instanceof TRPCError) throw error;
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: error instanceof Error ? error.message : 'PDF operation failed',
    });
  }
}

const redactRectInput = z.object({
  page: z.number().int().min(1).max(100_000),
  x: z.number().min(-0.1).max(1.1),
  y: z.number().min(-0.1).max(1.1),
  w: z.number().min(0).max(1.1),
  h: z.number().min(0).max(1.1),
});

const pdfProcedures = t.router({
  inspect: protectedProcedure
    .input(z.object({ dataBase64: pdfDataInput }))
    .mutation(async ({ input }) => {
      const bytes = decodePdf(input.dataBase64);
      try {
        const [pageCount, fields] = await Promise.all([
          pdfPageCount(bytes),
          listPdfFormFields(bytes).catch(() => []),
        ]);
        return { pageCount, fields };
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'Could not read PDF',
        });
      }
    }),
  merge: protectedProcedure
    .input(z.object({ partsBase64: z.array(pdfDataInput).min(1).max(50) }))
    .mutation(({ input }) => {
      const total = input.partsBase64.reduce((sum, part) => sum + part.length, 0);
      if (total > MAX_UPLOAD_BASE64) {
        throw new TRPCError({ code: 'PAYLOAD_TOO_LARGE', message: 'Merge input too large' });
      }
      return pdfResult(() => mergePdfs(input.partsBase64.map(decodePdf)));
    }),
  reorder: protectedProcedure
    .input(
      z.object({
        dataBase64: pdfDataInput,
        order: z.array(z.number().int().min(1).max(100_000)).min(1).max(10_000),
      }),
    )
    .mutation(({ input }) =>
      pdfResult(() => reorderPdfPages(decodePdf(input.dataBase64), input.order)),
    ),
  split: protectedProcedure
    .input(z.object({ dataBase64: pdfDataInput, range: z.string().min(1).max(500) }))
    .mutation(({ input }) => pdfResult(() => splitPdf(decodePdf(input.dataBase64), input.range))),
  rotate: protectedProcedure
    .input(
      z.object({
        dataBase64: pdfDataInput,
        page: z.number().int().min(1).max(100_000),
        deltaDegrees: z.number().int().min(-360).max(360),
      }),
    )
    .mutation(({ input }) =>
      pdfResult(() => rotatePdfPage(decodePdf(input.dataBase64), input.page, input.deltaDegrees)),
    ),
  fillForm: protectedProcedure
    .input(
      z.object({
        dataBase64: pdfDataInput,
        values: z.record(z.string().max(500), z.string().max(10_000)),
        flatten: z.boolean().default(false),
      }),
    )
    .mutation(({ input }) => {
      if (Object.keys(input.values).length > 1000) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Too many form fields' });
      }
      return pdfResult(() => fillPdfForm(decodePdf(input.dataBase64), input.values, input.flatten));
    }),
  redactCover: protectedProcedure
    .input(z.object({ dataBase64: pdfDataInput, rects: z.array(redactRectInput).min(1).max(1000) }))
    .mutation(({ input }) =>
      pdfResult(() => redactCover(decodePdf(input.dataBase64), input.rects)),
    ),
  redactRasterized: protectedProcedure
    .input(
      z.object({
        dataBase64: pdfDataInput,
        replacements: z
          .array(
            z.object({
              page: z.number().int().min(1).max(100_000),
              pngBase64: z.string().min(1).max(MAX_UPLOAD_BASE64),
              width: z.number().positive().max(10_000),
              height: z.number().positive().max(10_000),
            }),
          )
          .min(1)
          .max(500),
      }),
    )
    .mutation(({ input }) =>
      pdfResult(() =>
        redactRasterized(
          decodePdf(input.dataBase64),
          input.replacements.map((replacement) => ({
            page: replacement.page,
            png: Buffer.from(replacement.pngBase64, 'base64'),
            width: replacement.width,
            height: replacement.height,
          })),
        ),
      ),
    ),
  extractText: protectedProcedure
    .input(z.object({ dataBase64: pdfDataInput }))
    .mutation(async ({ input }) => {
      try {
        const pages = await extractPdfText(decodePdf(input.dataBase64));
        return { pages, doc: extractedTextToTiptap(pages), pageCount: pages.length };
      } catch (error) {
        if (error instanceof TRPCError) throw error;
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'Text extraction failed',
        });
      }
    }),
});

const typstProcedures = t.router({
  serialize: protectedProcedure
    .input(
      z.object({
        doc: jsonValueWithinBytes(MAX_STATE_BYTES),
        styles: z.array(z.unknown()).max(200).optional(),
        pageSetup: pageSetupInput.optional(),
        includePreamble: z.boolean().default(false),
      }),
    )
    .mutation(({ input }) => {
      if (JSON.stringify(input.doc ?? null).length > MAX_STATE_BYTES) {
        throw new TRPCError({ code: 'PAYLOAD_TOO_LARGE', message: 'Document too large' });
      }
      const { source, unsupported } = tiptapToTypst(input.doc, normalizeCustomStyles(input.styles));
      return {
        source:
          input.includePreamble && input.pageSetup
            ? withTypstPreamble(source, input.pageSetup)
            : source,
        unsupported,
      };
    }),
  parse: protectedProcedure
    .input(z.object({ source: z.string().max(2_000_000) }))
    .mutation(({ input }) => typstToTiptap(input.source)),
  applyPreamble: protectedProcedure
    .input(z.object({ body: z.string().max(2_000_000), pageSetup: pageSetupInput }))
    .mutation(({ input }) => ({ source: withTypstPreamble(input.body, input.pageSetup) })),
});

const customStylesInput = z.array(z.unknown()).max(200).optional().default([]);

function resolveStyleSetInput(input: {
  setId?: string | undefined;
  set?: unknown;
}): DocumentStyleSet {
  const builtin = BUILTIN_STYLE_SETS.find((set) => set.id === input.setId);
  if (builtin) return builtin;
  const saved = normalizeStyleSets(input.set ? [input.set] : [])[0];
  if (saved) return saved;
  throw new TRPCError({ code: 'BAD_REQUEST', message: 'Unknown style set' });
}

/** Styles & style sets (§13, docs/plans/document-style-sets.md). */
const stylesProcedures = t.router({
  catalogue: protectedProcedure.query(() => ({
    styles: DOCUMENT_STYLES,
    sets: BUILTIN_STYLE_SETS,
  })),
  applySet: protectedProcedure
    .input(
      z.object({
        custom: customStylesInput,
        setId: z.string().max(80).optional(),
        set: z.unknown().optional(),
      }),
    )
    .mutation(({ input }) => {
      const set = resolveStyleSetInput(input);
      return {
        styles: applyStyleSet(normalizeCustomStyles(input.custom), set),
        activeStyleSetId: set.id,
      };
    }),
  resetToSet: protectedProcedure
    .input(z.object({ setId: z.string().max(80).optional(), set: z.unknown().optional() }))
    .mutation(({ input }) => {
      const set = resolveStyleSetInput(input);
      return { styles: resetToStyleSet(set), activeStyleSetId: set.id };
    }),
  saveAsSet: protectedProcedure
    .input(
      z.object({
        name: z.string().min(1).max(80),
        custom: customStylesInput,
        suffix: z.string().max(16).optional(),
      }),
    )
    .mutation(({ input }) => ({
      set: saveAsStyleSet(
        input.name,
        normalizeCustomStyles(input.custom),
        input.suffix ?? Math.random().toString(36).slice(2, 8),
      ),
    })),
  visible: protectedProcedure
    .input(
      z.object({
        custom: customStylesInput,
        filter: z.enum(['recommended', 'gallery', 'all', 'in-use']).default('recommended'),
        inUse: z.array(z.string().max(80)).max(500).optional().default([]),
      }),
    )
    .mutation(({ input }) => ({
      styles: visibleStyles(
        styleCatalogue(normalizeCustomStyles(input.custom)),
        input.filter,
        new Set(input.inUse),
      ),
    })),
  resolve: protectedProcedure
    .input(
      z.object({
        custom: customStylesInput,
        paragraphStyleId: z.string().max(80).default('normal'),
        characterStyleId: z.string().max(80).nullable().optional().default(null),
        direct: z.record(z.string(), z.unknown()).optional().default({}),
      }),
    )
    .mutation(({ input }) =>
      resolveWithDirect(
        styleCatalogue(normalizeCustomStyles(input.custom)),
        input.paragraphStyleId,
        input.characterStyleId,
        input.direct as never,
      ),
    ),
  nextStyle: protectedProcedure
    .input(z.object({ custom: customStylesInput, styleId: z.string().max(80) }))
    .mutation(({ input }) => ({
      nextStyleId: nextStyleId(input.styleId, styleCatalogue(normalizeCustomStyles(input.custom))),
    })),
  clearDirect: protectedProcedure
    .input(z.object({ doc: jsonValueWithinBytes(MAX_STATE_BYTES) }))
    .mutation(({ input }) => ({ doc: clearDirectFormatting(input.doc) })),
  clearStyle: protectedProcedure
    .input(z.object({ doc: jsonValueWithinBytes(MAX_STATE_BYTES) }))
    .mutation(({ input }) => ({ doc: clearStyleKeepingDirect(input.doc) })),
  styleSeparator: protectedProcedure
    .input(
      z.object({
        doc: jsonValueWithinBytes(MAX_STATE_BYTES),
        blockIndex: z.number().int().min(0).max(100_000),
        offset: z.number().int().min(0).max(1_000_000),
        followingStyleId: z.string().max(80).default('normal'),
      }),
    )
    .mutation(({ input }) => ({
      doc: withStyleSeparator(input.doc, input.blockIndex, input.offset, input.followingStyleId),
    })),
  stylesXml: protectedProcedure
    .input(z.object({ custom: customStylesInput }))
    .mutation(({ input }) => ({
      xml: stylesXml(styleCatalogue(normalizeCustomStyles(input.custom))),
    })),
  parseStylesXml: protectedProcedure
    .input(z.object({ xml: z.string().max(2_000_000) }))
    .mutation(({ input }) => parseStylesXml(input.xml)),
});

function asTiptapNode(value: unknown): TiptapNode {
  if (value && typeof value === 'object' && typeof (value as TiptapNode).type === 'string') {
    return value as TiptapNode;
  }
  return { type: 'doc', content: [] };
}

function pageSetupFrom(value: unknown): PageSetup {
  const overrides = value && typeof value === 'object' ? (value as Partial<PageSetup>) : {};
  return { ...DEFAULT_PAGE_SETUP, ...overrides };
}

const sectionsProcedures = t.router({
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
  apply: protectedProcedure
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
          op = { kind: 'insert', path: raw.path, title: raw.title, at: raw.at };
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

const printSectionInput = z.object({
  startPage: z.number().int().min(1).max(100000),
  pageCount: z.number().int().min(1).max(100000),
});

const printingProcedures = t.router({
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
      const info = {
        pageCount: input.pageCount,
        currentPage: input.currentPage,
        sections: input.sections,
      };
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
      const data = (input.data ?? {}) as Parameters<typeof printWhatContent>[1];
      if (input.what === 'styles' && input.doc !== undefined && !data.styles) {
        data.styles = extractPrintStyles(input.doc);
      }
      return printWhatContent(input.what, data);
    }),
});

const referencesProcedures = t.router({
  catalogue: protectedProcedure.query(() => ({
    tocStyles: TOC_STYLES,
    tocGallery: TOC_GALLERY,
    citationStyles: CITATION_STYLES,
    sourceTypes: SOURCE_TYPES,
    captionLabels: CAPTION_LABELS,
    authorityCategories: AUTHORITY_CATEGORIES,
  })),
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
      citation: formatCitation(normalizeSource(input.source), input.style, {
        pages: input.pages,
      }),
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
  concordance: protectedProcedure
    .input(z.object({ doc: z.unknown(), concordance: z.string().max(100000) }))
    .mutation(({ input }) => ({
      marks: concordanceMarks(asTiptapNode(input.doc), input.concordance),
    })),
});

const designProcedures = t.router({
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

export const documentRouter = t.router({
  pdf: pdfProcedures,
  typst: typstProcedures,
  styles: stylesProcedures,
  /** Editor proofing (docs/plans/document-dictate-editor.md), server-side. */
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
  /** Mailings §8 (docs/plans/document-mailings.md), server-side merge. */
  mailings: t.router({
    catalogue: protectedProcedure.query(() => mailingsCatalogue()),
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
  /** Draw tab ink (docs/plans/document-draw.md); recognition server-side. */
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
  /** Layout tab (docs/plans/document-layout.md); pure computation. */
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
        hyphenationCandidates(input.text, { hyphenateCaps: input.hyphenateCaps }),
      ),
  }),
  /** Layout > Arrange (docs/plans/document-arrange.md); pure computation. */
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
  /** Review tab (docs/plans/document-review.md); pure computation. */
  review: t.router({
    catalogue: protectedProcedure.query(() => reviewCatalogue()),
    sessionCatalogue: protectedProcedure.query(() => reviewSessionCatalogue()),
    proofingCheck: protectedProcedure
      .input(
        z.object({
          paragraphs: z.array(z.string().max(100_000)).max(5000),
          options: z.record(z.string(), z.unknown()).optional(),
          scope: z
            .union([
              z.object({ kind: z.literal('document') }),
              z.object({ kind: z.literal('recheck') }),
              z.object({
                kind: z.literal('selection'),
                fromParagraph: z.number().int().min(0),
                toParagraph: z.number().int().min(0),
              }),
            ])
            .optional(),
        }),
      )
      .mutation(({ input }) =>
        runProofingCheck(
          input.paragraphs,
          normalizeProofingSession(input.options ?? {}),
          input.scope ?? { kind: 'document' },
        ),
      ),
    wordCount: protectedProcedure
      .input(
        z.object({
          paragraphs: z.array(z.string().max(100_000)).max(5000),
          includeFootnotes: z.boolean().optional(),
          footnoteParagraphs: z.array(z.string().max(100_000)).max(1000).optional(),
        }),
      )
      .mutation(({ input }) => wordCountStats(input.paragraphs, input)),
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
      .mutation(({ input }) => compareDocuments(input.original, input.revised, input)),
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
      .mutation(({ input }) => canEdit(normalizeProtect(input.settings), input.action, input)),
  }),
  /** View tab (docs/plans/document-view.md); pure computation. */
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
      .mutation(({ input }) => ({ percent: zoomFitPercent(input) })),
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
        status: statusStats({
          entries: outlineEntries(input.doc),
          selectionIndex: input.selectionIndex,
          language: input.language,
          trackChanges: input.trackChanges,
        }),
        browseTargets: browseTargets(input.doc, input.browseKind ?? 'page'),
      })),
  }),
  /** Fields (docs/plans/document-fields.md); pure computation. */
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
  /** Equations §16 (docs/plans/document-equations.md); auto-MCP. */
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
  /** Accessibility §17 (docs/plans/document-accessibility.md); auto-MCP. */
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
      .mutation(({ input }) => generateAltDescription(input)),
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
  /** Sections, Headers & Footers (docs/plans/document-sections.md); pure. */
  sections: t.router({
    catalogue: protectedProcedure.query(() => SECTION_CATALOGUE),
    collect: protectedProcedure
      .input(z.object({ doc: z.unknown(), pageSetup: z.unknown().optional() }))
      .query(({ input }) => {
        const setup = { ...DEFAULT_PAGE_SETUP, ...((input.pageSetup as object) ?? {}) };
        const sections = collectSections(input.doc, setup);
        return {
          sections,
          typst: sections.map((section) => sectionTypstClause(section)),
          sectPr: sections.map((section) => sectPrXml(section)),
        };
      }),
    apply: protectedProcedure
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
        const setup = { ...DEFAULT_PAGE_SETUP, ...((input.pageSetup as object) ?? {}) };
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
        const setup = { ...DEFAULT_PAGE_SETUP, ...((input.pageSetup as object) ?? {}) };
        return resolvePageNumbering(collectSections(input.doc, setup), input.pagesPerSection);
      }),
    sectPr: protectedProcedure
      .input(z.object({ xml: z.string().max(20000) }))
      .query(({ input }) => parseSectPrXml(input.xml)),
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
      .mutation(({ input }) => ({
        subdocuments: applySubdocumentOp(normalizeSubdocuments(input.list), input.op as never),
      })),
  }),
  /** Printing §18 (docs/plans/document-printing.md); auto-MCP. */
  printing: t.router({
    catalogue: protectedProcedure.query(() => printingCatalogue()),
    plan: protectedProcedure
      .input(
        z.object({
          settings: z.unknown().optional(),
          pageCount: z.number().int().min(1).max(100000),
          currentPage: z.number().int().min(1).max(100000).optional(),
          sections: z
            .array(
              z.object({
                startPage: z.number().int().min(1).max(100000),
                pageCount: z.number().int().min(1).max(100000),
              }),
            )
            .max(1000)
            .optional(),
          zoomPercent: z.number().min(10).max(400).optional(),
        }),
      )
      .mutation(({ input }) => {
        const info = {
          pageCount: input.pageCount,
          currentPage: input.currentPage,
          sections: input.sections,
        };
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
          sections: z
            .array(
              z.object({
                startPage: z.number().int().min(1).max(100000),
                pageCount: z.number().int().min(1).max(100000),
              }),
            )
            .max(1000)
            .optional(),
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
      .mutation(({ input }) => {
        const data = (input.data ?? {}) as Parameters<typeof printWhatContent>[1];
        if (input.what === 'styles' && input.doc !== undefined && !data.styles) {
          data.styles = extractPrintStyles(input.doc);
        }
        return printWhatContent(input.what, data);
      }),
  }),
  /** Design tab themes/background (docs/plans/document-design.md). */
  design: t.router({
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
          design: z.unknown().optional(),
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
  }),
  /** Content controls (docs/plans/document-content-controls.md); pure. */
  contentControls: t.router({
    catalogue: protectedProcedure.query(() => contentControlCatalogue()),
    normalize: protectedProcedure
      .input(z.object({ control: z.unknown() }))
      .mutation(({ input }) => ({
        control: normalizeContentControl(input.control),
        validation: validateContentControl(input.control),
      })),
    collect: protectedProcedure
      .input(z.object({ doc: z.unknown() }))
      .mutation(({ input }) => ({ controls: collectContentControls(input.doc) })),
    applyXmlMapping: protectedProcedure
      .input(
        z.object({
          doc: z.unknown(),
          customXml: z.record(z.string().max(500), z.string().max(100_000)).optional(),
          direction: z.enum(['to-controls', 'to-xml']),
        }),
      )
      .mutation(({ input }) => applyXmlMapping(input.doc, input.customXml ?? {}, input.direction)),
    protectCheck: protectedProcedure
      .input(
        z.object({
          settings: z.record(z.string(), z.unknown()),
          control: z.unknown().optional(),
          instruction: z.string().max(2000).optional(),
          action: z.enum(['edit-value', 'delete', 'edit-properties']).optional(),
        }),
      )
      .mutation(({ input }) => {
        const protect = normalizeProtect(input.settings);
        return {
          control: input.control
            ? canEditContentControl(
                protect,
                normalizeContentControl(input.control),
                input.action ?? 'edit-value',
              )
            : null,
          legacyField: input.instruction
            ? canEditLegacyFormField(protect, input.instruction)
            : null,
        };
      }),
  }),
  /** Insert > Pages cover gallery (docs/plans/document-insert-pages.md). */
  insert: t.router({
    coverTemplates: protectedProcedure.query(() => COVER_TEMPLATES),
    coverPage: protectedProcedure
      .input(
        z.object({
          templateId: z.string().max(32),
          properties: z
            .object({
              title: z.string().max(300).optional(),
              subtitle: z.string().max(300).optional(),
              author: z.string().max(300).optional(),
              date: z.string().max(300).optional(),
              company: z.string().max(300).optional(),
            })
            .optional(),
        }),
      )
      .mutation(({ input }) => {
        const properties = normalizeCoverProperties(
          input.properties,
          new Date().toLocaleDateString('en-GB', {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          }),
        );
        return { properties, blocks: buildCoverPage(input.templateId, properties) };
      }),
    /** Insert > Tables (docs/plans/document-insert-tables.md). */
    table: protectedProcedure
      .input(
        z.object({
          columns: z.number().int().min(1).max(63).optional(),
          rows: z.number().int().min(1).max(500).optional(),
          autoFit: z.enum(['fixed', 'contents', 'window']).optional(),
          fixedColumnWidthCm: z.number().min(0.5).max(30).optional(),
          rememberDimensions: z.boolean().optional(),
        }),
      )
      .mutation(({ input }) => {
        const spec = normalizeInsertTableSpec(input);
        return { spec, block: buildEmptyTable(spec) };
      }),
    quickTables: protectedProcedure.query(() => QUICK_TABLES),
    quickTable: protectedProcedure
      .input(
        z.object({
          id: z.string().max(32),
          year: z.number().int().min(1900).max(2200).optional(),
          month: z.number().int().min(1).max(12).optional(),
          weekdayLabels: z.array(z.string().max(16)).max(7).optional(),
        }),
      )
      .mutation(({ input }) => ({ block: buildQuickTable(input.id, input) })),
    convertTextToTable: protectedProcedure
      .input(
        z.object({
          text: z.string().max(200_000),
          separator: z.enum(['paragraphs', 'tabs', 'commas', 'other']),
          other: z.string().max(1).optional(),
          headerRow: z.boolean().optional(),
        }),
      )
      .mutation(({ input }) => ({
        block: buildTableBlock(textToTableRows(input.text, input.separator, input.other), {
          headerRow: input.headerRow,
          autoFit: 'window',
        }),
      })),
    /** Insert > Illustrations > Pictures (docs/plans/document-insert-pictures.md). */
    pictureFormats: protectedProcedure.query(() => PICTURE_FORMATS),
    picturePrepare: protectedProcedure
      .input(
        z.object({
          name: z.string().max(300),
          // ~25 MB decoded cap, enforced again in preparePicture.
          base64: z.string().max(36 * 1024 * 1024),
          compress: z
            .object({
              widthCm: z.number().min(0.1).max(100).nullable(),
              ppi: z.number().int().min(36).max(600),
            })
            .optional(),
          zoomPercent: z.number().min(10).max(400).optional(),
        }),
      )
      .mutation(({ input }) => {
        const info = {
          pageCount: input.pageCount,
          currentPage: input.currentPage,
          sections: input.sections,
        };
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
          sections: z
            .array(
              z.object({
                startPage: z.number().int().min(1).max(100000),
                pageCount: z.number().int().min(1).max(100000),
              }),
            )
            .max(1000)
            .optional(),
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
      .mutation(({ input }) => {
        const data = (input.data ?? {}) as Parameters<typeof printWhatContent>[1];
        if (input.what === 'styles' && input.doc !== undefined && !data.styles) {
          data.styles = extractPrintStyles(input.doc);
        }
        return printWhatContent(input.what, data);
      }),
  }),
  /** Design tab themes/background (docs/plans/document-design.md). */
  design: t.router({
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
          design: z.unknown().optional(),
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
  }),
  /** Content controls (docs/plans/document-content-controls.md); pure. */
  contentControls: t.router({
    catalogue: protectedProcedure.query(() => contentControlCatalogue()),
    normalize: protectedProcedure
      .input(z.object({ control: z.unknown() }))
      .mutation(({ input }) => ({
        control: normalizeContentControl(input.control),
        validation: validateContentControl(input.control),
      })),
    collect: protectedProcedure
      .input(z.object({ doc: z.unknown() }))
      .mutation(({ input }) => ({ controls: collectContentControls(input.doc) })),
    applyXmlMapping: protectedProcedure
      .input(
        z.object({
          doc: z.unknown(),
          customXml: z.record(z.string().max(500), z.string().max(100_000)).optional(),
          direction: z.enum(['to-controls', 'to-xml']),
        }),
      )
      .mutation(({ input }) => applyXmlMapping(input.doc, input.customXml ?? {}, input.direction)),
    protectCheck: protectedProcedure
      .input(
        z.object({
          settings: z.record(z.string(), z.unknown()),
          control: z.unknown().optional(),
          instruction: z.string().max(2000).optional(),
          action: z.enum(['edit-value', 'delete', 'edit-properties']).optional(),
        }),
      )
      .mutation(({ input }) => {
        const protect = normalizeProtect(input.settings);
        return {
          control: input.control
            ? canEditContentControl(
                protect,
                normalizeContentControl(input.control),
                input.action ?? 'edit-value',
              )
            : null,
          legacyField: input.instruction
            ? canEditLegacyFormField(protect, input.instruction)
            : null,
        };
      }),
  }),
  /** Insert > Pages cover gallery (docs/plans/document-insert-pages.md). */
  insert: t.router({
    coverTemplates: protectedProcedure.query(() => COVER_TEMPLATES),
    coverPage: protectedProcedure
      .input(
        z.object({
          templateId: z.string().max(32),
          properties: z
            .object({
              title: z.string().max(300).optional(),
              subtitle: z.string().max(300).optional(),
              author: z.string().max(300).optional(),
              date: z.string().max(300).optional(),
              company: z.string().max(300).optional(),
            })
            .optional(),
        }),
      )
      .mutation(({ input }) => {
        const properties = normalizeCoverProperties(
          input.properties,
          new Date().toLocaleDateString('en-GB', {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          }),
        );
        return { properties, blocks: buildCoverPage(input.templateId, properties) };
      }),
    /** Insert > Tables (docs/plans/document-insert-tables.md). */
    table: protectedProcedure
      .input(
        z.object({
          columns: z.number().int().min(1).max(63).optional(),
          rows: z.number().int().min(1).max(500).optional(),
          autoFit: z.enum(['fixed', 'contents', 'window']).optional(),
          fixedColumnWidthCm: z.number().min(0.5).max(30).optional(),
          rememberDimensions: z.boolean().optional(),
        }),
      )
      .mutation(({ input }) => {
        const spec = normalizeInsertTableSpec(input);
        return { spec, block: buildEmptyTable(spec) };
      }),
    quickTables: protectedProcedure.query(() => QUICK_TABLES),
    quickTable: protectedProcedure
      .input(
        z.object({
          id: z.string().max(32),
          year: z.number().int().min(1900).max(2200).optional(),
          month: z.number().int().min(1).max(12).optional(),
          weekdayLabels: z.array(z.string().max(16)).max(7).optional(),
        }),
      )
      .mutation(({ input }) => ({ block: buildQuickTable(input.id, input) })),
    convertTextToTable: protectedProcedure
      .input(
        z.object({
          text: z.string().max(200_000),
          separator: z.enum(['paragraphs', 'tabs', 'commas', 'other']),
          other: z.string().max(1).optional(),
          headerRow: z.boolean().optional(),
        }),
      )
      .mutation(({ input }) => ({
        block: buildTableBlock(textToTableRows(input.text, input.separator, input.other), {
          headerRow: input.headerRow,
          autoFit: 'window',
        }),
      })),
    /** Insert > Illustrations > Pictures (docs/plans/document-insert-pictures.md). */
    pictureFormats: protectedProcedure.query(() => PICTURE_FORMATS),
    picturePrepare: protectedProcedure
      .input(
        z.object({
          name: z.string().max(300),
          // ~25 MB decoded cap, enforced again in preparePicture.
          base64: z.string().max(36 * 1024 * 1024),
          compress: z
            .object({
              widthCm: z.number().min(0.1).max(100).nullable(),
              ppi: z.number().int().min(36).max(600),
            })
            .optional(),
        }),
      )
      .mutation(async ({ input }) => {
        try {
          return await preparePicture(input);
        } catch (error) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: error instanceof Error ? error.message : 'Picture could not be prepared.',
          });
        }
      }),
    pictureFormat: protectedProcedure
      .input(z.object({ format: z.unknown() }))
      .mutation(({ input }) => ({ format: normalizePictureFormat(input.format) })),
    /** Insert > Links (docs/plans/document-links.md). */
    hyperlink: protectedProcedure
      .input(
        z.object({
          kind: z.enum(HYPERLINK_KINDS).optional(),
          address: z.string().max(4000),
          displayText: z.string().max(1000).optional(),
          tooltip: z.string().max(300).optional(),
          targetFrame: z.string().max(64).optional(),
          subject: z.string().max(300).optional(),
        }),
      )
      .mutation(({ input }) => normalizeHyperlink(input)),
    bookmarks: protectedProcedure
      .input(
        z.object({
          name: z.string().max(200).optional(),
          suggestFrom: z.string().max(1000).optional(),
          list: z
            .array(
              z.object({
                name: z.string().max(64),
                hidden: z.boolean(),
                order: z.number().int().min(0),
              }),
            )
            .max(1000)
            .optional(),
          sortBy: z.enum(['name', 'location']).optional(),
        }),
      )
      .mutation(({ input }) => ({
        validation: input.name === undefined ? null : validateBookmarkName(input.name),
        suggestion: input.suggestFrom ? suggestBookmarkName(input.suggestFrom) : null,
        sorted: input.list ? sortBookmarks(input.list, input.sortBy ?? 'name') : null,
      })),
    crossReferences: protectedProcedure
      .input(
        z.object({
          document: z.unknown(),
          mode: z.enum(CROSS_REFERENCE_MODES).optional(),
        }),
      )
      .mutation(({ input }) => {
        if (JSON.stringify(input.document ?? null).length > 2_000_000) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Document is too large.' });
        }
        const targets = collectCrossReferenceTargets(
          input.document as Parameters<typeof collectCrossReferenceTargets>[0],
        );
        return {
          targets: targets.map((target) => ({
            ...target,
            display: crossReferenceDisplay(target, input.mode ?? 'full'),
          })),
        };
      }),
    /** Insert > Illustrations > Shapes & Icons (docs/plans/document-shapes-icons.md). */
    shapeCatalogue: protectedProcedure.query(() => ({
      categories: SHAPE_CATEGORIES,
      shapes: SHAPE_CATALOGUE,
      styles: SHAPE_STYLES,
      icons: ICON_CATALOGUE,
    })),
    shape: protectedProcedure.input(z.object({ shape: z.unknown() })).mutation(({ input }) => {
      if (JSON.stringify(input.shape ?? null).length > 20_000) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Shape is too large.' });
      }
      const shape = normalizeDocumentShape(input.shape);
      return { shape, svg: shapeSvg(shape) };
    }),
    icons: protectedProcedure
      .input(z.object({ query: z.string().max(200).optional() }))
      .query(({ input }) => ({ icons: searchIcons(input.query ?? '') })),
    /** Insert > Illustrations > SmartArt (docs/plans/document-smartart.md). */
    smartArtCatalogue: protectedProcedure.query(() => ({
      categories: SMARTART_CATEGORIES,
      layouts: SMARTART_LAYOUTS,
      colourSchemes: SMARTART_COLOUR_SCHEMES,
      styles: SMARTART_STYLES,
    })),
    smartArt: protectedProcedure
      .input(z.object({ smartart: z.unknown() }))
      .mutation(({ input }) => {
        if (JSON.stringify(input.smartart ?? null).length > 60_000) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'SmartArt graphic is too large.' });
        }
        const smartart = normalizeSmartArt(input.smartart);
        return {
          smartart,
          svg: smartArtSvg(smartart),
          text: smartArtToText(smartart),
          shapes: smartArtToShapes(smartart),
        };
      }),
    /** Insert > Illustrations > Charts (docs/plans/document-charts.md). */
    chartCatalogue: protectedProcedure.query(() => ({
      categories: CHART_CATEGORIES,
      types: CHART_TYPES,
      colourSchemes: CHART_COLOUR_SCHEMES,
      styles: CHART_STYLES,
      quickLayouts: CHART_QUICK_LAYOUTS,
    })),
    chart: protectedProcedure.input(z.object({ chart: z.unknown() })).mutation(({ input }) => {
      if (JSON.stringify(input.chart ?? null).length > 60_000) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Chart is too large.' });
      }
      const chart = normalizeChart(input.chart);
      return {
        chart,
        svg: chartSvg(chart),
        text: chartToText(chart),
        data: chartDataToText(chart),
      };
    }),
    chartRefreshLink: hostProcedure
      .input(z.object({ chart: z.unknown() }))
      .mutation(async ({ input }) => {
        const chart = normalizeChart(input.chart);
        if (!chart.linkSource) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Chart has no linked data source; it is an embedded object.',
          });
        }
        const { abs, rel } = resolveWorkspacePath(chart.linkSource);
        await assertWorkspacePathAllowed(abs, { forbidInternalDirs: true });
        let source: string;
        try {
          const info = await stat(abs);
          if (info.isDirectory() || info.size > 2_000_000) {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: `Linked chart data must be a file under 2 MB: ${rel}`,
            });
          }
          source = await readFile(abs, 'utf8');
        } catch (error) {
          if (error instanceof TRPCError) throw error;
          throw new TRPCError({ code: 'NOT_FOUND', message: `Not found: ${rel}` });
        }
        const parsed = parseChartDataText(source);
        if (!parsed) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: `Could not parse chart data in ${rel} (expected a header row of series names, then category + values rows).`,
          });
        }
        const refreshed = normalizeChart({ ...chart, ...parsed, hiddenCategories: [] });
        return { chart: refreshed, svg: chartSvg(refreshed), source: rel };
      }),
    /** Insert > Header & Footer (docs/plans/document-header-footer.md). */
    headerFooterCatalogue: protectedProcedure.query(() => ({
      headers: HEADER_GALLERY,
      footers: FOOTER_GALLERY,
      pageNumbers: PAGE_NUMBER_GALLERY,
    })),
    headerFooter: protectedProcedure
      .input(
        z.object({
          config: z.unknown(),
          title: z.string().max(500).optional(),
          author: z.string().max(200).optional(),
          totalPages: z.number().int().min(1).max(100_000).optional(),
        }),
      )
      .mutation(({ input }) => {
        if (JSON.stringify(input.config ?? null).length > 20_000) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Header/footer is too large.' });
        }
        const config = normalizeHeaderFooter(input.config);
        const context = {
          title: input.title,
          author: input.author,
          totalPages: input.totalPages,
        };
        return {
          config,
          firstPage: resolveHeaderFooter(config, { ...context, page: 1 }),
          secondPage: resolveHeaderFooter(config, { ...context, page: 2 }),
          typst: headerFooterTypst(config, (text) => text),
        };
      }),
    /** Insert > Text (docs/plans/document-insert-text.md). */
    textCatalogue: protectedProcedure.query(() => ({
      textBoxes: TEXT_BOX_GALLERY,
      wordArt: WORDART_GALLERY,
      wordArtTransforms: WORDART_TRANSFORMS,
      buildingBlockCategories: BUILDING_BLOCK_CATEGORIES,
      buildingBlocks: BUILDING_BLOCKS,
      documentProperties: DOCUMENT_PROPERTIES,
      fields: FIELD_TYPES,
      dateTimeFormats: DATE_TIME_FORMATS.map(({ id, label }) => ({ id, label })),
      objectTypes: OBJECT_TYPES,
      horizontalLines: HORIZONTAL_LINE_STYLES,
    })),
    textObject: protectedProcedure
      .input(
        z.object({
          object: z.unknown(),
          chain: z.array(z.unknown()).max(100).optional(),
        }),
      )
      .mutation(({ input }) => {
        if (JSON.stringify(input.object ?? null).length > 80_000) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Text object is too large.' });
        }
        const object = normalizeTextObject(input.object);
        const chain = (input.chain ?? []).map(normalizeTextObject);
        return {
          object,
          svg: textObjectSvg(object),
          text: textObjectToText(object),
          flow: chain.length ? flowLinkedText(chain, object.id) : null,
        };
      }),
    buildingBlocks: protectedProcedure
      .input(
        z.object({
          blocks: z.array(z.unknown()).max(500).optional(),
          query: z.string().max(200).optional(),
          category: z.enum([...BUILDING_BLOCK_CATEGORIES, 'all']).optional(),
          upsert: z.unknown().optional(),
          deleteId: z.string().max(128).optional(),
          resolveId: z.string().max(128).optional(),
          context: z
            .object({
              title: z.string().max(500).optional(),
              author: z.string().max(200).optional(),
              subject: z.string().max(500).optional(),
              keywords: z.string().max(500).optional(),
              category: z.string().max(200).optional(),
              comments: z.string().max(1000).optional(),
              company: z.string().max(200).optional(),
              manager: z.string().max(200).optional(),
              filename: z.string().max(500).optional(),
              page: z.number().int().min(1).max(100_000).optional(),
              totalPages: z.number().int().min(1).max(100_000).optional(),
              locale: z.string().max(35).optional(),
            })
            .optional(),
        }),
      )
      .mutation(({ input }) => {
        let blocks = [...BUILDING_BLOCKS, ...(input.blocks ?? []).map(normalizeBuildingBlock)];
        if (input.upsert !== undefined) {
          blocks = upsertBuildingBlock(blocks, normalizeBuildingBlock(input.upsert));
        }
        if (input.deleteId) blocks = deleteBuildingBlock(blocks, input.deleteId);
        const target = input.resolveId
          ? blocks.find((entry) => entry.id === input.resolveId)
          : undefined;
        return {
          blocks: searchBuildingBlocks(blocks, input.query ?? '', input.category ?? 'all'),
          userBlocks: blocks.filter((entry) => !entry.builtIn),
          resolved: target ? resolveBuildingBlock(target, input.context ?? {}) : null,
        };
      }),
    dateTime: protectedProcedure
      .input(
        z.object({
          format: z.string().max(64).optional(),
          locale: z.string().max(35).optional(),
          at: z.string().max(64).optional(),
        }),
      )
      .query(({ input }) => {
        const at = input.at ? new Date(input.at) : new Date();
        if (Number.isNaN(at.getTime())) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid date.' });
        }
        return {
          formatted: formatDateTime(at, input.format ?? 'date-long', input.locale ?? 'en-GB'),
          formats: DATE_TIME_FORMATS.map((format) => ({
            id: format.id,
            formatted: formatDateTime(at, format.id, input.locale ?? 'en-GB'),
          })),
        };
      }),
    /** Insert > Symbols (docs/plans/document-symbols.md). */
    symbolCatalogue: protectedProcedure.query(() => ({
      fonts: SYMBOL_FONTS,
      subsets: SYMBOL_SUBSETS,
      specialCharacters: SPECIAL_CHARACTERS,
      emojiCategories: EMOJI_CATEGORIES,
      equationGallery: EQUATION_GALLERY,
    })),
    symbols: protectedProcedure
      .input(
        z.object({
          query: z.string().max(200).optional(),
          font: z.string().max(32).optional(),
          subset: z.string().max(32).optional(),
        }),
      )
      .query(({ input }) => ({
        symbols: searchSymbols(input.query ?? '', {
          font: input.font,
          subset: input.subset,
        }).slice(0, 2000),
        emoji: searchEmoji(input.query ?? ''),
      })),
    equation: protectedProcedure
      .input(z.object({ equation: z.unknown() }))
      .mutation(({ input }) => {
        const equation = normalizeEquation(input.equation);
        return {
          equation,
          preview: equationPreview(equation.source),
          typst: equationTypst(equation.source),
        };
      }),
    inkEquation: protectedProcedure
      .input(
        z.object({
          strokes: z
            .array(z.array(z.object({ x: z.number().finite(), y: z.number().finite() })).max(2000))
            .max(16),
        }),
      )
      .mutation(({ input }) => ({ candidates: recognizeInkEquation(input.strokes) })),
    convertTableToText: protectedProcedure
      .input(
        z.object({
          block: z
            .object({ type: z.literal('table'), content: z.array(z.unknown()).max(1000) })
            .passthrough(),
          separator: z.enum(['paragraphs', 'tabs', 'commas', 'other']),
          other: z.string().max(1).optional(),
        }),
      )
      .mutation(({ input }) => ({
        text: tableBlockToText(
          input.block as Parameters<typeof tableBlockToText>[0],
          input.separator,
          input.other,
        ),
      })),
  }),
  /** Tables full feature set (docs/plans/document-tables.md). */
  tables: t.router({
    styles: protectedProcedure.query(() => TABLE_STYLES),
    properties: protectedProcedure
      .input(
        z.object({
          properties: z.record(z.string(), z.unknown()).optional(),
          rows: z.number().int().min(0).max(200).optional(),
          cols: z.number().int().min(0).max(63).optional(),
        }),
      )
      .mutation(({ input }) => {
        const properties = normalizeTableProperties(input.properties as never);
        return {
          properties,
          resolved: resolveTableStyle(properties, input.rows ?? 0, input.cols ?? 0),
        };
      }),
    operate: protectedProcedure
      .input(
        z.object({
          grid: z.array(z.array(z.unknown()).max(63)).max(200),
          op: z.enum([
            'insertRows',
            'insertColumns',
            'deleteRows',
            'deleteColumns',
            'insertCellsRight',
            'insertCellsDown',
            'deleteCellsLeft',
            'deleteCellsUp',
            'mergeCells',
            'splitCell',
            'splitTable',
            'sort',
            'distributeWidths',
            'autoFitWidths',
          ]),
          row: z.number().int().min(0).max(200).optional(),
          col: z.number().int().min(0).max(63).optional(),
          rowTo: z.number().int().min(0).max(200).optional(),
          colTo: z.number().int().min(0).max(63).optional(),
          count: z.number().int().min(1).max(100).optional(),
          sortKeys: z
            .array(
              z.object({
                column: z.number().int().min(0).max(62),
                direction: z.enum(['ascending', 'descending']),
                type: z.enum(['text', 'number', 'date']),
              }),
            )
            .max(3)
            .optional(),
          hasHeader: z.boolean().optional(),
        }),
      )
      .mutation(({ input }) => {
        const grid = normalizeGrid(input.grid);
        const row = input.row ?? 0;
        const col = input.col ?? 0;
        switch (input.op) {
          case 'insertRows':
            return { grid: insertRows(grid, row, input.count) };
          case 'insertColumns':
            return { grid: insertColumns(grid, col, input.count) };
          case 'deleteRows':
            return { grid: deleteRows(grid, row, input.count) };
          case 'deleteColumns':
            return { grid: deleteColumns(grid, col, input.count) };
          case 'insertCellsRight':
            return { grid: insertCells(grid, row, col, 'right', input.count) };
          case 'insertCellsDown':
            return { grid: insertCells(grid, row, col, 'down', input.count) };
          case 'deleteCellsLeft':
            return { grid: deleteCells(grid, row, col, 'left') };
          case 'deleteCellsUp':
            return { grid: deleteCells(grid, row, col, 'up') };
          case 'mergeCells':
            return { grid: mergeCells(grid, row, col, input.rowTo ?? row, input.colTo ?? col) };
          case 'splitCell':
            return { grid: splitCell(grid, row, col) };
          case 'splitTable': {
            const [head, tail] = splitTableAtRow(grid, row);
            return { grid: head, tail };
          }
          case 'sort':
            return { grid: sortTable(grid, input.sortKeys ?? [], input.hasHeader !== false) };
          case 'distributeWidths':
            return { grid, widthsCm: distributeColumnWidths(grid[0]?.length ?? 1) };
          case 'autoFitWidths':
            return { grid, widthsCm: autoFitColumnWidths(grid) };
        }
      }),
    formula: protectedProcedure
      .input(
        z.object({
          formula: z.string().max(500),
          grid: z.array(z.array(z.string().max(1000)).max(63)).max(200),
          row: z.number().int().min(0).max(200).optional(),
          col: z.number().int().min(0).max(63).optional(),
          bookmarks: z.record(z.string().max(64), z.number().finite()).optional(),
          format: z.string().max(64).optional(),
        }),
      )
      .mutation(({ input }) =>
        evaluateTableFormula(
          input.formula,
          input.grid,
          { row: input.row ?? 0, col: input.col ?? 0 },
          input.bookmarks ?? {},
          input.format,
        ),
      ),
  }),
  /** Lists & multilevel (docs/plans/document-lists.md). */
  lists: t.router({
    catalogue: protectedProcedure.query(() => ({
      gallery: MULTILEVEL_GALLERY,
      styles: BUILTIN_LIST_STYLES,
    })),
    marker: protectedProcedure
      .input(
        z.object({
          def: z.record(z.string(), z.unknown()).optional(),
          galleryId: z.string().max(64).optional(),
          path: z.array(z.number().int().min(0).max(9999)).min(1).max(9),
        }),
      )
      .mutation(({ input }) => {
        const def = normalizeMultilevel(
          input.def ??
            MULTILEVEL_GALLERY.find((g) => g.id === input.galleryId) ??
            MULTILEVEL_GALLERY[0],
        );
        return { def, marker: levelMarker(def, input.path) };
      }),
    numberingValue: protectedProcedure
      .input(
        z.object({
          previous: z.number().int().min(0).max(9999),
          mode: z.enum(['new', 'continue', 'set']).optional(),
          value: z.number().int().min(0).max(9999).optional(),
        }),
      )
      .mutation(({ input }) => applyNumberingValue(input.previous, input)),
    promoteDemote: protectedProcedure
      .input(
        z.object({
          items: z
            .array(z.object({ text: z.string().max(1000), level: z.number().int().min(0).max(8) }))
            .max(500),
          index: z.number().int().min(0).max(499),
          direction: z.union([z.literal(1), z.literal(-1)]),
        }),
      )
      .mutation(({ input }) => ({
        items: promoteDemote(input.items, input.index, input.direction),
      })),
    styleOp: protectedProcedure
      .input(
        z.object({
          op: z.enum(['upsert', 'remove']),
          styles: z.array(z.record(z.string(), z.unknown())).max(50).optional(),
          style: z.record(z.string(), z.unknown()).optional(),
          id: z.string().max(64).optional(),
        }),
      )
      .mutation(({ input }) => {
        const styles = (input.styles as never[]) ?? BUILTIN_LIST_STYLES;
        return {
          styles:
            input.op === 'remove'
              ? removeListStyle(styles as never, input.id ?? '')
              : upsertListStyle(styles as never, input.style as never),
        };
      }),
    outline: protectedProcedure
      .input(
        z.object({
          headings: z.array(z.object({ level: z.number().int().min(0).max(8) })).max(500),
          legal: z.boolean().optional(),
        }),
      )
      .mutation(({ input }) => ({ numbers: outlineNumber(input.headings, input.legal) })),
    abstractNum: protectedProcedure
      .input(
        z.object({
          def: z.record(z.string(), z.unknown()).optional(),
          galleryId: z.string().max(64).optional(),
          overrides: z.record(z.string(), z.number().int().min(0).max(9999)).optional(),
        }),
      )
      .mutation(({ input }) => ({
        xml: abstractNumXml(
          normalizeMultilevel(
            input.def ??
              MULTILEVEL_GALLERY.find((g) => g.id === input.galleryId) ??
              MULTILEVEL_GALLERY[0],
          ),
          0,
          Object.fromEntries(Object.entries(input.overrides ?? {}).map(([k, v]) => [Number(k), v])),
        ),
      })),
    parseAbstractNum: protectedProcedure
      .input(z.object({ xml: z.string().max(200000) }))
      .mutation(({ input }) => parseAbstractNumXml(input.xml)),
  }),
  /** References §7 (docs/plans/document-references.md). */
  references: t.router({
    catalogue: protectedProcedure.query(() => ({
      tocStyles: TOC_STYLES,
      tocGallery: TOC_GALLERY,
      citationStyles: CITATION_STYLES,
      sourceTypes: SOURCE_TYPES,
      captionLabels: CAPTION_LABELS,
      authorityCategories: AUTHORITY_CATEGORIES,
    })),
    analyse: protectedProcedure
      .input(z.object({ doc: z.unknown(), tocOptions: z.unknown().optional(), noteOptions: z.unknown().optional() }))
      .input(
        z.object({
          doc: z.unknown(),
          tocOptions: z.unknown().optional(),
          noteOptions: z.unknown().optional(),
        }),
      )
      .mutation(({ input }) =>
        analyseReferences(
          input.doc as never,
          normalizeTocOptions(input.tocOptions),
          normalizeNoteOptions(input.noteOptions),
        ),
      ),
    formatCitation: protectedProcedure
      .input(z.object({ source: z.unknown(), style: z.enum(CITATION_STYLES), pages: z.string().max(100).optional() }))
      .mutation(({ input }) => ({
        citation: formatCitation(normalizeSource(input.source), input.style, { pages: input.pages }),
      .input(
        z.object({
          source: z.unknown(),
          style: z.enum(CITATION_STYLES),
          pages: z.string().max(100).optional(),
        }),
      )
        citation: formatCitation(normalizeSource(input.source), input.style, {
          pages: input.pages,
      })),
    bibliography: protectedProcedure
      .input(z.object({ doc: z.unknown(), style: z.enum(CITATION_STYLES) }))
      .mutation(({ input }) => ({ entries: bibliographyEntries(input.doc as never, input.style) })),
    convertNotes: protectedProcedure
      .input(z.object({ doc: z.unknown(), to: z.enum(['footnote', 'endnote']), ids: z.array(z.string().max(100)).max(1000).optional() }))
      .mutation(({ input }) => convertNotes(input.doc as never, input.to, input.ids)),
    concordance: protectedProcedure
      .input(z.object({ doc: z.unknown(), concordance: z.string().max(100000) }))
      .mutation(({ input }) => ({ marks: concordanceMarks(input.doc as never, input.concordance) })),
      .input(
        z.object({
          doc: z.unknown(),
          to: z.enum(['footnote', 'endnote']),
          ids: z.array(z.string().max(100)).max(1000).optional(),
        }),
      )
      .mutation(({ input }) => ({
        marks: concordanceMarks(input.doc as never, input.concordance),
      })),
  }),
  tools: protectedProcedure.query(() => toolVersions()),

  state: t.router({
    get: protectedProcedure
      .input(z.object({ fileKey: fileKeyInput }))
      .query(async ({ ctx, input }) => {
        const db = requireDb();
        const [row] = await db
          .select()
          .from(documentStates)
          .where(
            and(
              eq(documentStates.userId, ctx.session.user.id),
              eq(documentStates.fileKey, input.fileKey),
            ),
          )
          .limit(1);
        return row ? rowToState(row) : null;
      }),
    save: protectedProcedure
      .input(
        z.object({
          fileKey: fileKeyInput,
          state: stateInput,
          baseUpdatedAt: z.string().max(64).optional(),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        if (JSON.stringify(input.state).length > MAX_STATE_BYTES) {
          throw new TRPCError({ code: 'PAYLOAD_TOO_LARGE', message: 'Document state too large' });
        }
        const db = requireDb();
        if (input.baseUpdatedAt) {
          const [row] = await db
            .select({ updatedAt: documentStates.updatedAt })
            .from(documentStates)
            .where(
              and(
                eq(documentStates.userId, ctx.session.user.id),
                eq(documentStates.fileKey, input.fileKey),
              ),
            )
            .limit(1);
          assertWriteBaseCurrent(input.baseUpdatedAt, row?.updatedAt);
        }
        const updatedAt = new Date();
        const values = {
          userId: ctx.session.user.id,
          fileKey: input.fileKey,
          title: input.state.title,
          mode: input.state.mode,
          content: input.state.doc ?? null,
          sourceText: input.state.source,
          settings: {
            pageSetup: input.state.pageSetup,
            comments: input.state.comments,
            styles: normalizeCustomStyles(input.state.styles),
            styleSets: normalizeStyleSets(input.state.styleSets),
            activeStyleSetId: input.state.activeStyleSetId ?? null,
          },
          updatedAt,
        };
        await db
          .insert(documentStates)
          .values(values)
          .onConflictDoUpdate({
            target: [documentStates.userId, documentStates.fileKey],
            set: {
              title: values.title,
              mode: values.mode,
              content: values.content,
              sourceText: values.sourceText,
              settings: values.settings,
              updatedAt,
            },
          });
        return { updatedAt: updatedAt.toISOString() };
      }),
    delete: protectedProcedure
      .input(z.object({ fileKey: fileKeyInput }))
      .mutation(async ({ ctx, input }) => {
        const db = requireDb();
        const deleted = await db
          .delete(documentStates)
          .where(
            and(
              eq(documentStates.userId, ctx.session.user.id),
              eq(documentStates.fileKey, input.fileKey),
            ),
          )
          .returning({ id: documentStates.id });
        return { deleted: deleted.length > 0 };
      }),
    list: protectedProcedure.query(async ({ ctx }) => {
      const db = requireDb();
      const rows = await db
        .select({
          fileKey: documentStates.fileKey,
          title: documentStates.title,
          mode: documentStates.mode,
          updatedAt: documentStates.updatedAt,
        })
        .from(documentStates)
        .where(eq(documentStates.userId, ctx.session.user.id))
        .orderBy(desc(documentStates.updatedAt))
        .limit(100);
      return rows.map((row) => ({
        fileKey: row.fileKey,
        title: row.title,
        mode: row.mode as z.infer<typeof stateInput>['mode'],
        updatedAt: row.updatedAt.toISOString(),
      }));
    }),
  }),

  convert: protectedProcedure
    .input(
      z.object({
        from: z.enum(PANDOC_FORMATS),
        to: z.enum([...PANDOC_FORMATS, 'pdf']),
        input: z.string().max(MAX_UPLOAD_BASE64),
        inputBase64: z.boolean().default(false),
        standalone: z.boolean().default(false),
      }),
    )
    .mutation(async ({ input }) => {
      const bytes = input.inputBase64
        ? Buffer.from(input.input, 'base64')
        : Buffer.from(input.input, 'utf8');
      try {
        if (input.to === 'pdf') {
          const { pdf } = await convertToPdf(input.from, bytes);
          return {
            format: 'pdf' as const,
            text: null,
            dataBase64: pdf.toString('base64'),
            bytes: pdf.length,
          };
        }
        const output = await pandocConvert({
          from: input.from,
          to: input.to,
          input: bytes,
          standalone: input.standalone,
        });
        return isBinaryPandocFormat(input.to)
          ? {
              format: input.to,
              text: null,
              dataBase64: output.toString('base64'),
              bytes: output.length,
            }
          : {
              format: input.to,
              text: output.toString('utf8'),
              dataBase64: null,
              bytes: output.length,
            };
      } catch (error) {
        throw toolError(error);
      }
    }),

  compileTypst: protectedProcedure
    .input(z.object({ source: z.string().max(2_000_000), pageSetup: pageSetupInput.optional() }))
    .mutation(async ({ input }) => {
      try {
        const source = input.pageSetup
          ? withTypstPreamble(input.source, input.pageSetup)
          : input.source;
        const { pdf, warnings } = await typstCompile(source);
        return { dataBase64: pdf.toString('base64'), bytes: pdf.length, warnings };
      } catch (error) {
        throw toolError(error);
      }
    }),

  readFile: hostProcedure
    .input(z.object({ path: z.string().min(1).max(1024) }))
    .query(async ({ ctx, input }) => {
      const host = await effectiveHost(ctx.session.user.id);
      if (host.kind === 'ssh') {
        const ext = assertDocumentPath(input.path);
        const { rel, bytes } = await remoteReadBytes(host, input.path, MAX_FILE_BYTES);
        return BINARY_EXTENSIONS.has(ext)
          ? { path: rel, text: null, dataBase64: bytes.toString('base64'), bytes: bytes.length }
          : { path: rel, text: bytes.toString('utf8'), dataBase64: null, bytes: bytes.length };
      }
      const { abs, rel } = resolveWorkspacePath(input.path);
      const ext = assertDocumentPath(rel);
      await assertWorkspacePathAllowed(abs, { forbidInternalDirs: true });
      let bytes: Buffer;
      try {
        const info = await stat(abs);
        if (info.isDirectory()) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: `Is a directory: ${rel}` });
        }
        if (info.size > MAX_FILE_BYTES) {
          throw new TRPCError({
            code: 'PAYLOAD_TOO_LARGE',
            message: `File larger than 64 MB: ${rel}`,
          });
        }
        bytes = await readFile(abs);
      } catch (error) {
        if (error instanceof TRPCError) throw error;
        const code = (error as NodeJS.ErrnoException)?.code;
        throw new TRPCError({
          code: code === 'ENOENT' ? 'NOT_FOUND' : 'INTERNAL_SERVER_ERROR',
          message: code === 'ENOENT' ? `Not found: ${rel}` : `Could not read ${rel}`,
        });
      }
      return BINARY_EXTENSIONS.has(ext)
        ? { path: rel, text: null, dataBase64: bytes.toString('base64'), bytes: bytes.length }
        : { path: rel, text: bytes.toString('utf8'), dataBase64: null, bytes: bytes.length };
    }),

  writeFile: hostProcedure
    .input(
      z.object({
        path: z.string().min(1).max(1024),
        text: z.string().max(2_000_000).optional(),
        dataBase64: z.string().max(MAX_UPLOAD_BASE64).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const host = await effectiveHost(ctx.session.user.id);
      if (host.kind === 'ssh') {
        assertDocumentPath(input.path);
        const bytes =
          input.dataBase64 !== undefined
            ? Buffer.from(input.dataBase64, 'base64')
            : Buffer.from(input.text ?? '', 'utf8');
        if (bytes.length > MAX_FILE_BYTES)
          throw new TRPCError({ code: 'PAYLOAD_TOO_LARGE', message: 'File too large' });
        const written = await remoteWriteBytes(host, input.path, bytes);
        return { path: written.rel, bytes: written.bytes };
      }
      const { abs, rel } = resolveWorkspacePath(input.path);
      assertDocumentPath(rel);
      await assertWorkspacePathAllowed(abs, { forbidInternalDirs: true });
      const bytes =
        input.dataBase64 !== undefined
          ? Buffer.from(input.dataBase64, 'base64')
          : Buffer.from(input.text ?? '', 'utf8');
      if (bytes.length > MAX_FILE_BYTES) {
        throw new TRPCError({ code: 'PAYLOAD_TOO_LARGE', message: 'File too large' });
      }
      await mkdir(path.dirname(abs), { recursive: true });
      await writeFile(abs, bytes);
      return { path: rel, bytes: bytes.length };
    }),

  /** Store an uploaded document under uploads/ (never overwrites). */
  upload: hostProcedure
    .input(
      z.object({
        name: z.string().min(1).max(255),
        dataBase64: z.string().min(1).max(MAX_UPLOAD_BASE64),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const base = path
        .basename(input.name)
        .replace(/[^\w.\- ]+/g, '_')
        .replace(/^\.+/, '');
      const ext = extensionOf(base);
      if (!DOCUMENT_EXTENSIONS.has(ext)) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: `Unsupported document type: ${base}` });
      }
      const bytes = Buffer.from(input.dataBase64, 'base64');
      if (bytes.length === 0 || bytes.length > MAX_FILE_BYTES) {
        throw new TRPCError({ code: 'PAYLOAD_TOO_LARGE', message: 'Upload too large' });
      }
      const host = await effectiveHost(ctx.session.user.id);
      if (host.kind === 'ssh') {
        const stem = base.slice(0, base.length - ext.length - 1) || 'document';
        for (let attempt = 0; attempt < 1000; attempt += 1) {
          const candidate = attempt === 0 ? base : `${stem}-${attempt}.${ext}`;
          const rel = `uploads/${candidate}`;
          if (await remoteExists(host, rel)) continue;
          const written = await remoteWriteBytes(host, rel, bytes, true);
          return { path: written.rel, bytes: written.bytes };
        }
        throw new TRPCError({ code: 'CONFLICT', message: 'Could not find a free upload name' });
      }
      const dir = resolveWorkspacePath('uploads');
      await assertWorkspacePathAllowed(dir.abs, { forbidInternalDirs: true });
      await mkdir(dir.abs, { recursive: true });
      const stem = base.slice(0, base.length - ext.length - 1) || 'document';
      for (let attempt = 0; attempt < 1000; attempt += 1) {
        const candidate = attempt === 0 ? base : `${stem}-${attempt}.${ext}`;
        const { abs, rel } = resolveWorkspacePath(`uploads/${candidate}`);
        try {
          await writeFile(abs, bytes, { flag: 'wx' });
          return { path: rel, bytes: bytes.length };
        } catch (error) {
          if ((error as NodeJS.ErrnoException)?.code === 'EEXIST') continue;
          throw error;
        }
      }
      throw new TRPCError({ code: 'CONFLICT', message: 'Could not find a free upload name' });
    }),
  /** Sections, Headers & Footers (docs/plans/document-sections.md); pure. */
  sections: sectionsProcedures,
  /** Printing §18 (docs/plans/document-printing.md); auto-MCP. */
  printing: printingProcedures,
  /** References §7 (docs/plans/document-references.md). */
  references: referencesProcedures,
  /** Design tab themes/background (docs/plans/document-design.md). */
  design: designProcedures,
});
