/** presentations router procedures, part 2 of 4 — merged by ../presentations.ts. */

import { addComment } from '@dockflow/client/lib/add-comment';
import { alignShapes } from '@dockflow/client/lib/align-shapes';
import { applyWordArt } from '@dockflow/client/lib/apply-word-art';
import { autoCorrectText } from '@dockflow/client/lib/auto-correct-text';
import { buildPhotoAlbumDeck } from '@dockflow/client/lib/build-photo-album-deck';
import { classifyMediaSource } from '@dockflow/client/lib/classify-media-source';
import { commentCounts } from '@dockflow/client/lib/comment-counts';
import { commentsTextCatalogue } from '@dockflow/client/lib/comments-text-catalogue';
import { convertSmartArtToParagraphs } from '@dockflow/client/lib/convert-smart-art-to-paragraphs';
import { deleteComment } from '@dockflow/client/lib/delete-comment';
import { distributeShapes } from '@dockflow/client/lib/distribute-shapes';
import { drawnTableShape } from '@dockflow/client/lib/drawn-table-shape';
import { evaluateSheetCells } from '@dockflow/client/lib/evaluate-sheet-cells';
import { findSlideText } from '@dockflow/client/lib/find-slide-text';
import { groupShapes } from '@dockflow/client/lib/group-shapes';
import { linearToProfessional } from '@dockflow/client/lib/linear-to-professional';
import { makeEmbeddedSheetShape } from '@dockflow/client/lib/make-embedded-sheet-shape';
import { makeEquationShape } from '@dockflow/client/lib/make-equation-shape';
import { makeFieldShape } from '@dockflow/client/lib/make-field-shape';
import { makeGalleryShape } from '@dockflow/client/lib/make-gallery-shape';
import { makeIconPicture } from '@dockflow/client/lib/make-icon-picture';
import { makeInsertTable } from '@dockflow/client/lib/make-insert-table';
import { makeMediaShape } from '@dockflow/client/lib/make-media-shape';
import { makeOleShape } from '@dockflow/client/lib/make-ole-shape';
import { makePicturePlaceholder } from '@dockflow/client/lib/make-picture-placeholder';
import { makePictureShape } from '@dockflow/client/lib/make-picture-shape';
import { makeTextBox } from '@dockflow/client/lib/make-text-box';
import { makeWordArtShape } from '@dockflow/client/lib/make-word-art-shape';
import { mediaCatalogue } from '@dockflow/client/lib/media-catalogue';
import { oleVerdict } from '@dockflow/client/lib/ole-verdict';
import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { parseOnlinePictureResults } from '@dockflow/client/lib/parse-online-picture-results';
import { quickStylePatch } from '@dockflow/client/lib/quick-style-patch';
import { renderField } from '@dockflow/client/lib/render-field';
import { replacePicture } from '@dockflow/client/lib/replace-picture';
import { replaceSlideMatches } from '@dockflow/client/lib/replace-slide-matches';
import { replyToComment } from '@dockflow/client/lib/reply-to-comment';
import { resolveHeaderFooter } from '@dockflow/client/lib/resolve-header-footer';
import { rotateShapes } from '@dockflow/client/lib/rotate-shapes';
import { searchEmoji } from '@dockflow/client/lib/search-emoji';
import { searchStockImages } from '@dockflow/client/lib/search-stock-images';
import { searchStockVideos } from '@dockflow/client/lib/search-stock-videos';
import { setCommentResolved } from '@dockflow/client/lib/set-comment-resolved';
import { QUICK_STYLES, SHAPE_CATEGORIES, SHAPE_GALLERY } from '@dockflow/client/lib/slide-drawing';
import { DEFAULT_AUTOCORRECT, EDITING_CATALOGUE } from '@dockflow/client/lib/slide-editing';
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
} from '@dockflow/client/lib/slide-illustrations';
import {
  ICON_PICTURES,
  ONLINE_PICTURE_PROVIDERS,
  STOCK_CATEGORIES,
  TABLE_GRID_COLS,
  TABLE_GRID_ROWS,
} from '@dockflow/client/lib/slide-insert';
import { slideDeckSchema, slideSchema, slideShapeSchema } from '@dockflow/client/lib/slide-model';
import { stepFontSize } from '@dockflow/client/lib/step-font-size';
import { symbolFromCode } from '@dockflow/client/lib/symbol-from-code';
import { ungroupShapes } from '@dockflow/client/lib/ungroup-shapes';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { fetchUpstream } from '../fetch-upstream';
import { protectedProcedure } from '../procedure';

export const presentationsProceduresPart02 = {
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
        input.only ? omitUndefined(input.only) : undefined,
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
      } catch (error) {
        ignoreCaughtError(
          'online pictures in presentations',
          error,
          'malformed or absent input is an expected validation outcome',
        );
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
};
