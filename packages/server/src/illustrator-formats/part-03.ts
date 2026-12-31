/** Part 3 of 3 — split from ../illustrator-formats.ts; entry re-exports all parts. */

import { readFile, stat } from 'node:fs/promises';
import { gunzipSync, gzipSync } from 'node:zlib';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { omitUndefined } from '@dockflow/lib/omit-undefined';
import { encodeBmp } from '@dockflow/plugin-vector/functions/illustrator/encode-bmp';
import { encodePsd } from '@dockflow/plugin-vector/functions/illustrator/encode-psd';
import { encodeTga } from '@dockflow/plugin-vector/functions/illustrator/encode-tga';
import { exportDxf } from '@dockflow/plugin-vector/functions/illustrator/export-dxf';
import { exportEps } from '@dockflow/plugin-vector/functions/illustrator/export-eps';
import { importDxf } from '@dockflow/plugin-vector/functions/illustrator/import-dxf';
import { importEps } from '@dockflow/plugin-vector/functions/illustrator/import-eps';
import {
  createDocument,
  normalizeDocument,
} from '@dockflow/plugin-vector/functions/illustrator/model';
import { normalizePrintSettings } from '@dockflow/plugin-vector/functions/illustrator/normalize-print-settings';
import {
  buildXmp,
  convertColorMode,
  defaultPrintSettings,
  detectVectorFormat,
  documentStatistics,
  packageReport,
  planPrintPages,
  preflight,
  separations,
} from '@dockflow/plugin-vector/functions/illustrator/prepress';
import type { PsdLayerInput } from '@dockflow/plugin-vector/functions/illustrator/psd-types';
import type { RasterImage } from '@dockflow/plugin-vector/functions/illustrator/raster-codecs';
import { exportSvg, importSvg } from '@dockflow/plugin-vector/functions/illustrator/svg';
import { TRPCError } from '@trpc/server';
import JSZip from 'jszip';
import sharp from 'sharp';
import { z } from 'zod';
import { assertWorkspacePathAllowed } from '../assert-workspace-path-allowed';
import { convertDwgToDxf } from '../convert-dwg-to-dxf';
import { protectedProcedure } from '../procedure';
import { resolveWorkspacePath } from '../resolve-workspace-path';
import { documentInput, marksInput, PDF_PRESETS } from './part-01';
import { importPdf, printSettingsInput } from './part-02';
import { renderPdf } from './render-pdf';

/** Import vector bytes by content detection (§1/§26), shared by the
 * upload and workspace-path open routes (#1818). */
async function importVectorBytes(bytes: Buffer, filename: string) {
  const detected = detectVectorFormat(bytes, filename);
  const name = filename.replace(/\.[^.]+$/, '') || 'Imported artwork';
  switch (detected.format) {
    case 'svg':
      return {
        document: importSvg(bytes.toString('utf8'), name),
        report: { format: 'svg', objects: 0, conversions: [detected.detail] },
      };
    case 'svgz': {
      const svg = gunzipSync(bytes).toString('utf8');
      return {
        document: importSvg(svg, name),
        report: {
          format: 'svgz',
          objects: 0,
          conversions: ['gzip decompressed, then SVG import'],
        },
      };
    }
    case 'eps':
      return importEps(bytes.toString('latin1'), name);
    case 'dxf':
      return importDxf(bytes.toString('utf8'), name);
    case 'dwg': {
      // LibreDWG server-side (row 57): DWG -> DXF -> pure importer.
      // Missing dwg2dxf fails closed with an actionable error.
      const dxf = await convertDwgToDxf(bytes);
      const imported = importDxf(dxf, name);
      return {
        document: imported.document,
        report: {
          format: 'dwg',
          objects: imported.report.objects,
          conversions: [
            'DWG converted to DXF by LibreDWG dwg2dxf, then DXF import',
            ...imported.report.conversions,
          ],
        },
      };
    }
    case 'ai':
    case 'pdf':
      return importPdf(bytes, name);
    default:
      return {
        document: createDocument(name),
        report: {
          format: detected.format,
          objects: 0,
          conversions: [
            `${detected.detail}: no vector importer for this format yet (raster files place as images in §15)`,
          ],
        },
      };
  }
}

