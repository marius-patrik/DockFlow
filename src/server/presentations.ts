import { TRPCError } from '@trpc/server';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { presentations } from '../db/schema';
import {
  addAnimation,
  animationPane,
  animationsCatalogue,
  animationTags,
  animationTimingSummary,
  changeAnimation,
  copyAnimationsToSlide,
  paintAnimations,
  patchAnimation,
  removeAllAnimations,
  removeAnimation,
  reorderAnimation,
  shapePlayback,
} from '../lib/slide-animations';
import {
  clipboardPreview,
  PASTE_MODES,
  parseClipboardPayload,
  pastePayload,
  slideClipboardPayloadSchema,
} from '../lib/slide-clipboard';
import {
  addComment,
  applyWordArt,
  commentCounts,
  commentsTextCatalogue,
  deleteComment,
  linearToProfessional,
  makeEquationShape,
  makeFieldShape,
  makeOleShape,
  makeTextBox,
  makeWordArtShape,
  oleVerdict,
  renderField,
  replyToComment,
  resolveHeaderFooter,
  searchEmoji,
  setCommentResolved,
  symbolFromCode,
} from '../lib/slide-comments-text';
import {
  applyBackgroundFill,
  applyColorVariant,
  applyDesignIdea,
  applyThemeScope,
  backgroundStyleFill,
  DESIGN_THEMES,
  designCatalogue,
  designIdeas,
  parseThemeXml,
  resetSlideBackground,
  resizeDeck,
  saveCustomTheme,
  themeToXml,
} from '../lib/slide-design';
import {
  alignShapes,
  distributeShapes,
  groupShapes,
  makeGalleryShape,
  QUICK_STYLES,
  quickStylePatch,
  rotateShapes,
  SHAPE_CATEGORIES,
  SHAPE_GALLERY,
  ungroupShapes,
} from '../lib/slide-drawing';
import {
  autoCorrectText,
  DEFAULT_AUTOCORRECT,
  EDITING_CATALOGUE,
  findSlideText,
  replaceSlideMatches,
} from '../lib/slide-editing';
import {
  cleanSlideDeck,
  inspectSlideDeck,
  slideDeckInfo,
  sortRecentPresentations,
} from '../lib/slide-file';
import {
  changeCase,
  clearFormatting,
  deckFonts,
  FONT_CATALOGUE,
  FONT_SIZES,
  missingFonts,
  stepFontSize,
} from '../lib/slide-font';
import {
  actionVerdict,
  chartToGrid,
  gridToChart,
  illustrationsCatalogue,
  makeGalleryChartShape,
  makeIconShape,
  makeSmartArtShape,
  makeZoomShape,
  normaliseLink,
  resolveLink,
  searchIcons,
} from '../lib/slide-illustrations';
import {
  buildPhotoAlbumDeck,
  drawnTableShape,
  evaluateSheetCells,
  ICON_PICTURES,
  makeEmbeddedSheetShape,
  makeIconPicture,
  makeInsertTable,
  makePicturePlaceholder,
  makePictureShape,
  ONLINE_PICTURE_PROVIDERS,
  parseOnlinePictureResults,
  replacePicture,
  STOCK_CATEGORIES,
  searchStockImages,
  TABLE_GRID_COLS,
  TABLE_GRID_ROWS,
} from '../lib/slide-insert';
import {
  applyLayoutDefToSlide,
  applyMaster,
  applyMasterBackgroundStyle,
  applyMasterTheme,
  deleteLayout,
  deleteMaster,
  deleteUnusedMasters,
  duplicateLayout,
  duplicateMaster,
  ensureMasters,
  insertLayout,
  insertMaster,
  insertPlaceholder,
  masterCatalogue,
  mastersSummary,
  movePlaceholder,
  propagateMaster,
  removePlaceholder,
  renameLayout,
  renameMaster,
  setLayoutGallery,
  setMasterPreserve,
  setPlaceholderPrompt,
  updateHandoutMaster,
  updateNotesMaster,
} from '../lib/slide-masters';
import {
  breakMediaLink,
  captionAt,
  classifyMediaSource,
  makeMediaShape,
  mediaCatalogue,
  mediaInventory,
  parseWebVtt,
  playbackPlan,
  searchStockVideos,
  svgToShapes,
} from '../lib/slide-media';
import {
  type SlideDeck,
  slideAnimationEntrySchema,
  slideBackgroundFillSchema,
  slideCaptionCueSchema,
  slideDeckSchema,
  slideRecordSettingsSchema,
  slideRecordStrokeSchema,
  slideReviewSettingsSchema,
  slideSchema,
  slideShapeSchema,
  slideShowSettingsSchema,
  slideThemeSchema,
  slideTransitionSchema,
  slideViewSettingsSchema,
} from '../lib/slide-model';
import { slideStatistics } from '../lib/slide-operations';
import {
  BULLET_GALLERY,
  convertParagraphsToSmartArt,
  convertSmartArtToParagraphs,
  LINE_SPACING_PRESETS,
  NUMBER_STYLES,
  paragraphLines,
  shiftListLevels,
  smartArtConversionPreview,
} from '../lib/slide-paragraph';
import {
  addRecordStroke,
  captionsFromTranscript,
  clearNarration,
  clearRecordInk,
  clearRecordTiming,
  editCaption,
  exportVideoPlan,
  normalizeRecordSettings,
  recordCatalogue,
  recordSummary,
  setCaptions,
  setNarration,
} from '../lib/slide-record';
import {
  accessibilityCheck,
  addAutoCorrect,
  addToDictionary,
  applyAutoCorrect,
  changeSpelling,
  checkSpelling,
  cleanDocument,
  deleteReviewComment,
  deleteReviewInk,
  editorCheck,
  endReview,
  fixReadingOrder,
  ignoreWord,
  newReviewComment,
  nextComment,
  normalizeReviewSettings,
  resolveAllRevisions,
  resolveRevision,
  reviewCatalogue,
  reviewStatistics,
  reviewSummary,
  setAltText,
  startCompare,
  thesaurusLookup,
  translateDeck,
  translateText,
} from '../lib/slide-review';
import {
  clearTimings,
  copyCustomShow,
  createCustomShow,
  editCustomShow,
  normalizeShowSettings,
  presenterModel,
  rehearseKeep,
  removeCustomShow,
  showCatalogue,
  showSequence,
  showSummary,
} from '../lib/slide-show';
import { createDeckFromTemplate, searchSlideTemplates } from '../lib/slide-templates';
import {
  applyTransition,
  applyTransitionToAll,
  applyTransitionToSection,
  morphPairing,
  normalizeTransition,
  paintTransition,
  removeTransition,
  transitionPlan,
  transitionSummary,
  transitionsCatalogue,
} from '../lib/slide-transitions';
import {
  addGuide,
  addSection,
  deleteGuide,
  GRAYSCALE_SETTINGS,
  moveGuide,
  moveSection,
  moveSlide,
  normalizeViewSettings,
  outlineDemote,
  outlineLines,
  outlinePromote,
  recolourGuide,
  removeSection,
  renameSection,
  sectionList,
  setSectionCollapsed,
  setShapeGrayscale,
  sorterCells,
  statusBarModel,
  viewCatalogue,
  viewSummary,
  zoomLinks,
} from '../lib/slide-view';
import { assertWriteBaseCurrent } from './assert-write-base-current';
import { decodeBase64WithCap } from './decode-base64-with-cap';
import { fetchUpstream } from './fetch-upstream';
import { protectedProcedure, requireDb, t } from './procedure';
import { exportDeckToPdf } from './slide-pdf';
import { exportDeckToPptx, importPptxToDeck } from './slide-pptx';

const MAX_PPTX_BYTES = 64 * 1024 * 1024;
const nameInput = z.string().trim().min(1).max(300);

