import JSZip from 'jszip';
import { PDFDocument, rgb } from 'pdf-lib';
import sharp from 'sharp';
import { z } from 'zod';
import { remapDocumentColors, usedColors } from '../lib/illustrator/appearance';
import {
  type ExportFormatRow,
  type ExportHistoryEntry,
  newId,
  normalizeDocument,
  type VectorDocument,
} from '../lib/illustrator/model';
import { exportSvg, importSvg } from '../lib/illustrator/svg';
import {
  accessibilityTree,
  animatedSvgMarkup,
  collectAsset,
  defaultExportRows,
  iconPresetRows,
  imageMapHtml,
  optimizeSvg,
  type PlannedExport,
  planArtboardExports,
  planAssetExports,
  quantizePalette,
  setObjectWebAttributes,
  simulateDocumentPalette,
  slicesFromGuides,
  slicesFromSelection,
  textContrastReport,
} from '../lib/illustrator/web-export';
import {
  announcementText,
  controlPanelContents,
  DEFAULT_SHORTCUTS,
  defaultVectorPreferences,
  exportShortcutSet,
  findShortcutConflicts,
  importShortcutSet,
  normalizeVectorPreferences,
  propertiesSectionsFor,
  WORKSPACE_PRESETS,
} from '../lib/illustrator/workspace';
import { jsonObjectWithinBytes } from './bounded-json';
import { protectedProcedure } from './procedure';

/**
 * Illustrator slice-9 procedures (parity §17 3D output, §22 web/export,
 * §23 workspaces/customisation, §24 accessibility): Export for Screens,
 * Asset Export, slices + image maps, Save for Web (palette/colour
 * table/JPEG/SVG options, 2-up/4-up compare), icon presets, batch zip
 * with export history + re-export, copy/paste SVG, animated SVG,
 * colour-vision simulation, contrast, accessibility tree, workspace /
 * shortcut / preference data. Rendering server-side (sharp/pdf-lib/
 * JSZip, already in the stack); every procedure auto-projects as an
 * MCP tool (dockflow_illustrator_*). No new dependencies.
 */
const documentInput = jsonObjectWithinBytes(16 * 1024 * 1024);
const doc = (input: { document: unknown }): VectorDocument => normalizeDocument(input.document);

const rowInput = z.object({
  format: z.enum(['png', 'jpeg', 'svg', 'pdf', 'webp', 'avif', 'gif']),
  scaleMode: z.enum(['scale', 'width', 'height', 'fit']).default('scale'),
  scale: z.number().min(0.01).max(16).default(1),
  width: z.number().min(1).max(20000).optional(),
  height: z.number().min(1).max(20000).optional(),
  suffix: z.string().max(40).default(''),
  quality: z.number().int().min(1).max(100).optional(),
});

async function renderPlan(document: VectorDocument, plan: PlannedExport): Promise<Buffer> {
  const svg = exportSvg(document, {
    viewBox: { x: plan.x, y: plan.y, width: plan.width, height: plan.height },
    nodeIds: plan.nodeIds,
  });
  if (plan.row.format === 'svg') return Buffer.from(svg);
  const density = Math.min(1200, Math.max(18, 72 * plan.size.scale));
  const pipeline = sharp(Buffer.from(svg), { density }).resize({
    width: plan.size.width,
    height: plan.size.height,
    fit: 'fill',
  });
  const quality = plan.row.quality ?? 90;
  switch (plan.row.format) {
    case 'png':
      return pipeline.png().toBuffer();
    case 'jpeg':
      return pipeline.flatten({ background: '#ffffff' }).jpeg({ quality }).toBuffer();
    case 'webp':
      return pipeline.webp({ quality }).toBuffer();
    case 'avif':
      return pipeline.avif({ quality }).toBuffer();
    case 'gif':
      return pipeline.gif().toBuffer();
    case 'pdf': {
      // One-page PDF sized to the target box, artwork rendered into it.
      const png = await pipeline.png().toBuffer();
      const pdf = await PDFDocument.create();
      const image = await pdf.embedPng(png);
      const page = pdf.addPage([plan.width, plan.height]);
      page.drawRectangle({
        x: 0,
        y: 0,
        width: plan.width,
        height: plan.height,
        color: rgb(1, 1, 1),
      });
      page.drawImage(image, { x: 0, y: 0, width: plan.width, height: plan.height });
      if (document.metadata.title) pdf.setTitle(document.metadata.title);
      return Buffer.from(await pdf.save());
    }
    default:
      return pipeline.png().toBuffer();
  }
}