export const illustratorFormatsProcedures = {
  /** Export PDF with a preset, marks/bleed, XMP (§26). */
  exportPdf: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        preset: z.enum(PDF_PRESETS).default('illustrator-default'),
        marks: marksInput.optional(),
        markOffset: z.number().min(0).max(200).default(18),
        preserveEditing: z.boolean().default(false),
        blackExport: z.enum(['accurate', 'rich']).default('accurate'),
      }),
    )
    .mutation(async ({ input }) => {
      const doc = normalizeDocument(input.document);
      const { bytes, pages, notes } = await renderPdf(doc, {
        preset: input.preset,
        marks: input.marks,
        markOffset: input.markOffset,
        embedPrivateData: input.preserveEditing,
        blackExport: input.blackExport,
      });
      return {
        filename: `${doc.name}.pdf`,
        base64: Buffer.from(bytes).toString('base64'),
        pages,
        preset: input.preset,
        notes,
      };
    }),
  /** Export .ai: PDF-compatible with private editing data (§26). */
  exportAi: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        pdfCompatible: z.boolean().default(true),
        template: z.boolean().default(false),
        blackExport: z.enum(['accurate', 'rich']).default('accurate'),
      }),
    )
    .mutation(async ({ input }) => {
      const doc = normalizeDocument(input.document);
      const { bytes, notes } = await renderPdf(doc, {
        preset: 'illustrator-default',
        embedPrivateData: true,
        blackExport: input.blackExport,
      });
      return {
        filename: `${doc.name}.${input.template ? 'ait' : 'ai'}`,
        base64: Buffer.from(bytes).toString('base64'),
        pdfCompatible: input.pdfCompatible,
        notes: [
          ...notes,
          input.pdfCompatible
            ? 'PDF-compatible content included (standard PDF artwork + private data)'
            : 'Private data only strategy still ships a PDF container for compatibility',
        ],
      };
    }),
  /** Open any supported format by content detection (§1/§26). */
  importFile: protectedProcedure
    .input(
      z.object({
        base64: z.string().max(64 * 1024 * 1024),
        filename: z.string().max(300).default('artwork'),
      }),
    )
    .mutation(async ({ input }) =>
      importVectorBytes(Buffer.from(input.base64, 'base64'), input.filename),
    ),
  /** Open a workspace artwork file by path (#1818 explorer routing:
   * .ai/.ait/.svg/.svgz/.eps/.dxf/.dwg). Same guards as document
   * readFile: workspace path resolution + internal-dir refusal. */
  importWorkspaceFile: protectedProcedure
    .input(z.object({ path: z.string().min(1).max(1024) }))
    .mutation(async ({ input }) => {
      const { abs, rel } = resolveWorkspacePath(input.path);
      await assertWorkspacePathAllowed(abs, { forbidInternalDirs: true });
      const info = await stat(abs).catch((error: unknown) => {
        ignoreCaughtError(
          'stat illustrator workspace file',
          error,
          'absent or unreadable path is reported as not found below',
        );
        return null;
      });
      if (!info || info.isDirectory()) {
        throw new TRPCError({ code: 'NOT_FOUND', message: `Not found: ${rel}` });
      }
      if (info.size > 64 * 1024 * 1024) {
        throw new TRPCError({
          code: 'PAYLOAD_TOO_LARGE',
          message: `File larger than 64 MB: ${rel}`,
        });
      }
      const bytes = await readFile(abs);
      return importVectorBytes(bytes, rel.split('/').pop() ?? rel);
    }),
  exportEps: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        marks: marksInput.optional(),
        blackExport: z.enum(['accurate', 'rich']).default('accurate'),
      }),
    )
    .mutation(async ({ input }) => {
      const doc = normalizeDocument(input.document);
      return {
        filename: `${doc.name}.eps`,
        text: exportEps(doc, { marks: input.marks, blackExport: input.blackExport }),
      };
    }),
  exportDxf: protectedProcedure
    .input(z.object({ document: documentInput }))
    .mutation(async ({ input }) => {
      const doc = normalizeDocument(input.document);
      return { filename: `${doc.name}.dxf`, text: exportDxf(doc) };
    }),
  exportSvgz: protectedProcedure
    .input(z.object({ document: documentInput }))
    .mutation(async ({ input }) => {
      const doc = normalizeDocument(input.document);
      return {
        filename: `${doc.name}.svgz`,
        base64: gzipSync(Buffer.from(exportSvg(doc))).toString('base64'),
      };
    }),
  /** Raster export (§26): PNG/JPEG/TIFF/WebP/GIF/BMP/TGA/PSD at scale or DPI. */
  exportRaster: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        format: z.enum(['png', 'jpeg', 'tiff', 'webp', 'gif', 'bmp', 'tga', 'psd']).default('png'),
        scale: z.number().min(0.1).max(16).default(2),
        quality: z.number().int().min(1).max(100).default(90),
        transparent: z.boolean().default(true),
      }),
    )
    .mutation(async ({ input }) => {
      const doc = normalizeDocument(input.document);
      const board = doc.artboards[0]!;
      const width = Math.round(board.width * input.scale);
      let pipeline = sharp(Buffer.from(exportSvg(doc)), { density: 72 * input.scale }).resize({
        width,
      });
      if (!input.transparent) pipeline = pipeline.flatten({ background: '#ffffff' });
      if (input.format === 'psd') {
        // Layered PSD (§26 write layers): render the composite plus one
        // full-canvas layer per top-level layer through the same SVG path.
        const renderRaw = async (renderDoc: typeof doc): Promise<RasterImage> => {
          let renderPipeline = sharp(Buffer.from(exportSvg(renderDoc)), {
            density: 72 * input.scale,
          }).resize({ width });
          if (!input.transparent)
            renderPipeline = renderPipeline.flatten({ background: '#ffffff' });
          const { data, info } = await renderPipeline
            .ensureAlpha()
            .raw()
            .toBuffer({ resolveWithObject: true });
          return { width: info.width, height: info.height, rgba: new Uint8Array(data) };
        };
        const composite = await renderRaw(doc);
        const notes: string[] = [];
        let layers: PsdLayerInput[] | undefined;
        if (input.transparent) {
          const topLayers = doc.layers.filter((layer) => !layer.parentId && !layer.template);
          if (topLayers.length > 64)
            notes.push(
              `PSD layer cap: ${topLayers.length - 64} top-level layer(s) beyond 64 stay in the composite only`,
            );
          if (doc.layers.some((layer) => layer.parentId))
            notes.push('Sublayers flattened into their top-level PSD layer');
          layers = [];
          for (const layer of topLayers.slice(0, 64)) {
            const subtree = new Set([layer.id]);
            let grew = true;
            while (grew) {
              grew = false;
              for (const candidate of doc.layers)
                if (
                  candidate.parentId &&
                  subtree.has(candidate.parentId) &&
                  !subtree.has(candidate.id)
                ) {
                  subtree.add(candidate.id);
                  grew = true;
                }
            }
            // Force the subtree visible (hidden layers keep their pixels,
            // PSD flag carries visibility) and strip layer appearance so
            // opacity is not applied twice: PSD layer opacity carries it.
            const layerDoc = {
              ...doc,
              nodes: doc.nodes.filter((node) => node.layerId && subtree.has(node.layerId)),
              layers: doc.layers.map((candidate) =>
                subtree.has(candidate.id)
                  ? { ...candidate, visible: true, appearance: undefined }
                  : candidate,
              ),
            };
            layers.push({
              name: layer.name || 'Layer',
              image: await renderRaw(layerDoc),
              opacity: layer.appearance?.opacity ?? 1,
              visible: layer.visible,
            });
          }
          notes.push('Blend modes write as normal; text/vector rasterised per layer');
        } else {
          notes.push('Flattened to a single Background layer (transparent off)');
        }
        const encoded = encodePsd(composite, {
          ...(layers ? { layers } : {}),
          alpha: input.transparent,
        });
        return {
          filename: `${doc.name}.psd`,
          base64: Buffer.from(encoded).toString('base64'),
          width: composite.width,
          height: composite.height,
          notes,
        };
      }
      if (input.format === 'bmp' || input.format === 'tga') {
        // sharp has no BMP/TGA encoder: raw RGBA through the pure codec.
        const { data, info } = await pipeline
          .ensureAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true });
        const image = { width: info.width, height: info.height, rgba: new Uint8Array(data) };
        const encoded =
          input.format === 'bmp'
            ? encodeBmp(image, { alpha: input.transparent })
            : encodeTga(image, { alpha: input.transparent, rle: true });
        return {
          filename: `${doc.name}.${input.format}`,
          base64: Buffer.from(encoded).toString('base64'),
          width: info.width,
          height: info.height,
        };
      }
      const bytes =
        input.format === 'png'
          ? await pipeline.png().toBuffer()
          : input.format === 'jpeg'
            ? await pipeline
                .flatten({ background: '#ffffff' })
                .jpeg({ quality: input.quality })
                .toBuffer()
            : input.format === 'tiff'
              ? await pipeline.tiff().toBuffer()
              : input.format === 'webp'
                ? await pipeline.webp({ quality: input.quality }).toBuffer()
                : await pipeline.gif().toBuffer();
      const meta = await sharp(bytes).metadata();
      return {
        filename: `${doc.name}.${input.format === 'jpeg' ? 'jpg' : input.format}`,
        base64: bytes.toString('base64'),
        width: meta.width ?? width,
        height: meta.height ?? 0,
      };
    }),
  /** Separations preview data (§21). */
  separations: protectedProcedure
    .input(z.object({ document: documentInput }))
    .mutation(async ({ input }) => separations(normalizeDocument(input.document))),
  /** Preflight (§21). */
  preflight: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        inkLimit: z.number().min(0.5).max(4).default(3),
        availableFonts: z.array(z.string().max(100)).max(2000).optional(),
      }),
    )
    .mutation(async ({ input }) =>
      preflight(normalizeDocument(input.document), {
        inkLimit: input.inkLimit,
        availableFonts: input.availableFonts,
      }),
    ),
  /** Print page plan + rendered print PDF (identical renderer, §21). */
  printDocument: protectedProcedure
    .input(z.object({ document: documentInput, settings: printSettingsInput }))
    .mutation(async ({ input }) => {
      const doc = normalizeDocument(input.document);
      const settings = normalizePrintSettings({ ...defaultPrintSettings(), ...input.settings });
      const plan = planPrintPages(doc, settings);
      const { bytes, notes } = await renderPdf(doc, {
        preset: settings.output === 'separations' ? 'press-quality' : 'high-quality-print',
        marks: settings.marks,
        markOffset: settings.markOffset,
        printSettings: settings,
      });
      return {
        filename: `${doc.name}-print.pdf`,
        base64: Buffer.from(bytes).toString('base64'),
        plan,
        copies: settings.copies,
        collate: settings.collate,
        notes: [
          ...notes,
          settings.output === 'separations'
            ? 'Separations output: press PDF with plate data in separations preview'
            : 'Composite output',
        ],
      };
    }),
  /** Package for print (§1/§21): AI + PDF + report + font notes in a zip. */
  packageDocument: protectedProcedure
    .input(z.object({ document: documentInput }))
    .mutation(async ({ input }) => {
      const doc = normalizeDocument(input.document);
      const zip = new JSZip();
      const ai = await renderPdf(doc, { embedPrivateData: true });
      const pdf = await renderPdf(doc, { preset: 'press-quality' });
      const pkg = packageReport(doc);
      zip.file(`${doc.name}.ai`, ai.bytes);
      zip.file(`${doc.name}.pdf`, pdf.bytes);
      zip.file('package-report.txt', pkg.report);
      if (pkg.links.length) {
        zip.file(
          'links/link-report.txt',
          pkg.links
            .map(
              (link) =>
                `${link.name}\t${link.embedded ? 'embedded' : link.path}\t${link.status}\t${link.effectivePpi} ppi effective`,
            )
            .join('\n'),
        );
        for (const link of pkg.links)
          zip.file(
            `links/${(link.path.split('/').pop() || link.name).replace(/[^\w. -]+/g, '_')}.txt`,
            `Placed image "${link.name}" is ${link.embedded ? 'embedded in the document' : `linked from ${link.path || '(no path)'}`} (status ${link.status}, ${link.format} ${link.colorSpace}, ${link.naturalWidth}x${link.naturalHeight}px, ${link.effectivePpi} ppi effective). Link files are referenced, not copied, by Dockflow package.`,
          );
      }
      for (const font of pkg.fonts)
        zip.file(
          `fonts/${font}.txt`,
          `Font "${font}" is referenced by ${doc.name}. Font files are not embedded by Dockflow; PDF export subsets standard fonts and outlines are available via Type > Create Outlines.`,
        );
      const base64 = await zip.generateAsync({ type: 'base64', compression: 'DEFLATE' });
      return { filename: `${doc.name}-package.zip`, base64, files: pkg.files, report: pkg.report };
    }),
  /** Document Setup + Info (§1): colour mode, bleed, metadata, XMP. */
  documentSetup: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        colorMode: z.enum(['rgb', 'cmyk']).optional(),
        bleed: z
          .object({
            top: z.number().min(0).max(2000),
            right: z.number().min(0).max(2000),
            bottom: z.number().min(0).max(2000),
            left: z.number().min(0).max(2000),
          })
          .optional(),
        metadata: z
          .object({
            title: z.string().max(500).optional(),
            author: z.string().max(500).optional(),
            description: z.string().max(4000).optional(),
            keywords: z.array(z.string().max(100)).max(100).optional(),
            copyrightStatus: z.enum(['unknown', 'copyrighted', 'public-domain']).optional(),
            copyrightNotice: z.string().max(1000).optional(),
            copyrightUrl: z.string().max(1000).optional(),
          })
          .optional(),
      }),
    )
    .mutation(async ({ input }) => {
      let doc = normalizeDocument(input.document);
      let shifts: { from: string; to: string; name: string }[] = [];
      if (input.colorMode && input.colorMode !== doc.colorMode) {
        const converted = convertColorMode(doc, input.colorMode);
        doc = converted.document;
        shifts = converted.shifts;
      }
      if (input.bleed) doc = { ...doc, bleed: input.bleed };
      if (input.metadata)
        doc = { ...doc, metadata: { ...doc.metadata, ...omitUndefined(input.metadata) } };
      return { document: doc, shifts, statistics: documentStatistics(doc), xmp: buildXmp(doc) };
    }),
};
