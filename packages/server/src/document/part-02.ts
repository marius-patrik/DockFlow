/** document router procedures, part 2 of 3 — merged by ../document.ts. */
import { readFile, stat } from 'node:fs/promises';
import { applyXmlMapping } from '@dockflow/client/lib/document/apply-xml-mapping';
import { autoFitColumnWidths } from '@dockflow/client/lib/document/auto-fit-column-widths';
import { buildCoverPage } from '@dockflow/client/lib/document/build-cover-page';
import { buildEmptyTable } from '@dockflow/client/lib/document/build-empty-table';
import { buildQuickTable } from '@dockflow/client/lib/document/build-quick-table';
import { buildTableBlock } from '@dockflow/client/lib/document/build-table-block';
import { canEditContentControl } from '@dockflow/client/lib/document/can-edit-content-control';
import { canEditLegacyFormField } from '@dockflow/client/lib/document/can-edit-legacy-form-field';
import {
  CHART_CATEGORIES,
  CHART_COLOUR_SCHEMES,
  CHART_QUICK_LAYOUTS,
  CHART_STYLES,
  CHART_TYPES,
} from '@dockflow/client/lib/document/chart';
import { chartDataToText } from '@dockflow/client/lib/document/chart-data-to-text';
import { chartSvg } from '@dockflow/client/lib/document/chart-svg';
import { chartToText } from '@dockflow/client/lib/document/chart-to-text';
import { collectContentControls } from '@dockflow/client/lib/document/collect-content-controls';
import { collectCrossReferenceTargets } from '@dockflow/client/lib/document/collect-cross-reference-targets';
import { contentControlCatalogue } from '@dockflow/client/lib/document/content-control-catalogue';
import { crossReferenceDisplay } from '@dockflow/client/lib/document/cross-reference-display';
import { deleteCells } from '@dockflow/client/lib/document/delete-cells';
import { deleteColumns } from '@dockflow/client/lib/document/delete-columns';
import { deleteRows } from '@dockflow/client/lib/document/delete-rows';
import { distributeColumnWidths } from '@dockflow/client/lib/document/distribute-column-widths';
import { evaluateTableFormula } from '@dockflow/client/lib/document/evaluate-table-formula';
import {
  FOOTER_GALLERY,
  HEADER_GALLERY,
  PAGE_NUMBER_GALLERY,
} from '@dockflow/client/lib/document/header-footer';
import { headerFooterTypst } from '@dockflow/client/lib/document/header-footer-typst';
import { insertCells } from '@dockflow/client/lib/document/insert-cells';
import { insertColumns } from '@dockflow/client/lib/document/insert-columns';
import { COVER_TEMPLATES } from '@dockflow/client/lib/document/insert-pages';
import { insertRows } from '@dockflow/client/lib/document/insert-rows';
import { QUICK_TABLES } from '@dockflow/client/lib/document/insert-tables';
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
} from '@dockflow/client/lib/document/insert-text';
import { CROSS_REFERENCE_MODES, HYPERLINK_KINDS } from '@dockflow/client/lib/document/links';
import { mergeCells } from '@dockflow/client/lib/document/merge-cells';
import { normalizeChart } from '@dockflow/client/lib/document/normalize-chart';
import { normalizeContentControl } from '@dockflow/client/lib/document/normalize-content-control';
import { normalizeCoverProperties } from '@dockflow/client/lib/document/normalize-cover-properties';
import { normalizeDocumentShape } from '@dockflow/client/lib/document/normalize-document-shape';
import { normalizeGrid } from '@dockflow/client/lib/document/normalize-grid';
import { normalizeHeaderFooter } from '@dockflow/client/lib/document/normalize-header-footer';
import { normalizeHyperlink } from '@dockflow/client/lib/document/normalize-hyperlink';
import { normalizeInsertTableSpec } from '@dockflow/client/lib/document/normalize-insert-table-spec';
import { normalizePictureFormat } from '@dockflow/client/lib/document/normalize-picture-format';
import { normalizeProtect } from '@dockflow/client/lib/document/normalize-protect';
import { normalizeTableProperties } from '@dockflow/client/lib/document/normalize-table-properties';
import { parseChartDataText } from '@dockflow/client/lib/document/parse-chart-data-text';
import { PICTURE_FORMATS } from '@dockflow/client/lib/document/picture-format';
import { resolveHeaderFooter } from '@dockflow/client/lib/document/resolve-header-footer';
import { resolveTableStyle } from '@dockflow/client/lib/document/resolve-table-style';
import { searchIcons } from '@dockflow/client/lib/document/search-icons';
import { shapeSvg } from '@dockflow/client/lib/document/shape-svg';
import {
  ICON_CATALOGUE,
  SHAPE_CATALOGUE,
  SHAPE_CATEGORIES,
  SHAPE_STYLES,
} from '@dockflow/client/lib/document/shapes';
import {
  normalizeSmartArt,
  SMARTART_CATEGORIES,
  SMARTART_COLOUR_SCHEMES,
  SMARTART_LAYOUTS,
  SMARTART_STYLES,
  smartArtSvg,
  smartArtToShapes,
  smartArtToText,
} from '@dockflow/client/lib/document/smartart';
import { sortBookmarks } from '@dockflow/client/lib/document/sort-bookmarks';
import { sortTable } from '@dockflow/client/lib/document/sort-table';
import { splitCell } from '@dockflow/client/lib/document/split-cell';
import { splitTableAtRow } from '@dockflow/client/lib/document/split-table-at-row';
import { suggestBookmarkName } from '@dockflow/client/lib/document/suggest-bookmark-name';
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
} from '@dockflow/client/lib/document/symbols';
import { tableBlockToText } from '@dockflow/client/lib/document/table-block-to-text';
import { TABLE_STYLES } from '@dockflow/client/lib/document/tables';
import { textToTableRows } from '@dockflow/client/lib/document/text-to-table-rows';
import { validateBookmarkName } from '@dockflow/client/lib/document/validate-bookmark-name';
import { validateContentControl } from '@dockflow/client/lib/document/validate-content-control';
import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { accountLocaleFor } from '../account-locale';
import { assertWorkspacePathAllowed } from '../assert-workspace-path-allowed';
import { preparePicture } from '../document-picture';
import { hostProcedure, protectedProcedure, t } from '../procedure';
import { resolveWorkspacePath } from '../resolve-workspace-path';