async function zipPlans(
  document: VectorDocument,
  plans: PlannedExport[],
  kind: ExportHistoryEntry['kind'],
  planJson: string,
) {
  const zip = new JSZip();
  const files: { filename: string; bytes: number; width: number; height: number }[] = [];
  for (const plan of plans.slice(0, 200)) {
    const bytes = await renderPlan(document, plan);
    zip.file(plan.filename, bytes);
    files.push({
      filename: plan.filename,
      bytes: bytes.length,
      width: plan.size.width,
      height: plan.size.height,
    });
  }
  const archive = await zip.generateAsync({ type: 'nodebuffer' });
  const history: ExportHistoryEntry = {
    id: newId('export'),
    at: new Date().toISOString(),
    kind,
    filenames: files.map((f) => f.filename),
    totalBytes: files.reduce((sum, f) => sum + f.bytes, 0),
    plan: planJson,
  };
  return {
    filename: `${document.name}-${kind}.zip`,
    base64: archive.toString('base64'),
    files,
    history,
    document: { ...document, exportHistory: [...document.exportHistory, history].slice(-50) },
  };
}

export const illustratorWebProcedures = {
  /** Export for Screens: artboards tab (rows per artboard or shared). */
  exportForScreens: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        rows: z.array(rowInput).max(24).optional(),
        rowsByArtboard: z.record(z.string(), z.array(rowInput).max(24)).optional(),
        template: z.string().max(200).default('{artboard}'),
      }),
    )
    .mutation(async ({ input }) => {
      const document = doc(input);
      const rowsByArtboard = input.rowsByArtboard ?? {
        '*': (input.rows ?? defaultExportRows()) as ExportFormatRow[],
      };
      const plans = planArtboardExports(
        document,
        rowsByArtboard as Record<string, ExportFormatRow[]>,
        input.template,
      );
      return zipPlans(
        document,
        plans,
        'screens',
        JSON.stringify({ rowsByArtboard, template: input.template }),
      );
    }),
  /** Asset Export: collect selection as an asset (returns updated doc). */
  collectAsset: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        nodeIds: z.array(z.string().max(200)).min(1).max(500),
        name: z.string().max(200).optional(),
      }),
    )
    .mutation(async ({ input }) => ({
      document: collectAsset(doc(input), input.nodeIds, input.name),
    })),
  /** Asset Export: export all/selected assets with per-asset rows. */
  exportAssets: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        assetIds: z.array(z.string().max(200)).max(500).optional(),
        template: z.string().max(200).default('{asset}'),
      }),
    )
    .mutation(async ({ input }) => {
      const document = doc(input);
      const assets = input.assetIds
        ? document.assets.filter((a) => input.assetIds?.includes(a.id))
        : document.assets;
      const plans = planAssetExports(document, assets, input.template);
      return zipPlans(
        document,
        plans,
        'assets',
        JSON.stringify({ assetIds: input.assetIds, template: input.template }),
      );
    }),
  /** Slices: make from selection/guides, update options, export + map. */
  makeSlices: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        source: z.enum(['selection', 'guides']),
        nodeIds: z.array(z.string().max(200)).max(500).default([]),
      }),
    )
    .mutation(async ({ input }) => {
      const document = doc(input);
      const slices =
        input.source === 'guides'
          ? slicesFromGuides(document)
          : slicesFromSelection(document, input.nodeIds);
      return { document: { ...document, slices: [...document.slices, ...slices] }, slices };
    }),
  updateSlice: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        sliceId: z.string().max(200),
        name: z.string().max(200).optional(),
        url: z.string().max(2000).optional(),
        target: z.string().max(100).optional(),
        altText: z.string().max(1000).optional(),
        background: z.string().max(40).optional(),
        type: z.enum(['image', 'no-image', 'html-text']).optional(),
        delete: z.boolean().default(false),
      }),
    )
    .mutation(async ({ input }) => {
      const document = doc(input);
      const slices = input.delete
        ? document.slices.filter((s) => s.id !== input.sliceId)
        : document.slices.map((s) =>
            s.id === input.sliceId
              ? {
                  ...s,
                  ...(input.name !== undefined ? { name: input.name } : {}),
                  ...(input.url !== undefined ? { url: input.url } : {}),
                  ...(input.target !== undefined ? { target: input.target } : {}),
                  ...(input.altText !== undefined ? { altText: input.altText } : {}),
                  ...(input.background !== undefined ? { background: input.background } : {}),
                  ...(input.type !== undefined ? { type: input.type } : {}),
                }
              : s,
          );
      return { document: { ...document, slices } };
    }),
  exportSlices: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        format: z.enum(['png', 'jpeg', 'gif', 'webp']).default('png'),
        imageSrc: z.string().max(500).default('artwork.png'),
      }),
    )
    .mutation(async ({ input }) => {
      const document = doc(input);
      const plans: PlannedExport[] = document.slices
        .filter((s) => s.type === 'image')
        .map((slice) => ({
          targetName: slice.name,
          kind: 'slice' as const,
          x: slice.x,
          y: slice.y,
          width: slice.width,
          height: slice.height,
          row: { format: input.format, scaleMode: 'scale' as const, scale: 1, suffix: '' },
          size: { width: Math.round(slice.width), height: Math.round(slice.height), scale: 1 },
          filename: `${slice.name.replace(/[^a-zA-Z0-9._-]+/g, '-')}.${input.format === 'jpeg' ? 'jpg' : input.format}`,
        }));
      const result = await zipPlans(
        document,
        plans,
        'slices',
        JSON.stringify({ format: input.format }),
      );
      return { ...result, imageMapHtml: imageMapHtml(document, input.imageSrc) };
    }),
  /**
   * Save for Web: optimised render + file-size readout, 2-up/4-up
   * compare variants, GIF/PNG-8 palette (method/dither/transparency/
   * matte), JPEG (quality/progressive/blur/ICC/metadata), SVG options.
   */
  saveForWeb: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        format: z.enum(['png', 'jpeg', 'gif', 'svg', 'webp']).default('png'),
        quality: z.number().int().min(1).max(100).default(80),
        progressive: z.boolean().default(false),
        blur: z.number().min(0).max(10).default(0),
        embedIcc: z.boolean().default(false),
        includeMetadata: z.boolean().default(false),
        paletteColors: z.number().int().min(2).max(256).default(128),
        paletteMethod: z.enum(['perceptual', 'selective', 'adaptive', 'web']).default('perceptual'),
        dither: z.number().min(0).max(1).default(0.75),
        transparency: z.boolean().default(true),
        matte: z.string().max(40).default('#ffffff'),
        colourTableEdits: z.record(z.string(), z.string()).default({}),
        svgDecimals: z.number().int().min(0).max(6).default(2),
        svgMinify: z.boolean().default(true),
        svgResponsive: z.boolean().default(true),
        svgCssMode: z
          .enum(['presentation-attributes', 'style-attributes', 'style-element'])
          .default('presentation-attributes'),
        compare: z.enum(['1-up', '2-up', '4-up']).default('1-up'),
      }),
    )
    .mutation(async ({ input }) => {
      let document = doc(input);
      const { palette, mapping } = quantizePalette(
        usedColors(document),
        input.paletteColors,
        input.paletteMethod,
      );
      const editedMapping = { ...mapping };
      for (const [from, to] of Object.entries(input.colourTableEdits)) {
        for (const key of Object.keys(editedMapping)) {
          if (editedMapping[key].toLowerCase() === from.toLowerCase()) editedMapping[key] = to;
        }
      }
      if (input.format === 'gif' || (input.format === 'png' && input.paletteColors < 256)) {
        document = remapDocumentColors(document, editedMapping);
      }
      const board = document.artboards[0];
      const render = async (quality: number, format: string) => {
        if (format === 'svg') {
          const text = optimizeSvg(exportSvg(document), {
            decimals: input.svgDecimals,
            minify: input.svgMinify,
            responsive: input.svgResponsive,
            cssMode: input.svgCssMode,
            fontMode: 'system',
            embedImages: true,
          });
          return Buffer.from(text);
        }
        let pipeline = sharp(Buffer.from(exportSvg(document)), { density: 72 }).resize({
          width: Math.round(board.width),
          height: Math.round(board.height),
          fit: 'fill',
        });
        if (input.blur > 0) pipeline = pipeline.blur(input.blur);
        if (!input.transparency || format === 'jpeg') {
          pipeline = pipeline.flatten({ background: input.matte });
        }
        if (input.embedIcc) pipeline = pipeline.withIccProfile('srgb');
        if (input.includeMetadata) {
          pipeline = pipeline.withMetadata({
            exif: { IFD0: { ImageDescription: document.metadata.description || document.name } },
          });
        }
        if (format === 'jpeg')
          return pipeline.jpeg({ quality, progressive: input.progressive }).toBuffer();
        if (format === 'gif')
          return pipeline.gif({ colours: input.paletteColors, dither: input.dither }).toBuffer();
        if (format === 'webp') return pipeline.webp({ quality }).toBuffer();
        return pipeline
          .png(
            input.paletteColors < 256
              ? { palette: true, colours: input.paletteColors, dither: input.dither }
              : {},
          )
          .toBuffer();
      };
      const bytes = await render(input.quality, input.format);
      const variantSpecs =
        input.compare === '1-up'
          ? []
          : input.compare === '2-up'
            ? [{ label: 'Original (PNG)', format: 'png', quality: 100 }]
            : [
                { label: 'Original (PNG)', format: 'png', quality: 100 },
                { label: 'JPEG 60', format: 'jpeg', quality: 60 },
                { label: 'WebP 60', format: 'webp', quality: 60 },
              ];
      const variants = [];
      for (const spec of variantSpecs) {
        const variantBytes = await render(spec.quality, spec.format);
        variants.push({
          label: spec.label,
          format: spec.format,
          bytes: variantBytes.length,
          base64: variantBytes.toString('base64'),
        });
      }
      return {
        filename: `${document.name}.${input.format === 'jpeg' ? 'jpg' : input.format}`,
        base64: bytes.toString('base64'),
        bytes: bytes.length,
        palette,
        colourTable: editedMapping,
        variants,
      };
    }),
  /** Icon export preset sets from an artboard or asset. */
  exportIcons: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        preset: z.enum(['favicon', 'app-icon', 'pwa']).default('favicon'),
        artboardId: z.string().max(200).optional(),
        assetId: z.string().max(200).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const document = doc(input);
      const rows = iconPresetRows(input.preset);
      const asset = input.assetId ? document.assets.find((a) => a.id === input.assetId) : undefined;
      const plans = asset
        ? planAssetExports(document, [{ ...asset, rows }], '{asset}')
        : planArtboardExports(
            {
              ...document,
              artboards: document.artboards.filter(
                (b) => !input.artboardId || b.id === input.artboardId,
              ),
            },
            { '*': rows },
            '{artboard}',
          );
      return zipPlans(document, plans, 'icons', JSON.stringify({ preset: input.preset }));
    }),
  /** Batch export: artboards + assets in one server run + archive. */
  batchExport: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        rows: z.array(rowInput).max(24).optional(),
        template: z.string().max(200).default('{name}-{format}'),
      }),
    )
    .mutation(async ({ input }) => {
      const document = doc(input);
      const rows = (input.rows ?? defaultExportRows()) as ExportFormatRow[];
      const plans = [
        ...planArtboardExports(document, { '*': rows }, input.template),
        ...planAssetExports(document, document.assets, input.template),
      ];
      return zipPlans(document, plans, 'batch', JSON.stringify({ rows, template: input.template }));
    }),
  /** Re-export a recorded history entry's plan (screens/assets/icons). */
  reExport: protectedProcedure
    .input(z.object({ document: documentInput, historyId: z.string().max(200) }))
    .mutation(async ({ input }) => {
      const document = doc(input);
      const entry = document.exportHistory.find((h) => h.id === input.historyId);
      if (!entry) throw new Error('Export history entry not found');
      const plan = JSON.parse(entry.plan) as Record<string, unknown>;
      if (entry.kind === 'icons') {
        const rows = iconPresetRows((plan.preset as 'favicon') ?? 'favicon');
        return zipPlans(
          document,
          planArtboardExports(document, { '*': rows }),
          'icons',
          entry.plan,
        );
      }
      if (entry.kind === 'assets') {
        return zipPlans(
          document,
          planAssetExports(document, document.assets, (plan.template as string) ?? '{asset}'),
          'assets',
          entry.plan,
        );
      }
      const rowsByArtboard = (plan.rowsByArtboard as Record<string, ExportFormatRow[]>) ?? {
        '*': defaultExportRows(),
      };
      return zipPlans(
        document,
        planArtboardExports(document, rowsByArtboard, (plan.template as string) ?? '{artboard}'),
        entry.kind,
        entry.plan,
      );
    }),
  /** Copy as SVG / export selection-or-artboard clipboard payload. */
  copyAsSvg: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        nodeIds: z.array(z.string().max(200)).max(500).optional(),
        artboardId: z.string().max(200).optional(),
        scale: z.number().min(0.1).max(8).default(1),
        format: z.enum(['svg', 'png']).default('svg'),
      }),
    )
    .mutation(async ({ input }) => {
      const document = doc(input);
      const board = input.artboardId
        ? document.artboards.find((b) => b.id === input.artboardId)
        : undefined;
      const svg = exportSvg(document, {
        viewBox: board,
        nodeIds: input.nodeIds,
      });
      if (input.format === 'png') {
        const bytes = await sharp(Buffer.from(svg), { density: 72 * input.scale })
          .png()
          .toBuffer();
        return { format: 'png' as const, base64: bytes.toString('base64'), svg };
      }
      return { format: 'svg' as const, svg, base64: Buffer.from(svg).toString('base64') };
    }),
  /** Paste SVG from clipboard as editable paths (merge into document). */
  pasteSvg: protectedProcedure
    .input(z.object({ document: documentInput, svg: z.string().max(4 * 1024 * 1024) }))
    .mutation(async ({ input }) => {
      const document = doc(input);
      const imported = importSvg(input.svg, 'Pasted artwork');
      return {
        document: { ...document, nodes: [...document.nodes, ...imported.nodes] },
        added: imported.nodes.length,
      };
    }),
  /** Animated SVG/CSS export for repeat/blend artwork (documented scope). */
  exportAnimatedSvg: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        mode: z.enum(['pulse', 'fade', 'spin']).default('pulse'),
      }),
    )
    .mutation(async ({ input }) => {
      const document = doc(input);
      return {
        filename: `${document.name}-animated.svg`,
        svg: animatedSvgMarkup(exportSvg(document), input.mode),
        scope:
          'CSS presentation animation over evaluated repeat/blend geometry; reduced-motion honoured.',
      };
    }),
  /** Alt text / decorative / hyperlink per object (Attributes panel). */
  setWebAttributes: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        nodeId: z.string().max(200),
        altText: z.string().max(2000).optional(),
        decorative: z.boolean().optional(),
        hyperlink: z.string().max(2000).optional(),
      }),
    )
    .mutation(async ({ input }) => ({
      document: setObjectWebAttributes(doc(input), input.nodeId, {
        altText: input.altText,
        decorative: input.decorative,
        hyperlink: input.hyperlink,
      }),
    })),
  /** Accessibility tree + colour-vision simulation + contrast report. */
  accessibility: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        vision: z
          .enum(['protanopia', 'deuteranopia', 'tritanopia', 'achromatopsia'])
          .default('deuteranopia'),
      }),
    )
    .mutation(async ({ input }) => {
      const document = doc(input);
      const colors = usedColors(document);
      return {
        tree: accessibilityTree(document),
        simulation: simulateDocumentPalette(document, input.vision),
        contrast: textContrastReport(
          colors.slice(0, 12).map((color) => ({
            label: color,
            foreground: color,
            background: '#ffffff',
          })),
        ),
      };
    }),
  /** Workspaces, shortcuts, preferences, contextual panel contents. */
  workspaceData: protectedProcedure
    .input(
      z.object({
        shortcuts: z.record(z.string(), z.string()).optional(),
        preferences: z.unknown().optional(),
        tool: z.string().max(100).default('select'),
        selectionKind: z.string().max(100).optional(),
        selectionCount: z.number().int().min(0).max(10000).default(0),
      }),
    )
    .mutation(async ({ input }) => {
      const shortcuts = input.shortcuts ?? DEFAULT_SHORTCUTS;
      return {
        presets: WORKSPACE_PRESETS,
        shortcuts,
        conflicts: findShortcutConflicts(shortcuts),
        shortcutSetJson: exportShortcutSet(shortcuts),
        preferences: input.preferences
          ? normalizeVectorPreferences(input.preferences)
          : defaultVectorPreferences(),
        propertiesSections: propertiesSectionsFor(
          input.selectionKind ? ({ kind: input.selectionKind } as never) : null,
        ),
        controlPanel: controlPanelContents(input.tool, input.selectionCount),
        announcement: announcementText({ type: 'tool', label: input.tool }),
      };
    }),
  importShortcuts: protectedProcedure
    .input(z.object({ json: z.string().max(256 * 1024) }))
    .mutation(async ({ input }) => {
      const shortcuts = importShortcutSet(input.json);
      return { shortcuts, conflicts: findShortcutConflicts(shortcuts) };
    }),
};
