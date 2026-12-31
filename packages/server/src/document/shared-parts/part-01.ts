/** Part 1 of 2 — split from ../shared.ts; entry re-exports all parts. */
import path from 'node:path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { DEFAULT_PAGE_SETUP, type PageSetup, type TiptapNode } from '@dockflow/lib/document-types';
import { BORDER_ART } from '@dockflow/plugin-document/functions/design';
import { applyStyleSet } from '@dockflow/plugin-document/functions/style-sets/apply-style-set';
import { BUILTIN_STYLE_SETS } from '@dockflow/plugin-document/functions/style-sets/builtin-style-sets';
import { clearDirectFormatting } from '@dockflow/plugin-document/functions/style-sets/clear-direct-formatting';
import { clearStyleKeepingDirect } from '@dockflow/plugin-document/functions/style-sets/clear-style-keeping-direct';
import { nextStyleId } from '@dockflow/plugin-document/functions/style-sets/next-style-id';
import { normalizeStyleSets } from '@dockflow/plugin-document/functions/style-sets/normalize-style-sets';
import { parseStylesXml } from '@dockflow/plugin-document/functions/style-sets/parse-styles-xml';
import { resetToStyleSet } from '@dockflow/plugin-document/functions/style-sets/reset-to-style-set';
import { resolveWithDirect } from '@dockflow/plugin-document/functions/style-sets/resolve-with-direct';
import { saveAsStyleSet } from '@dockflow/plugin-document/functions/style-sets/save-as-style-set';
import type { DocumentStyleSet } from '@dockflow/plugin-document/functions/style-sets/style-set-types';
import { stylesXml } from '@dockflow/plugin-document/functions/style-sets/styles-xml';
import { visibleStyles } from '@dockflow/plugin-document/functions/style-sets/visible-styles';
import { withStyleSeparator } from '@dockflow/plugin-document/functions/style-sets/with-style-separator';
import {
  DOCUMENT_STYLES,
  normalizeCustomStyles,
  styleCatalogue,
} from '@dockflow/plugin-document/functions/styles';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { jsonValueInput } from '../../bounded-json';
import type { documentStates } from '../../db/document-schema';
import { readValidatedPayload } from '../../db/read-validated-payload';
import { DocumentToolError } from '../../document-tools';
import { extractPdfText } from '../../extract-pdf-text';
import { extractedTextToTiptap } from '../../extracted-text-to-tiptap';
import { fillPdfForm } from '../../fill-pdf-form';
import { jsonValueWithinBytes } from '../../json-value-within-bytes';
import { listPdfFormFields } from '../../list-pdf-form-fields';
import { mergePdfs } from '../../merge-pdfs';
import { pdfPageCount } from '../../pdf-page-count';
import { protectedProcedure, t } from '../../procedure';
import { redactCover } from '../../redact-cover';
import { redactRasterized } from '../../redact-rasterized';
import { reorderPdfPages } from '../../reorder-pdf-pages';
import { rotatePdfPage } from '../../rotate-pdf-page';
import { splitPdf } from '../../split-pdf';
import { tiptapToTypst, typstToTiptap, withTypstPreamble } from '../../tiptap-typst';

export const MAX_FILE_BYTES = 64 * 1024 * 1024;
export const MAX_UPLOAD_BASE64 = 48 * 1024 * 1024; // ~36 MB decoded
export const MAX_STATE_BYTES = 4 * 1024 * 1024;

// Mirrors the client's canonical registry (#1818): readable document
// formats from packages/client/src/lib/file-types.ts. Kept as a literal
// set server-side; the file-types gate test pins the two equal.
export const DOCUMENT_EXTENSIONS = new Set([
  'docx',
  'docm',
  'dotx',
  'dotm',
  'odt',
  'pdf',
  'html',
  'htm',
  'txt',
  'md',
  'markdown',
  'tex',
  'typ',
]);
export const BINARY_EXTENSIONS = new Set(['docx', 'docm', 'dotx', 'dotm', 'odt', 'pdf']);

export function extensionOf(rel: string): string {
  const base = path.posix.basename(rel);
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : '';
}

export function assertDocumentPath(rel: string): string {
  const ext = extensionOf(rel);
  if (!DOCUMENT_EXTENSIONS.has(ext)) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: `Not a document file: ${rel}` });
  }
  return ext;
}