function toClient(row: typeof presentations.$inferSelect) {
  return {
    id: row.id,
    name: row.name,
    deck: slideDeckSchema.parse(row.deck),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Slide presentations. Every procedure is an MCP tool automatically. */
export const presentationsRouter = t.router({
  list: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    const rows = await db
      .select()
      .from(presentations)
      .where(eq(presentations.userId, ctx.session.user.id))
      .orderBy(desc(presentations.updatedAt));
    return sortRecentPresentations(
      rows.map((r) => {
        const deck = slideDeckSchema.parse(r.deck);
        const info = slideDeckInfo(deck);
        return {
          id: r.id,
          name: r.name,
          createdAt: r.createdAt.toISOString(),
          updatedAt: r.updatedAt.toISOString(),
          pinned: deck.pinned,
          final: deck.final,
          slideCount: info.slideCount,
          sizeBytes: info.sizeBytes,
        };
      }),
    );
  }),
  get: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const [row] = await db
        .select()
        .from(presentations)
        .where(and(eq(presentations.id, input.id), eq(presentations.userId, ctx.session.user.id)))
        .limit(1);
      if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Presentation not found' });
      return toClient(row);
    }),
  create: protectedProcedure
    .input(z.object({ name: nameInput, deck: slideDeckSchema }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [row] = await db
        .insert(presentations)
        .values({ userId: ctx.session.user.id, name: input.name, deck: input.deck })
        .returning();
      return toClient(row);
    }),
  update: protectedProcedure
    .input(
      z.object({
        id: z.number().int(),
        name: nameInput.optional(),
        deck: slideDeckSchema.optional(),
        baseUpdatedAt: z.string().max(64).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      if (input.baseUpdatedAt) {
        const [current] = await db
          .select({ updatedAt: presentations.updatedAt })
          .from(presentations)
          .where(and(eq(presentations.id, input.id), eq(presentations.userId, ctx.session.user.id)))
          .limit(1);
        assertWriteBaseCurrent(input.baseUpdatedAt, current?.updatedAt);
      }
      if (input.deck !== undefined) {
        const [existing] = await db
          .select({ deck: presentations.deck })
          .from(presentations)
          .where(and(eq(presentations.id, input.id), eq(presentations.userId, ctx.session.user.id)))
          .limit(1);
        if (!existing)
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Presentation not found' });
        const existingDeck = slideDeckSchema.parse(existing.deck);
        // Mark-as-final is read-only: only unmarking (final -> false with no
        // other content change is not required; unmark then edit) passes.
        if (existingDeck.final && input.deck.final)
          throw new TRPCError({
            code: 'FORBIDDEN',
            message: 'Presentation is marked as final; unmark it to edit',
          });
      }
      const [row] = await db
        .update(presentations)
        .set({
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.deck !== undefined ? { deck: input.deck } : {}),
          updatedAt: new Date(),
        })
        .where(and(eq(presentations.id, input.id), eq(presentations.userId, ctx.session.user.id)))
        .returning();
      if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Presentation not found' });
      return toClient(row);
    }),
  delete: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const deleted = await db
        .delete(presentations)
        .where(and(eq(presentations.id, input.id), eq(presentations.userId, ctx.session.user.id)))
        .returning({ id: presentations.id });
      if (deleted.length === 0) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Presentation not found' });
      }
      return { deleted: true };
    }),
  templates: protectedProcedure
    .input(z.object({ query: z.string().max(200).default('') }).prefault({}))
    .query(({ input }) =>
      searchSlideTemplates(input.query).map(({ slides, ...rest }) => ({
        ...rest,
        slideCount: slides.length,
      })),
    ),
  createFromTemplate: protectedProcedure
    .input(z.object({ templateId: z.string().max(100), save: z.boolean().default(true) }))
    .mutation(async ({ ctx, input }) => {
      let deck: SlideDeck;
      try {
        deck = createDeckFromTemplate(input.templateId);
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'Unknown template',
        });
      }
      if (!input.save) return { deck, presentation: null };
      const db = requireDb();
      const [row] = await db
        .insert(presentations)
        .values({ userId: ctx.session.user.id, name: deck.title, deck })
        .returning();
      return { deck, presentation: toClient(row) };
    }),
  duplicate: protectedProcedure
    .input(
      z.object({
        id: z.number().int().optional(),
        deck: slideDeckSchema.optional(),
        name: nameInput.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      let deck = input.deck;
      let name = input.name;
      if (!deck) {
        if (input.id === undefined)
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'id or deck required' });
        const [row] = await db
          .select()
          .from(presentations)
          .where(and(eq(presentations.id, input.id), eq(presentations.userId, ctx.session.user.id)))
          .limit(1);
        if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Presentation not found' });
        deck = slideDeckSchema.parse(row.deck);
        name ??= `${row.name} copy`;
      }
      name ??= `${deck.title} copy`;
      const copy = { ...deck, title: name };
      const [row] = await db
        .insert(presentations)
        .values({ userId: ctx.session.user.id, name, deck: copy })
        .returning();
      return toClient(row);
    }),
  statistics: protectedProcedure
    .input(z.object({ deck: slideDeckSchema }))
    .query(({ input }) => slideStatistics(input.deck)),
  exportPptx: protectedProcedure
    .input(z.object({ deck: slideDeckSchema }))
    .mutation(async ({ input }) => {
      const bytes = await exportDeckToPptx(input.deck);
      return {
        filename: `${input.deck.title.replace(/[^\w -]+/g, '').trim() || 'presentation'}.pptx`,
        dataBase64: bytes.toString('base64'),
        bytes: bytes.length,
      };
    }),
  importPptx: protectedProcedure
    .input(
      z.object({
        filename: z.string().max(300),
        dataBase64: z.string().max(Math.ceil(MAX_PPTX_BYTES * 1.4)),
        save: z.boolean().default(true),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const bytes = decodeBase64WithCap(input.dataBase64, MAX_PPTX_BYTES);
      let deck: SlideDeck;
      try {
        deck = await importPptxToDeck(bytes, input.filename);
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'Could not parse .pptx',
        });
      }
      if (!input.save) return { deck, presentation: null };
      const db = requireDb();
      const [row] = await db
        .insert(presentations)
        .values({ userId: ctx.session.user.id, name: deck.title, deck })
        .returning();
      return { deck, presentation: toClient(row) };
    }),
  info: protectedProcedure
    .input(z.object({ id: z.number().int().optional(), deck: slideDeckSchema.optional() }))
    .query(async ({ ctx, input }) => {
      if (input.deck) return { ...slideDeckInfo(input.deck), createdAt: null, updatedAt: null };
      if (input.id === undefined)
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'id or deck required' });
      const db = requireDb();
      const [row] = await db
        .select()
        .from(presentations)
        .where(and(eq(presentations.id, input.id), eq(presentations.userId, ctx.session.user.id)))
        .limit(1);
      if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Presentation not found' });
      return {
        ...slideDeckInfo(slideDeckSchema.parse(row.deck)),
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      };
    }),
  inspect: protectedProcedure
    .input(z.object({ deck: slideDeckSchema }))
    .query(({ input }) => inspectSlideDeck(input.deck)),
  clean: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        kind: z.enum([
          'notes',
          'hidden-slide',
          'hidden-shape',
          'off-slide',
          'hyperlink',
          'missing-alt-text',
          'embedded-image',
          'property',
        ]),
      }),
    )
    .mutation(({ input }) => {
      const deck = cleanSlideDeck(input.deck, input.kind);
      return { deck, findings: inspectSlideDeck(deck) };
    }),
  setPinned: protectedProcedure
    .input(z.object({ id: z.number().int(), pinned: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [existing] = await db
        .select()
        .from(presentations)
        .where(and(eq(presentations.id, input.id), eq(presentations.userId, ctx.session.user.id)))
        .limit(1);
      if (!existing) throw new TRPCError({ code: 'NOT_FOUND', message: 'Presentation not found' });
      const deck = { ...slideDeckSchema.parse(existing.deck), pinned: input.pinned };
      // Pinning is list metadata: keep updatedAt so recency order is honest.
      const [row] = await db
        .update(presentations)
        .set({ deck, updatedAt: existing.updatedAt })
        .where(and(eq(presentations.id, input.id), eq(presentations.userId, ctx.session.user.id)))
        .returning();
      return toClient(row);
    }),
  clearRecent: protectedProcedure.mutation(async ({ ctx }) => {
    const db = requireDb();
    const rows = await db
      .select()
      .from(presentations)
      .where(eq(presentations.userId, ctx.session.user.id));
    const unpinned = rows.filter((r) => !slideDeckSchema.parse(r.deck).pinned);
    for (const row of unpinned) {
      await db
        .delete(presentations)
        .where(and(eq(presentations.id, row.id), eq(presentations.userId, ctx.session.user.id)));
    }
    return { removed: unpinned.length, keptPinned: rows.length - unpinned.length };
  }),
  rename: protectedProcedure
    .input(z.object({ id: z.number().int(), name: nameInput }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [existing] = await db
        .select()
        .from(presentations)
        .where(and(eq(presentations.id, input.id), eq(presentations.userId, ctx.session.user.id)))
        .limit(1);
      if (!existing) throw new TRPCError({ code: 'NOT_FOUND', message: 'Presentation not found' });
      const deck = { ...slideDeckSchema.parse(existing.deck), title: input.name };
      const [row] = await db
        .update(presentations)
        .set({ name: input.name, deck, updatedAt: new Date() })
        .where(and(eq(presentations.id, input.id), eq(presentations.userId, ctx.session.user.id)))
        .returning();
      return toClient(row);
    }),
  saveAs: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        name: nameInput,
        format: z.enum(['dockflow', 'pptx', 'pdf']).default('dockflow'),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const deck = { ...input.deck, title: input.name };
      const safe = input.name.replace(/[^\w -]+/g, '').trim() || 'presentation';
      if (input.format === 'pptx') {
        const bytes = await exportDeckToPptx(deck);
        return {
          format: input.format,
          filename: `${safe}.pptx`,
          dataBase64: bytes.toString('base64'),
          bytes: bytes.length,
          presentation: null,
        };
      }
      if (input.format === 'pdf') {
        const bytes = await exportDeckToPdf(deck);
        return {
          format: input.format,
          filename: `${safe}.pdf`,
          dataBase64: bytes.toString('base64'),
          bytes: bytes.length,
          presentation: null,
        };
      }
      const db = requireDb();
      const [row] = await db
        .insert(presentations)
        .values({ userId: ctx.session.user.id, name: input.name, deck })
        .returning();
      return {
        format: input.format,
        filename: input.name,
        dataBase64: null,
        bytes: 0,
        presentation: toClient(row),
      };
    }),
  /** Validate a clipboard payload string (slice 5). */
  clipboardProbe: protectedProcedure
    .input(z.object({ text: z.string().max(20_000_000) }))
    .query(({ input }) => {
      const payload = parseClipboardPayload(input.text);
      return payload
        ? { valid: true, kind: payload.kind, preview: clipboardPreview(payload) }
        : { valid: false, kind: null, preview: null };
    }),
  /** Paste Special server-side: apply a payload to a deck (slice 5). */
  paste: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        slideIndex: z.number().int().min(0).default(0),
        payload: slideClipboardPayloadSchema,
        mode: z.enum(PASTE_MODES as [string, ...string[]]).default('keep-source'),
      }),
    )
    .mutation(({ input }) =>
      pastePayload(
        input.deck,
        input.slideIndex,
        input.payload,
        input.mode as (typeof PASTE_MODES)[number],
      ),
    ),
  /** Font catalogue + size ladder (slice 6, §2.3). */
  fontCatalogue: protectedProcedure.query(() => ({
    fonts: [...FONT_CATALOGUE],
    sizes: [...FONT_SIZES],
  })),
  /** Deck fonts + missing-font substitution report (slice 6). */
  missingFonts: protectedProcedure
    .input(z.object({ deck: slideDeckSchema }))
    .query(({ input }) => ({ fonts: deckFonts(input.deck), missing: missingFonts(input.deck) })),
  /** Apply a character-format patch to one shape, server-side (slice 6). */
  applyCharacterFormat: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        slideId: z.string().max(64),
        shapeId: z.string().max(64),
        patch: slideShapeSchema.partial(),
      }),
    )
    .mutation(({ input }) => ({
      deck: {
        ...input.deck,
        slides: input.deck.slides.map((slide) =>
          slide.id === input.slideId
            ? {
                ...slide,
                shapes: slide.shapes.map((shape) =>
                  shape.id === input.shapeId ? { ...shape, ...input.patch, id: shape.id } : shape,
                ),
              }
            : slide,
        ),
      },
    })),
  changeCase: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        slideId: z.string().max(64),
        shapeId: z.string().max(64),
        mode: z.enum(['sentence', 'lower', 'upper', 'capitalize', 'toggle']),
      }),
    )
    .mutation(({ input }) => ({
      deck: {
        ...input.deck,
        slides: input.deck.slides.map((slide) =>
          slide.id === input.slideId
            ? {
                ...slide,
                shapes: slide.shapes.map((shape) =>
                  shape.id === input.shapeId
                    ? { ...shape, text: changeCase(shape.text, input.mode) }
                    : shape,
                ),
              }
            : slide,
        ),
      },
    })),
  clearFormatting: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        slideId: z.string().max(64),
        shapeId: z.string().max(64),
      }),
    )
    .mutation(({ input }) => ({
      deck: {
        ...input.deck,
        slides: input.deck.slides.map((slide) =>
          slide.id === input.slideId
            ? {
                ...slide,
                shapes: slide.shapes.map((shape) =>
                  shape.id === input.shapeId ? clearFormatting(shape, input.deck.theme) : shape,
                ),
              }
            : slide,
        ),
      },
    })),
  /** Bullet gallery, numbering styles, spacing presets (slice 7, §2.4). */
  paragraphCatalogue: protectedProcedure.query(() => ({
    bullets: BULLET_GALLERY.map((b) => ({ ...b })),
    numberStyles: NUMBER_STYLES,
    lineSpacingPresets: LINE_SPACING_PRESETS.map((p) => ({ ...p })),
    smartArtGroupings: ['grouped', 'flat', 'topOnly'] as const,
  })),
  /** Computed list markers + levels for one shape (slice 7). */
  listMarkers: protectedProcedure
    .input(z.object({ shape: slideShapeSchema }))
    .query(({ input }) => ({ lines: paragraphLines(input.shape) })),
  /** Apply a paragraph-format patch to one shape, server-side (slice 7). */
  applyParagraphFormat: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        slideId: z.string().max(64),
        shapeId: z.string().max(64),
        patch: slideShapeSchema.partial(),
      }),
    )
    .mutation(({ input }) => ({
      deck: {
        ...input.deck,
        slides: input.deck.slides.map((slide) =>
          slide.id === input.slideId
            ? {
                ...slide,
                shapes: slide.shapes.map((shape) =>
                  shape.id === input.shapeId ? { ...shape, ...input.patch, id: shape.id } : shape,
                ),
              }
            : slide,
        ),
      },
    })),
  /** Promote/demote list lines server-side (slice 7). */
  setListLevel: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        slideId: z.string().max(64),
        shapeId: z.string().max(64),
        lineIndexes: z.array(z.number().int().min(0)).max(500),
        delta: z.union([z.literal(1), z.literal(-1)]),
      }),
    )
    .mutation(({ input }) => ({
      deck: {
        ...input.deck,
        slides: input.deck.slides.map((slide) =>
          slide.id === input.slideId
            ? {
                ...slide,
                shapes: slide.shapes.map((shape) =>
                  shape.id === input.shapeId
                    ? {
                        ...shape,
                        listLevels: shiftListLevels(shape, input.lineIndexes, input.delta),
                      }
                    : shape,
                ),
              }
            : slide,
        ),
      },
    })),
  /** Convert to SmartArt (§2.4): paragraphs become nodes in place,
   * server-side; preview reports grouping/overflow before applying. */
  convertToSmartArt: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        slideId: z.string().max(64),
        shapeId: z.string().max(64),
        layoutId: z.string().max(64).default(''),
        grouping: z.enum(['grouped', 'flat', 'topOnly']).default('grouped'),
        maxItems: z.number().int().min(1).max(12).default(12),
        previewOnly: z.boolean().default(false),
      }),
    )
    .mutation(({ input }) => {
      const slide = input.deck.slides.find((s) => s.id === input.slideId);
      const shape = slide?.shapes.find((s) => s.id === input.shapeId);
      const options = {
        layoutId: input.layoutId || undefined,
        grouping: input.grouping,
        maxItems: input.maxItems,
      };
      const preview = shape ? smartArtConversionPreview(shape, options) : null;
      const patch = shape ? convertParagraphsToSmartArt(shape, options) : null;
      if (!shape || !preview || !patch) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Shape has no paragraphs to convert to SmartArt',
        });
      }
      return {
        preview,
        deck: input.previewOnly
          ? input.deck
          : {
              ...input.deck,
              slides: input.deck.slides.map((s) =>
                s.id === input.slideId
                  ? {
                      ...s,
                      shapes: s.shapes.map((sh) =>
                        sh.id === input.shapeId ? { ...sh, ...patch, id: sh.id } : sh,
                      ),
                    }
                  : s,
              ),
            },
      };
    }),
  /** Convert a SmartArt graphic back to paragraphs (§2.4 inverse). */
  convertFromSmartArt: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        slideId: z.string().max(64),
        shapeId: z.string().max(64),
      }),
    )
    .mutation(({ input }) => {
      const slide = input.deck.slides.find((s) => s.id === input.slideId);
      const shape = slide?.shapes.find((s) => s.id === input.shapeId);
      const patch = shape ? convertSmartArtToParagraphs(shape) : null;
      if (!shape || !patch) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Shape is not a SmartArt graphic with items',
        });
      }
      return {
        deck: {
          ...input.deck,
          slides: input.deck.slides.map((s) =>
            s.id === input.slideId
              ? {
                  ...s,
                  shapes: s.shapes.map((sh) =>
                    sh.id === input.shapeId ? { ...sh, ...patch, id: sh.id } : sh,
                  ),
                }
              : s,
          ),
        },
      };
    }),
  /** Shape gallery + categories + Quick Styles (slice 8, §2.5). */
  shapeGallery: protectedProcedure.query(() => ({
    categories: SHAPE_CATEGORIES,
    shapes: SHAPE_GALLERY.map((s) => ({
      preset: s.preset,
      label: s.label,
      category: s.category,
      kind: s.kind,
    })),
    quickStyles: QUICK_STYLES,
  })),
  /** Insert a gallery shape onto a slide, server-side (slice 8). */
  insertShape: protectedProcedure
    .input(
      z.object({ deck: slideDeckSchema, slideId: z.string().max(64), preset: z.string().max(40) }),
    )
    .mutation(({ input }) => {
      const shape = makeGalleryShape(input.preset, input.deck.theme);
      return {
        shape,
        deck: {
          ...input.deck,
          slides: input.deck.slides.map((slide) =>
            slide.id === input.slideId ? { ...slide, shapes: [...slide.shapes, shape] } : slide,
          ),
        },
      };
    }),
  /** Apply a Quick Style (or explicit style patch) to shapes (slice 8). */
  applyShapeStyle: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        slideId: z.string().max(64),
        shapeIds: z.array(z.string().max(64)).max(500),
        quickStyle: z.string().max(40).optional(),
        patch: slideShapeSchema.partial().optional(),
      }),
    )
    .mutation(({ input }) => {
      const patch = {
        ...(input.quickStyle ? quickStylePatch(input.quickStyle, input.deck.theme) : {}),
        ...(input.patch ?? {}),
      };
      return {
        deck: {
          ...input.deck,
          slides: input.deck.slides.map((slide) =>
            slide.id === input.slideId
              ? {
                  ...slide,
                  shapes: slide.shapes.map((shape) =>
                    input.shapeIds.includes(shape.id)
                      ? { ...shape, ...patch, id: shape.id }
                      : shape,
                  ),
                }
              : slide,
          ),
        },
      };
    }),
  /** Align / distribute / rotate / flip / group shapes (slice 8). */
  arrangeShapes: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        slideId: z.string().max(64),
        shapeIds: z.array(z.string().max(64)).max(500),
        op: z.enum([
          'align-left',
          'align-center',
          'align-right',
          'align-top',
          'align-middle',
          'align-bottom',
          'distribute-horizontal',
          'distribute-vertical',
          'rotate-right90',
          'rotate-left90',
          'flip-horizontal',
          'flip-vertical',
          'group',
          'ungroup',
        ]),
        relativeTo: z.enum(['slide', 'selection']).default('selection'),
      }),
    )
    .mutation(({ input }) => ({
      deck: {
        ...input.deck,
        slides: input.deck.slides.map((slide) => {
          if (slide.id !== input.slideId) return slide;
          const ids = input.shapeIds;
          const shapes = input.op.startsWith('align-')
            ? alignShapes(
                slide.shapes,
                ids,
                input.op.slice(6) as 'left',
                input.relativeTo,
                input.deck,
              )
            : input.op === 'distribute-horizontal'
              ? distributeShapes(slide.shapes, ids, 'horizontal')
              : input.op === 'distribute-vertical'
                ? distributeShapes(slide.shapes, ids, 'vertical')
                : input.op === 'group'
                  ? groupShapes(slide.shapes, ids).shapes
                  : input.op === 'ungroup'
                    ? ungroupShapes(slide.shapes, ids)
                    : rotateShapes(
                        slide.shapes,
                        ids,
                        input.op === 'rotate-right90'
                          ? 'right90'
                          : input.op === 'rotate-left90'
                            ? 'left90'
                            : input.op === 'flip-horizontal'
                              ? 'flipH'
                              : 'flipV',
                      );
          return { ...slide, shapes };
        }),
      },
    })),
  /** Find text across shapes, tables and notes (slice 9, §2.6). */
  findText: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        query: z.string().max(500),
        matchCase: z.boolean().default(false),
        wholeWord: z.boolean().default(false),
      }),
    )
    .query(({ input }) => ({
      matches: findSlideText(input.deck, input.query, {
        matchCase: input.matchCase,
        wholeWord: input.wholeWord,
      }),
    })),
  /** Replace one or all matches (slice 9). */
  replaceText: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        query: z.string().min(1).max(500),
        replacement: z.string().max(2_000),
        matchCase: z.boolean().default(false),
        wholeWord: z.boolean().default(false),
        only: z
          .object({
            slideIndex: z.number().int().min(0),
            slideId: z.string().max(64),
            shapeId: z.string().max(64),
            field: z.enum(['text', 'notes', 'table']),
            row: z.number().int().min(0).optional(),
            col: z.number().int().min(0).optional(),
            start: z.number().int().min(0),
            end: z.number().int().min(0),
            snippet: z.string().max(500),
          })
          .optional(),
      }),
    )
    .mutation(({ input }) =>
      replaceSlideMatches(
        input.deck,
        input.query,
        input.replacement,
        { matchCase: input.matchCase, wholeWord: input.wholeWord },
        input.only,
      ),
    ),
  /** AutoCorrect a text run server-side (slice 9). */
  autoCorrect: protectedProcedure
    .input(
      z.object({
        text: z.string().max(20_000),
        replacements: z.record(z.string().max(100), z.string().max(200)).optional(),
        exceptions: z.array(z.string().max(100)).max(200).optional(),
      }),
    )
    .query(({ input }) =>
      autoCorrectText(input.text, {
        ...DEFAULT_AUTOCORRECT,
        replacements: input.replacements ?? {},
        exceptions: input.exceptions ?? [],
      }),
    ),
  /** Editing command catalogue (slice 9). */
  editingCatalogue: protectedProcedure.query(() => ({
    commands: EDITING_CATALOGUE.map((command) => ({ ...command })),
  })),
  stepFontSize: protectedProcedure
    .input(
      z.object({
        size: z.number().min(6).max(200),
        direction: z.union([z.literal(1), z.literal(-1)]),
      }),
    )
    .query(({ input }) => ({ size: stepFontSize(input.size, input.direction) })),
  /** Insert catalogue (slice 10): stock, icons, online providers. */
  insertCatalogue: protectedProcedure
    .input(
      z
        .object({
          query: z.string().max(200).default(''),
          category: z.string().max(50).default('All'),
        })
        .default({ query: '', category: 'All' }),
    )
    .query(({ input }) => ({
      tableGrid: { cols: TABLE_GRID_COLS, rows: TABLE_GRID_ROWS },
      stockCategories: [...STOCK_CATEGORIES],
      stock: searchStockImages(input.query, input.category).map((img) => ({
        id: img.id,
        title: img.title,
        category: img.category,
        dataUrl: img.dataUrl,
      })),
      icons: ICON_PICTURES.map((icon) => ({ ...icon })),
      onlineProviders: ONLINE_PICTURE_PROVIDERS.map((p) => ({ ...p })),
    })),
  /** Insert table (slice 10): grid/dialog size, drawn geometry, or sheet. */
  insertTable: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        mode: z.enum(['grid', 'drawn', 'embedded-sheet']).default('grid'),
        rows: z.number().int().min(1).max(50).default(3),
        cols: z.number().int().min(1).max(20).default(3),
        rect: z
          .object({
            x: z.number().min(-20).max(40),
            y: z.number().min(-20).max(40),
            w: z.number().min(0.2).max(40),
            h: z.number().min(0.2).max(40),
          })
          .optional(),
        colDividers: z.array(z.number().min(0).max(1)).max(19).default([]),
        rowDividers: z.array(z.number().min(0).max(1)).max(49).default([]),
      }),
    )
    .mutation(({ input }) => {
      const shape =
        input.mode === 'embedded-sheet'
          ? makeEmbeddedSheetShape(input.deck)
          : input.mode === 'drawn' && input.rect
            ? drawnTableShape(input.rect, input.colDividers, input.rowDividers)
            : makeInsertTable(input.rows, input.cols, input.deck);
      return {
        shape,
        displayRows: shape.table?.embeddedSheet
          ? evaluateSheetCells(shape.table.rows)
          : (shape.table?.rows ?? []),
      };
    }),
  /** Insert picture (slice 10): fit, icon, placeholder, replace. */
  insertPicture: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        mode: z.enum(['picture', 'icon', 'placeholder', 'replace']).default('picture'),
        dataUrl: z.string().max(8_000_000).default(''),
        name: z.string().max(200).default(''),
        naturalWidth: z.number().min(1).max(100_000).default(800),
        naturalHeight: z.number().min(1).max(100_000).default(600),
        index: z.number().int().min(0).max(100).default(0),
        iconId: z.string().max(50).default(''),
        shape: slideShapeSchema.optional(),
      }),
    )
    .mutation(({ input }) => {
      if (input.mode === 'placeholder') return { shape: makePicturePlaceholder(input.deck) };
      if (input.mode === 'icon') {
        const shape = makeIconPicture(input.iconId, input.deck);
        if (!shape) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Unknown icon' });
        return { shape };
      }
      if (!input.dataUrl.startsWith('data:image/')) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Picture data URL required' });
      }
      if (input.mode === 'replace' && input.shape) {
        return { shape: replacePicture(input.shape, input.dataUrl, input.name) };
      }
      return {
        shape: makePictureShape(
          input.dataUrl,
          input.name,
          { w: input.naturalWidth, h: input.naturalHeight },
          input.deck,
          input.index,
        ),
      };
    }),
  /** Photo album (slice 10): new deck from images. */
  photoAlbum: protectedProcedure
    .input(
      z.object({
        title: z.string().max(300).default('Photo album'),
        perSlide: z.union([z.literal(1), z.literal(2), z.literal(4)]).default(1),
        frameShape: z.enum(['rect', 'rounded', 'oval']).default('rect'),
        captions: z.boolean().default(true),
        images: z
          .array(
            z.object({
              dataUrl: z.string().max(8_000_000),
              caption: z.string().max(300).default(''),
              rotation: z.number().min(-360).max(360).default(0),
              brightness: z.number().min(-100).max(100).default(0),
              contrast: z.number().min(-100).max(100).default(0),
              grayscale: z.boolean().default(false),
            }),
          )
          .min(1)
          .max(100),
      }),
    )
    .mutation(({ input }) => ({
      deck: buildPhotoAlbumDeck(input.images, {
        title: input.title,
        perSlide: input.perSlide,
        frameShape: input.frameShape,
        captions: input.captions,
      }),
    })),
  /** Online pictures (slice 10): Openverse Creative Commons search. */
  onlinePictures: protectedProcedure
    .input(z.object({ query: z.string().trim().min(1).max(200) }))
    .query(async ({ input }) => {
      const url = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(input.query)}&license_type=all&size=large&page_size=20`;
      try {
        const result = await fetchUpstream(url, {
          maxBytes: 2 * 1024 * 1024,
          timeoutMs: 15_000,
          headers: [['accept', 'application/json']],
        });
        if (result.status !== 200) {
          return { provider: 'openverse', status: `http-${result.status}`, results: [] };
        }
        const json: unknown = JSON.parse(new TextDecoder().decode(result.body));
        return { provider: 'openverse', status: 'ok', results: parseOnlinePictureResults(json) };
      } catch {
        return { provider: 'openverse', status: 'unreachable', results: [] };
      }
    }),
  /** Illustrations catalogue (slice 12): icons, SmartArt, charts. */
  illustrationsCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).default('') }).default({ query: '' }))
    .query(({ input }) => ({
      ...illustrationsCatalogue(),
      icons: searchIcons(input.query).map(({ id, title, category, keywords }) => ({
        id,
        title,
        category,
        keywords,
      })),
    })),
  /** Insert illustration (slice 12): icon, SmartArt, chart or zoom. */
  insertIllustration: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        mode: z.enum(['icon', 'smartart', 'chart', 'zoom']).default('icon'),
        id: z.string().max(64).default(''),
        color: z.string().max(32).default('#2563eb'),
        chartType: z
          .enum([
            'column',
            'bar',
            'line',
            'area',
            'pie',
            'doughnut',
            'scatter',
            'radar',
            'waterfall',
            'funnel',
            'histogram',
            'treemap',
            'sunburst',
            'stock',
            'surface',
            'map',
            'boxWhisker',
            'combo',
          ])
          .default('column'),
        zoomKind: z.enum(['zoomSlide', 'zoomSection', 'zoomSummary']).default('zoomSlide'),
        target: z.string().max(2_000).default(''),
        label: z.string().max(200).default('Zoom'),
      }),
    )
    .mutation(({ input }) => {
      const shape =
        input.mode === 'icon'
          ? makeIconShape(input.id, input.deck, input.color)
          : input.mode === 'smartart'
            ? makeSmartArtShape(input.id, input.deck)
            : input.mode === 'chart'
              ? makeGalleryChartShape(input.chartType, input.deck)
              : makeZoomShape(input.zoomKind, input.target, input.label, input.deck);
      if (!shape) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Unknown illustration' });
      return { shape };
    }),
  /** Chart data grid (slice 12): read or apply the embedded-sheet grid. */
  chartData: protectedProcedure
    .input(
      z.object({
        shape: slideShapeSchema,
        grid: z
          .array(z.array(z.string().max(500)).max(20))
          .max(100)
          .optional(),
      }),
    )
    .mutation(({ input }) => {
      if (!input.shape.chart) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Shape has no chart data' });
      }
      const chart = input.grid ? gridToChart(input.grid, input.shape.chart) : input.shape.chart;
      return { chart, grid: chartToGrid(chart) };
    }),
  /** Link resolve (slice 12): verdict + resolution + action verdict. */
  linkResolve: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        shape: slideShapeSchema,
        fromIndex: z.number().int().min(0).max(500).default(0),
      }),
    )
    .query(({ input }) => ({
      verdict: normaliseLink(input.shape.linkKind, input.shape.linkTarget),
      resolution: resolveLink(input.deck, input.shape, input.fromIndex),
      action: actionVerdict(input.shape),
    })),
  /** Comments + Text catalogue (slice 13). */
  commentsTextCatalogue: protectedProcedure
    .input(z.object({ emojiQuery: z.string().max(100).default('') }).default({ emojiQuery: '' }))
    .query(({ input }) => ({ ...commentsTextCatalogue(), emoji: searchEmoji(input.emojiQuery) })),
  /** Comment operation (slice 13): add/reply/resolve/reopen/delete. */
  commentOp: protectedProcedure
    .input(
      z.object({
        slide: slideSchema,
        op: z.enum(['add', 'reply', 'resolve', 'reopen', 'delete']).default('add'),
        commentId: z.string().max(64).default(''),
        anchor: z.enum(['slide', 'shape', 'textRange']).default('slide'),
        shapeId: z.string().max(64).default(''),
        rangeStart: z.number().int().min(0).max(20_000).default(0),
        rangeEnd: z.number().int().min(0).max(20_000).default(0),
        author: z.string().max(200).default(''),
        body: z.string().max(4_000).default(''),
      }),
    )
    .mutation(({ input }) => {
      const slide =
        input.op === 'add'
          ? addComment(input.slide, input)
          : input.op === 'reply'
            ? replyToComment(input.slide, input.commentId, input.author, input.body)
            : input.op === 'delete'
              ? deleteComment(input.slide, input.commentId)
              : setCommentResolved(input.slide, input.commentId, input.op === 'resolve');
      return { slide, comments: slide.comments };
    }),
  /** Insert text object (slice 13): box, WordArt, field, equation, OLE, symbol. */
  insertTextObject: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        mode: z
          .enum([
            'textBox',
            'verticalTextBox',
            'wordArt',
            'dateTime',
            'slideNumber',
            'equation',
            'ole',
            'symbol',
          ])
          .default('textBox'),
        id: z.string().max(64).default(''),
        text: z.string().max(2_000).default(''),
        format: z.string().max(64).default('dmy'),
        language: z.string().max(35).default('en'),
        calendar: z.enum(['gregory', 'buddhist', 'islamic']).default('gregory'),
        autoUpdate: z.boolean().default(true),
        displayAsIcon: z.boolean().default(false),
      }),
    )
    .mutation(({ input }) => {
      const { deck } = input;
      const shape =
        input.mode === 'verticalTextBox'
          ? makeTextBox(true, deck)
          : input.mode === 'wordArt'
            ? makeWordArtShape(input.id, deck)
            : input.mode === 'dateTime' || input.mode === 'slideNumber'
              ? makeFieldShape(input.mode, deck, input)
              : input.mode === 'equation'
                ? makeEquationShape(input.text, deck)
                : input.mode === 'ole'
                  ? makeOleShape(input.id, input.text, input.displayAsIcon, deck)
                  : input.mode === 'symbol'
                    ? {
                        ...makeTextBox(false, deck),
                        text: symbolFromCode(input.text) || input.text,
                      }
                    : makeTextBox(false, deck);
      return { shape, ole: oleVerdict(shape) };
    }),
  /** Field render (slice 13): live field text + header/footer + counts. */
  fieldRender: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        shape: slideShapeSchema.optional(),
        slideIndex: z.number().int().min(0).max(500).default(0),
        linear: z.string().max(2_000).default(''),
        wordArtStyle: z.string().max(64).default(''),
      }),
    )
    .query(({ input }) => ({
      fieldText: input.shape
        ? renderField(input.shape, input.slideIndex, input.deck.slides.length)
        : '',
      headerFooter: resolveHeaderFooter(input.deck, input.slideIndex),
      commentCounts: commentCounts(input.deck),
      professional: linearToProfessional(input.linear),
      wordArt:
        input.shape && input.wordArtStyle ? applyWordArt(input.shape, input.wordArtStyle) : null,
    })),
  /** Media catalogue (slice 14). */
  mediaCatalogue: protectedProcedure
    .input(z.object({ stockQuery: z.string().max(100).default('') }).default({ stockQuery: '' }))
    .query(({ input }) => ({ ...mediaCatalogue(), stock: searchStockVideos(input.stockQuery) })),
  /** Insert media shape (slice 14): video/audio/cameo/gif from source. */
  insertMedia: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        mode: z.enum(['video', 'audio', 'cameo', 'gif']).default('video'),
        source: z.string().max(16_000_000).default(''),
        name: z.string().max(200).default(''),
      }),
    )
    .mutation(({ input }) => ({
      shape: makeMediaShape(input.mode, input.source, input.deck, input.name),
      classification: input.source ? classifyMediaSource(input.source) : null,
    })),
  /** Media operation (slice 14): classify/plan/captions/inventory/break-link/svg. */
  mediaOp: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        shape: slideShapeSchema.optional(),
        source: z.string().max(500_000).default(''),
        atSec: z.number().min(0).max(86_400).default(0),
      }),
    )
    .query(({ input }) => {
      const cues = input.shape ? parseWebVtt(input.shape.mediaCaptionsVtt) : [];
      return {
        classification: input.source ? classifyMediaSource(input.source) : null,
        plan: input.shape ? playbackPlan(input.shape) : null,
        cues,
        captionAt: captionAt(cues, input.atSec),
        inventory: mediaInventory(input.deck),
        brokenLink: input.shape ? breakMediaLink(input.shape) : null,
        svgShapes: input.source.includes('<svg') ? svgToShapes(input.source, input.deck) : [],
      };
    }),
  /** Design catalogue (slice 15): themes, variants, sizes, patterns. */
  designCatalogue: protectedProcedure
    .input(z.object({}).default({}))
    .query(() => designCatalogue()),
  /** Design operation (slice 15): theme/variant/size/background/idea. */
  designOp: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        op: z
          .enum([
            'applyTheme',
            'colorVariant',
            'backgroundStyle',
            'resize',
            'background',
            'resetBackground',
            'idea',
            'saveCustomTheme',
            'themeXml',
            'ideas',
          ])
          .default('ideas'),
        slideIndex: z.number().int().min(0).max(500).default(0),
        themeName: z.string().max(100).default(''),
        theme: slideThemeSchema.optional(),
        variantId: z.string().max(64).default(''),
        widthIn: z.number().min(1).max(30).default(13.333),
        heightIn: z.number().min(1).max(30).default(7.5),
        resizeMode: z.enum(['maximize', 'fit', 'none']).default('fit'),
        fill: slideBackgroundFillSchema.optional(),
        ideaId: z.string().max(100).default(''),
        seed: z.number().int().min(0).max(10_000).default(0),
      }),
    )
    .mutation(({ input }) => {
      const deck = input.deck;
      const slide = deck.slides[input.slideIndex] ?? deck.slides[0];
      const ideas = designIdeas(deck, input.slideIndex, input.seed);
      let next = deck;
      if (input.op === 'applyTheme') {
        const theme =
          input.theme ??
          DESIGN_THEMES.find((t) => t.name === input.themeName) ??
          deck.customThemes.find((t) => t.name === input.themeName);
        if (theme) next = applyThemeScope(deck, theme, null);
      } else if (input.op === 'colorVariant')
        next = applyThemeScope(deck, applyColorVariant(deck.theme, input.variantId), null);
      else if (input.op === 'backgroundStyle')
        next = applyBackgroundFill(deck, backgroundStyleFill(deck.theme, input.variantId), null);
      else if (input.op === 'resize')
        next = resizeDeck(deck, input.widthIn, input.heightIn, input.resizeMode);
      else if (input.op === 'background' && input.fill)
        next = applyBackgroundFill(deck, input.fill, [slide.id]);
      else if (input.op === 'resetBackground') next = resetSlideBackground(deck, slide.id);
      else if (input.op === 'idea') {
        const idea = ideas.find((i) => i.id === input.ideaId);
        if (idea) next = applyDesignIdea(deck, input.slideIndex, idea);
      } else if (input.op === 'saveCustomTheme') next = saveCustomTheme(deck, input.themeName);
      return { deck: next, ideas, themeXml: themeToXml(next.theme) };
    }),
  /** Import .thmx/.potx/theme XML (slice 15): server unzips + parses. */
  importTheme: protectedProcedure
    .input(
      z.object({
        fileBase64: z.string().max(24_000_000).default(''),
        name: z.string().max(200).default('Imported theme'),
      }),
    )
    .mutation(async ({ input }) => {
      const bytes = decodeBase64WithCap(input.fileBase64, 16_000_000);
      const text = bytes.toString('utf8');
      if (text.includes('clrScheme')) return { theme: parseThemeXml(text, input.name) };
      const JSZip = (await import('jszip')).default;
      const zip = await JSZip.loadAsync(bytes);
      const candidates = Object.keys(zip.files).filter(
        (path) => path.endsWith('.xml') && path.includes('theme'),
      );
      for (const path of candidates) {
        const xml = await zip.file(path)?.async('string');
        if (xml?.includes('clrScheme')) return { theme: parseThemeXml(xml, input.name) };
      }
      throw new TRPCError({ code: 'BAD_REQUEST', message: 'No theme found in file' });
    }),
  /** Transitions catalogue (slice 16): subtle + exciting kinds, sounds. */
  transitionsCatalogue: protectedProcedure
    .input(z.object({}).default({}))
    .query(() => transitionsCatalogue()),
  /** Transition operation (slice 16): apply/remove/paint/all/section/plan. */
  transitionOp: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        op: z
          .enum(['apply', 'remove', 'paint', 'applyAll', 'applySection', 'plan', 'pairing'])
          .default('plan'),
        slideIndex: z.number().int().min(0).max(500).default(0),
        toIndex: z.number().int().min(0).max(500).default(0),
        transition: slideTransitionSchema.optional(),
        reducedMotion: z.boolean().default(false),
      }),
    )
    .mutation(({ input }) => {
      const deck = input.deck;
      const current =
        input.transition ??
        deck.slides[input.slideIndex]?.transition ??
        slideTransitionSchema.parse({});
      let next = deck;
      if (input.op === 'apply') next = applyTransition(deck, input.slideIndex, current);
      else if (input.op === 'remove') next = removeTransition(deck, input.slideIndex);
      else if (input.op === 'paint') next = paintTransition(deck, input.slideIndex, input.toIndex);
      else if (input.op === 'applyAll') next = applyTransitionToAll(deck, current);
      else if (input.op === 'applySection')
        next = applyTransitionToSection(deck, input.slideIndex, current);
      return {
        deck: next,
        transition: normalizeTransition(current),
        plan: transitionPlan(current, {
          reducedMotion: input.reducedMotion || deck.transitionReducedMotion,
        }),
        summary: transitionSummary(current),
        pairing: morphPairing(next),
      };
    }),
  /** Animations catalogue (slice 17): entrance/emphasis/exit/path. */
  animationsCatalogue: protectedProcedure
    .input(z.object({}).default({}))
    .query(() => animationsCatalogue()),
  /** Animation operation (slice 17): add/change/remove/reorder/
   * painter/copy/plan/pane on a deck slide. */
  animationOp: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        op: z
          .enum([
            'add',
            'change',
            'patch',
            'remove',
            'removeAllObject',
            'removeAllSlide',
            'reorder',
            'paint',
            'copyToSlide',
            'plan',
            'pane',
          ])
          .default('pane'),
        slideIndex: z.number().int().min(0).max(500).default(0),
        toSlideIndex: z.number().int().min(0).max(500).default(0),
        shapeId: z.string().max(64).default(''),
        toShapeId: z.string().max(64).default(''),
        entryId: z.string().max(64).default(''),
        category: z.enum(['entrance', 'emphasis', 'exit', 'path']).default('entrance'),
        effect: z.string().max(64).default('fade'),
        delta: z.union([z.literal(-1), z.literal(1)]).default(1),
        step: z.number().int().min(0).max(999).default(0),
        patch: slideAnimationEntrySchema.partial().optional(),
      }),
    )
    .mutation(({ input }) => {
      const slide = input.deck.slides[input.slideIndex];
      if (!slide) throw new TRPCError({ code: 'BAD_REQUEST', message: 'No such slide' });
      let nextSlide = slide;
      if (input.op === 'add')
        nextSlide = addAnimation(slide, input.shapeId, input.category, input.effect);
      else if (input.op === 'change')
        nextSlide = changeAnimation(
          slide,
          input.shapeId,
          input.entryId,
          input.category,
          input.effect,
        );
      else if (input.op === 'patch' && input.patch)
        nextSlide = patchAnimation(slide, input.shapeId, input.entryId, input.patch);
      else if (input.op === 'remove')
        nextSlide = removeAnimation(slide, input.shapeId, input.entryId);
      else if (input.op === 'removeAllObject')
        nextSlide = removeAllAnimations(slide, input.shapeId);
      else if (input.op === 'removeAllSlide') nextSlide = removeAllAnimations(slide);
      else if (input.op === 'reorder')
        nextSlide = reorderAnimation(slide, input.shapeId, input.entryId, input.delta);
      else if (input.op === 'paint')
        nextSlide = paintAnimations(slide, input.shapeId, input.toShapeId);
      let deck = {
        ...input.deck,
        slides: input.deck.slides.map((sl, i) => (i === input.slideIndex ? nextSlide : sl)),
      };
      if (input.op === 'copyToSlide')
        deck = copyAnimationsToSlide(deck, input.slideIndex, input.toSlideIndex, input.shapeId);
      const shape = nextSlide.shapes.find((sh) => sh.id === input.shapeId);
      return {
        deck,
        pane: animationPane(nextSlide),
        tags: animationTags(nextSlide),
        timing: animationTimingSummary(nextSlide),
        playback: shape ? shapePlayback(nextSlide, shape, input.step) : null,
      };
    }),
  /** Slide Show catalogue (slice 18): types, modes, tools. */
  showCatalogue: protectedProcedure.input(z.object({}).default({})).query(() => showCatalogue()),
  /** Slide Show operation (slice 18): settings/custom shows/sequence/
   * rehearse/presenter on a deck. */
  showOp: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        op: z
          .enum([
            'settings',
            'customCreate',
            'customEdit',
            'customCopy',
            'customRemove',
            'sequence',
            'rehearseKeep',
            'clearTimings',
            'presenter',
          ])
          .default('sequence'),
        settings: slideShowSettingsSchema.partial().optional(),
        name: z.string().max(100).default(''),
        slideIds: z.array(z.string().max(64)).max(500).default([]),
        slideIndex: z.number().int().min(0).max(500).default(0),
        timings: z.record(z.string(), z.number().min(0).max(3_600_000)).default({}),
      }),
    )
    .mutation(({ input }) => {
      let deck = input.deck;
      if (input.op === 'settings' && input.settings)
        deck = {
          ...deck,
          showSettings: normalizeShowSettings({ ...deck.showSettings, ...input.settings }),
        };
      else if (input.op === 'customCreate')
        deck = createCustomShow(deck, input.name, input.slideIds);
      else if (input.op === 'customEdit') deck = editCustomShow(deck, input.name, input.slideIds);
      else if (input.op === 'customCopy') deck = copyCustomShow(deck, input.name);
      else if (input.op === 'customRemove') deck = removeCustomShow(deck, input.name);
      else if (input.op === 'rehearseKeep')
        deck = rehearseKeep(deck, {
          timings: Object.fromEntries(
            Object.entries(input.timings).map(([k, v]) => [Number(k), v]),
          ),
          totalMs: Object.values(input.timings).reduce((a, b) => a + b, 0),
        });
      else if (input.op === 'clearTimings') deck = clearTimings(deck);
      return {
        deck,
        sequence: showSequence(deck),
        summary: showSummary(deck),
        presenter: presenterModel(deck, Math.min(input.slideIndex, deck.slides.length - 1)),
      };
    }),
  /** Record catalogue (slice 19): qualities, formats, cameo corners. */
  recordCatalogue: protectedProcedure
    .input(z.object({}).default({}))
    .query(() => recordCatalogue()),
  /** Record operation (slice 19): narration/timings/ink/captions/
   * settings/export plan on a deck. */
  recordOp: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        op: z
          .enum([
            'settings',
            'setNarration',
            'clearNarration',
            'clearAllNarration',
            'clearTiming',
            'clearAllTimings',
            'addInk',
            'clearInk',
            'captions',
            'editCaption',
            'exportPlan',
          ])
          .default('exportPlan'),
        slideIndex: z.number().int().min(0).max(500).default(0),
        settings: slideRecordSettingsSchema.partial().optional(),
        narrationDataUrl: z.string().max(12_000_000).default(''),
        narrationMime: z.string().max(100).default(''),
        narrationDurationMs: z.number().min(0).max(3_600_000).default(0),
        stroke: slideRecordStrokeSchema.optional(),
        transcript: z.string().max(50_000).default(''),
        captions: z.array(slideCaptionCueSchema).max(1_000).optional(),
        cueIndex: z.number().int().min(0).max(1_000).default(0),
        cueText: z.string().max(500).default(''),
      }),
    )
    .mutation(({ input }) => {
      let deck = input.deck;
      const i = Math.min(input.slideIndex, deck.slides.length - 1);
      if (input.op === 'settings' && input.settings)
        deck = {
          ...deck,
          recordSettings: normalizeRecordSettings({ ...deck.recordSettings, ...input.settings }),
        };
      else if (input.op === 'setNarration')
        deck = setNarration(deck, i, {
          dataUrl: input.narrationDataUrl,
          mime: input.narrationMime,
          durationMs: input.narrationDurationMs,
        });
      else if (input.op === 'clearNarration') deck = clearNarration(deck, i);
      else if (input.op === 'clearAllNarration') deck = clearNarration(deck);
      else if (input.op === 'clearTiming') deck = clearRecordTiming(deck, i);
      else if (input.op === 'clearAllTimings') deck = clearRecordTiming(deck);
      else if (input.op === 'addInk' && input.stroke) deck = addRecordStroke(deck, i, input.stroke);
      else if (input.op === 'clearInk') deck = clearRecordInk(deck, i);
      else if (input.op === 'captions')
        deck = setCaptions(
          deck,
          i,
          input.captions ??
            captionsFromTranscript(input.transcript, deck.slides[i].recording.narrationDurationMs),
        );
      else if (input.op === 'editCaption')
        deck = editCaption(deck, i, input.cueIndex, input.cueText);
      return { deck, plan: exportVideoPlan(deck), summary: recordSummary(deck) };
    }),
  /** Review catalogue (slice 20): languages, revision kinds, checks. */
  reviewCatalogue: protectedProcedure
    .input(z.object({}).default({}))
    .query(() => reviewCatalogue()),
  /** Review operation (slice 20): proofing/accessibility/translate/
   * comments/compare/ink/restrict/editor/inspect on a deck. */
  reviewOp: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        otherDeck: slideDeckSchema.optional(),
        op: z
          .enum([
            'settings',
            'spell',
            'change',
            'changeAll',
            'ignoreAll',
            'dictionary',
            'autocorrect',
            'applyAutoCorrect',
            'thesaurus',
            'stats',
            'accessibility',
            'altText',
            'readingOrder',
            'translate',
            'translateDeck',
            'newComment',
            'deleteComment',
            'nextComment',
            'compare',
            'accept',
            'reject',
            'acceptAll',
            'rejectAll',
            'endReview',
            'deleteInk',
            'deleteAllInk',
            'editor',
            'clean',
            'summary',
          ])
          .default('summary'),
        slideIndex: z.number().int().min(0).max(500).default(0),
        settings: slideReviewSettingsSchema.partial().optional(),
        word: z.string().max(200).default(''),
        replacement: z.string().max(500).default(''),
        text: z.string().max(20_000).default(''),
        author: z.string().max(200).default('Reviewer'),
        body: z.string().max(4_000).default(''),
        commentId: z.string().max(64).default(''),
        revisionId: z.string().max(64).default(''),
        shapeId: z.string().max(64).default(''),
        from: z.string().max(35).default('en'),
        to: z.string().max(35).default('cs'),
      }),
    )
    .mutation(({ input }) => {
      let deck = input.deck;
      const i = Math.min(input.slideIndex, deck.slides.length - 1);
      if (input.op === 'settings' && input.settings)
        deck = {
          ...deck,
          reviewSettings: normalizeReviewSettings({ ...deck.reviewSettings, ...input.settings }),
        };
      else if (input.op === 'change')
        deck = changeSpelling(deck, input.word, input.replacement, false);
      else if (input.op === 'changeAll')
        deck = changeSpelling(deck, input.word, input.replacement, true);
      else if (input.op === 'ignoreAll') deck = ignoreWord(deck, input.word, true);
      else if (input.op === 'dictionary') deck = addToDictionary(deck, input.word);
      else if (input.op === 'autocorrect')
        deck = addAutoCorrect(deck, input.word, input.replacement);
      else if (input.op === 'applyAutoCorrect') deck = applyAutoCorrect(deck);
      else if (input.op === 'altText') deck = setAltText(deck, i, input.shapeId, input.text);
      else if (input.op === 'readingOrder') deck = fixReadingOrder(deck, i);
      else if (input.op === 'translateDeck') deck = translateDeck(deck, input.from, input.to);
      else if (input.op === 'newComment')
        deck = newReviewComment(deck, i, input.author, input.body, input.shapeId);
      else if (input.op === 'deleteComment') deck = deleteReviewComment(deck, i, input.commentId);
      else if (input.op === 'compare' && input.otherDeck)
        deck = startCompare(deck, input.otherDeck, input.author);
      else if (input.op === 'accept') deck = resolveRevision(deck, input.revisionId, true);
      else if (input.op === 'reject') deck = resolveRevision(deck, input.revisionId, false);
      else if (input.op === 'acceptAll') deck = resolveAllRevisions(deck, true);
      else if (input.op === 'rejectAll') deck = resolveAllRevisions(deck, false);
      else if (input.op === 'endReview') deck = endReview(deck);
      else if (input.op === 'deleteInk') deck = deleteReviewInk(deck, i);
      else if (input.op === 'deleteAllInk') deck = deleteReviewInk(deck);
      else if (input.op === 'clean') deck = cleanDocument(deck);
      return {
        deck,
        summary: reviewSummary(deck),
        spelling: checkSpelling(deck),
        accessibility: accessibilityCheck(deck),
        statistics: reviewStatistics(deck),
        editor: editorCheck(deck),
        thesaurus: input.word ? thesaurusLookup(input.word) : null,
        translated: input.text ? translateText(input.text, input.from, input.to) : '',
        nextComment: nextComment(deck, i, 1),
      };
    }),
  /** View catalogue (slice 21): modes, zoom presets, grayscale settings. */
  viewCatalogue: protectedProcedure.input(z.object({}).default({})).query(() => viewCatalogue()),
  /** View operation (slice 21): modes/outline/guides/sections/zoom/
   * colour on a deck. */
  viewOp: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        op: z
          .enum([
            'settings',
            'outlinePromote',
            'outlineDemote',
            'moveSlide',
            'guideAdd',
            'guideMove',
            'guideDelete',
            'guideColour',
            'sectionAdd',
            'sectionRename',
            'sectionRemove',
            'sectionRemoveSlides',
            'sectionMove',
            'sectionCollapse',
            'grayscale',
            'summary',
          ])
          .default('summary'),
        slideIndex: z.number().int().min(0).max(500).default(0),
        settings: slideViewSettingsSchema.partial().optional(),
        shapeId: z.string().max(64).default(''),
        lineIndex: z.number().int().min(0).max(500).default(0),
        toIndex: z.number().int().min(0).max(500).default(0),
        guideId: z.string().max(64).default(''),
        orientation: z.enum(['horizontal', 'vertical']).default('vertical'),
        positionIn: z.number().min(-20).max(40).default(0),
        color: z.string().max(32).default('#ff0000'),
        section: z.string().max(100).default(''),
        sectionTo: z.string().max(100).default(''),
        direction: z.union([z.literal(1), z.literal(-1)]).default(1),
        collapse: z.boolean().default(true),
        grayscale: z.enum(GRAYSCALE_SETTINGS).default('automatic'),
      }),
    )
    .mutation(({ input }) => {
      let deck = input.deck;
      const i = Math.min(input.slideIndex, deck.slides.length - 1);
      if (input.op === 'settings' && input.settings)
        deck = {
          ...deck,
          viewSettings: normalizeViewSettings({ ...deck.viewSettings, ...input.settings }),
        };
      else if (input.op === 'outlinePromote')
        deck = outlinePromote(deck, i, input.shapeId, input.lineIndex);
      else if (input.op === 'outlineDemote')
        deck = outlineDemote(deck, i, input.shapeId, input.lineIndex);
      else if (input.op === 'moveSlide') deck = moveSlide(deck, i, input.toIndex);
      else if (input.op === 'guideAdd')
        deck = addGuide(deck, input.orientation, input.positionIn, input.color);
      else if (input.op === 'guideMove') deck = moveGuide(deck, input.guideId, input.positionIn);
      else if (input.op === 'guideDelete') deck = deleteGuide(deck, input.guideId);
      else if (input.op === 'guideColour') deck = recolourGuide(deck, input.guideId, input.color);
      else if (input.op === 'sectionAdd') deck = addSection(deck, i, input.section);
      else if (input.op === 'sectionRename')
        deck = renameSection(deck, input.section, input.sectionTo);
      else if (input.op === 'sectionRemove') deck = removeSection(deck, input.section, false);
      else if (input.op === 'sectionRemoveSlides') deck = removeSection(deck, input.section, true);
      else if (input.op === 'sectionMove') deck = moveSection(deck, input.section, input.direction);
      else if (input.op === 'sectionCollapse')
        deck = setSectionCollapsed(deck, input.section, input.collapse);
      else if (input.op === 'grayscale')
        deck = setShapeGrayscale(deck, i, input.shapeId, input.grayscale);
      return {
        deck,
        summary: viewSummary(deck),
        outline: outlineLines(deck),
        sorter: sorterCells(deck),
        sections: sectionList(deck),
        zoomLinks: zoomLinks(deck),
        statusBar: statusBarModel(deck, i),
      };
    }),
  /** Masters catalogue (slice 22): placeholder types, layouts, styles. */
  masterCatalogue: protectedProcedure
    .input(z.object({}).default({}))
    .query(() => masterCatalogue()),
  /** Masters operation (slice 22): master/layout/placeholder/theme ops. */
  masterOp: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        op: z
          .enum([
            'insertMaster',
            'duplicateMaster',
            'renameMaster',
            'deleteMaster',
            'preserveMaster',
            'deleteUnusedMasters',
            'applyMaster',
            'applyMasterAll',
            'propagateMaster',
            'insertLayout',
            'duplicateLayout',
            'renameLayout',
            'deleteLayout',
            'layoutGallery',
            'placeholderInsert',
            'placeholderRemove',
            'placeholderMove',
            'placeholderPrompt',
            'masterTheme',
            'backgroundStyle',
            'handoutMaster',
            'notesMaster',
            'applyLayout',
            'summary',
          ])
          .default('summary'),
        slideIndex: z.number().int().min(0).max(500).default(0),
        masterId: z.string().max(64).default(''),
        layoutId: z.string().max(64).default(''),
        placeholderId: z.string().max(64).default(''),
        placeholderType: z
          .enum([
            'title',
            'body',
            'content',
            'text',
            'picture',
            'chart',
            'table',
            'smartart',
            'media',
            'onlineImage',
            'date',
            'footer',
            'slideNumber',
          ])
          .default('content'),
        name: z.string().max(100).default(''),
        prompt: z.string().max(300).default(''),
        flag: z.boolean().default(true),
        style: z.number().int().min(1).max(12).default(1),
        x: z.number().min(-20).max(40).default(0),
        y: z.number().min(-20).max(40).default(0),
        w: z.number().min(0.05).max(40).default(4),
        h: z.number().min(0.02).max(40).default(1),
        theme: slideThemeSchema.optional(),
        slidesPerPage: z
          .union([
            z.literal(1),
            z.literal(2),
            z.literal(3),
            z.literal(4),
            z.literal(6),
            z.literal(9),
          ])
          .default(6),
      }),
    )
    .mutation(({ input }) => {
      let deck = ensureMasters(input.deck);
      const masterId = input.masterId || deck.activeMasterId;
      const master = deck.masters.find((m) => m.id === masterId) ?? deck.masters[0];
      const layoutId = input.layoutId || master.layouts[0]?.id || '';
      const i = Math.min(input.slideIndex, deck.slides.length - 1);
      switch (input.op) {
        case 'insertMaster':
          deck = insertMaster(deck, input.name || 'Slide master');
          break;
        case 'duplicateMaster':
          deck = duplicateMaster(deck, master.id);
          break;
        case 'renameMaster':
          deck = renameMaster(deck, master.id, input.name);
          break;
        case 'deleteMaster':
          deck = deleteMaster(deck, master.id);
          break;
        case 'preserveMaster':
          deck = setMasterPreserve(deck, master.id, input.flag);
          break;
        case 'deleteUnusedMasters':
          deck = deleteUnusedMasters(deck);
          break;
        case 'applyMaster':
          deck = applyMaster(deck, master.id, [deck.slides[i].id]);
          break;
        case 'applyMasterAll':
          deck = applyMaster(deck, master.id, null);
          break;
        case 'propagateMaster':
          deck = propagateMaster(deck, master.id);
          break;
        case 'insertLayout':
          deck = insertLayout(deck, master.id, input.name || 'Custom layout', layoutId);
          break;
        case 'duplicateLayout':
          deck = duplicateLayout(deck, master.id, layoutId);
          break;
        case 'renameLayout':
          deck = renameLayout(deck, master.id, layoutId, input.name);
          break;
        case 'deleteLayout':
          deck = deleteLayout(deck, master.id, layoutId);
          break;
        case 'layoutGallery':
          deck = setLayoutGallery(deck, master.id, layoutId, input.flag);
          break;
        case 'placeholderInsert':
          deck = insertPlaceholder(deck, master.id, layoutId, input.placeholderType);
          break;
        case 'placeholderRemove':
          deck = removePlaceholder(deck, master.id, layoutId, input.placeholderId);
          break;
        case 'placeholderMove':
          deck = movePlaceholder(deck, master.id, layoutId, input.placeholderId, {
            x: input.x,
            y: input.y,
            w: input.w,
            h: input.h,
          });
          break;
        case 'placeholderPrompt':
          deck = setPlaceholderPrompt(deck, master.id, layoutId, input.placeholderId, input.prompt);
          break;
        case 'masterTheme':
          if (input.theme) deck = applyMasterTheme(deck, master.id, input.theme);
          break;
        case 'backgroundStyle':
          deck = applyMasterBackgroundStyle(deck, master.id, input.style);
          break;
        case 'handoutMaster':
          deck = updateHandoutMaster(deck, { slidesPerPage: input.slidesPerPage });
          break;
        case 'notesMaster':
          deck = updateNotesMaster(deck, {
            theme: master.theme,
            backgroundFill: master.backgroundFill,
          });
          break;
        case 'applyLayout':
          deck = applyLayoutDefToSlide(deck, i, master.id, layoutId);
          break;
        default:
          break;
      }
      return { deck, summary: mastersSummary(deck), catalogue: masterCatalogue() };
    }),
  exportPdf: protectedProcedure
    .input(z.object({ deck: slideDeckSchema }))
    .mutation(async ({ input }) => {
      const bytes = await exportDeckToPdf(input.deck);
      return {
        filename: `${input.deck.title.replace(/[^\w -]+/g, '').trim() || 'presentation'}.pdf`,
        dataBase64: bytes.toString('base64'),
        bytes: bytes.length,
      };
    }),
});