export const documentProceduresPart02 = {
  /** Content controls (.agents/notes/requirements/document-content-controls.md); pure. */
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
  /** Insert > Pages cover gallery (.agents/notes/requirements/document-insert-pages.md). */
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
      .mutation(async ({ ctx, input }) => {
        const accountLocale = await accountLocaleFor(ctx.session.user.id);
        const properties = normalizeCoverProperties(
          input.properties,
          new Date().toLocaleDateString(accountLocale.locale, {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
            timeZone: accountLocale.timeZone,
          }),
        );
        return { properties, blocks: buildCoverPage(input.templateId, properties) };
      }),
    /** Insert > Tables (.agents/notes/requirements/document-insert-tables.md). */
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
    /** Insert > Illustrations > Pictures (.agents/notes/requirements/document-insert-pictures.md). */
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
    /** Insert > Links (.agents/notes/requirements/document-links.md). */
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
        const targets = collectAllCrossReferenceTargets(
          input.document as Parameters<typeof collectAllCrossReferenceTargets>[0],
        );
        return {
          targets: targets.map((target) => ({
            ...target,
            display: crossReferenceDisplay(target, input.mode ?? 'full'),
          })),
        };
      }),
    /** Insert > Illustrations > Shapes & Icons (.agents/notes/requirements/document-shapes-icons.md). */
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
    /** Insert > Illustrations > SmartArt (.agents/notes/requirements/document-smartart.md). */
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
    /** Insert > Illustrations > Charts (.agents/notes/requirements/document-charts.md). */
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
    /** Insert > Header & Footer (.agents/notes/requirements/document-header-footer.md). */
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
    /** Insert > Text (.agents/notes/requirements/document-insert-text.md). */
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
          resolved: target
            ? resolveBuildingBlock(target, omitUndefined(input.context ?? {}))
            : null,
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
    /** Insert > Symbols (.agents/notes/requirements/document-symbols.md). */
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
        symbols: searchSymbols(
          input.query ?? '',
          omitUndefined({ font: input.font, subset: input.subset }),
        ).slice(0, 2000),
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
  /** Tables full feature set (.agents/notes/requirements/document-tables.md). */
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
};