export function toolError(error: unknown): TRPCError {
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

export const headerFooterZonesInput = z.object({
  left: z.string().max(500),
  center: z.string().max(500),
  right: z.string().max(500),
});
export const headerFooterVariantInput = z.object({
  header: headerFooterZonesInput,
  footer: headerFooterZonesInput,
});
export const headerFooterInput = z.object({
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

export const themeColourInput = z.string().regex(/^#[0-9a-f]{6}$/i);
export const designInput = z.object({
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

export const pageSetupInput = z.object({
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

export const commentInput = z.object({
  id: z.string().max(64),
  quote: z.string().max(2000),
  text: z.string().max(10_000),
  author: z.string().max(200),
  createdAt: z.string().max(64),
  resolved: z.boolean(),
});

export const stateInput = z.object({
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

const storedSettingsSchema = z.object({
  pageSetup: pageSetupInput.optional(),
  comments: z.array(commentInput).max(1000).optional(),
  styles: z.unknown().optional(),
  styleSets: z.unknown().optional(),
  activeStyleSetId: z.string().max(80).nullable().optional(),
});

/**
 * Read a stored document state with zod validation on read
 * (database.md §3): content and settings must satisfy the same shapes
 * the write path enforces; a corrupt payload fails closed instead of
 * silently resetting page setup/comments on the next save.
 */
export function rowToState(row: typeof documentStates.$inferSelect) {
  const settings = readValidatedPayload(
    'document_states.settings',
    row.schemaVersion,
    row.settings ?? {},
    storedSettingsSchema,
  );
  const doc = readValidatedPayload(
    'document_states.content',
    row.schemaVersion,
    row.content ?? null,
    jsonValueInput.nullable(),
  ) as unknown;
  return {
    mode: row.mode as z.infer<typeof stateInput>['mode'],
    doc,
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

export const fileKeyInput = z.string().min(1).max(512);

// ---------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// PDF operations + Typst serialization (server processing phase 1)
// ---------------------------------------------------------------------------

export const pdfDataInput = z.string().min(1).max(MAX_UPLOAD_BASE64);

export function decodePdf(dataBase64: string): Buffer {
  const bytes = Buffer.from(dataBase64, 'base64');
  const head = bytes.subarray(0, 1024).toString('latin1');
  if (!head.includes('%PDF-')) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Not a PDF file' });
  }
  return bytes;
}

export async function pdfResult(operation: () => Promise<Uint8Array>) {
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

export const redactRectInput = z.object({
  page: z.number().int().min(1).max(100_000),
  x: z.number().min(-0.1).max(1.1),
  y: z.number().min(-0.1).max(1.1),
  w: z.number().min(0).max(1.1),
  h: z.number().min(0).max(1.1),
});

export const pdfProcedures = t.router({
  inspect: protectedProcedure
    .input(z.object({ dataBase64: pdfDataInput }))
    .mutation(async ({ input }) => {
      const bytes = decodePdf(input.dataBase64);
      try {
        const [pageCount, fields] = await Promise.all([
          pdfPageCount(bytes),
          listPdfFormFields(bytes).catch((error: unknown) => {
            ignoreCaughtError(
              'inspect in shared parts',
              error,
              'optional status query; the fallback reports unknown',
            );
            return [];
          }),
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

export const typstProcedures = t.router({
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

export const customStylesInput = z.array(z.unknown()).max(200).optional().default([]);

export function resolveStyleSetInput(input: {
  setId?: string | undefined;
  set?: unknown;
}): DocumentStyleSet {
  const builtin = BUILTIN_STYLE_SETS.find((set) => set.id === input.setId);
  if (builtin) return builtin;
  const saved = normalizeStyleSets(input.set ? [input.set] : [])[0];
  if (saved) return saved;
  throw new TRPCError({ code: 'BAD_REQUEST', message: 'Unknown style set' });
}

/** Styles & style sets (§13, .agents/requirements/document-style-sets.md). */
export const stylesProcedures = t.router({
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

export function asTiptapNode(value: unknown): TiptapNode {
  if (value && typeof value === 'object' && typeof (value as TiptapNode).type === 'string') {
    return value as TiptapNode;
  }
  return { type: 'doc', content: [] };
}

export function pageSetupFrom(value: unknown): PageSetup {
  const overrides = value && typeof value === 'object' ? (value as Partial<PageSetup>) : {};
  return { ...DEFAULT_PAGE_SETUP, ...overrides };
}
