/**
 * Image slice 38 (§1): server export-extras engine.
 * - Colour lookup tables baked from the visible adjustment stack
 *   (opacity-blended like the composite; masks/clipping cannot be
 *   represented in a LUT and are reported as warnings).
 * - Package/collect: linked files copied through the workspace guard,
 *   embedded smart-object sources written from their stored PNG,
 *   manifest + fonts report written beside them.
 * - Paths export: PDF-compatible .ai (pdf-lib drawing ops) + EPS text.
 * Pure rules: plugins/image/functions/image-export-extras.ts.
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import {
  bakeLut,
  format3dlLut,
  formatCubeLut,
  type LutFormat,
  lutFormatStatus,
  normalizeLutSize,
  packageManifestText,
  pathsToEps,
  planPackage,
  sanitizePackageName,
} from '@dockflow/plugin-image/functions/image-export-extras';
import { PDFDocument, rgb } from 'pdf-lib';
import { assertWorkspacePathAllowed } from './assert-workspace-path-allowed';
import { applyAdjustmentPixel, type ImageDocument } from './image-core';
import { resolveWorkspacePath } from './resolve-workspace-path';

const clamp255 = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

/** Adjustment layers that feed the LUT, in stack (composite) order. */
export function lutAdjustmentStack(doc: ImageDocument) {
  return doc.layers.filter(
    (layer) => layer.visible && layer.kind === 'adjustment' && layer.adjustment,
  );
}

export function exportColourLookup(
  doc: ImageDocument,
  options: { format?: LutFormat | undefined; size?: number | undefined } = {},
) {
  const format = options.format ?? 'cube';
  const status = lutFormatStatus(format);
  if (!status.supported) throw new Error(status.note);
  const size = normalizeLutSize(options.size);
  const stack = lutAdjustmentStack(doc);
  const warnings: string[] = [];
  for (const layer of stack) {
    if (layer.maskPngBase64 && layer.maskEnabled !== false)
      warnings.push(`Adjustment "${layer.name}" has a mask; a LUT applies it everywhere.`);
    if (layer.clipped)
      warnings.push(`Adjustment "${layer.name}" is clipped; a LUT applies it everywhere.`);
    if (layer.blendMode !== 'normal')
      warnings.push(
        `Adjustment "${layer.name}" blend mode ${layer.blendMode} is baked as normal in the LUT.`,
      );
  }
  if (!stack.length) warnings.push('No visible adjustment layers; the exported LUT is identity.');
  const grid = bakeLut(size, (r, g, b) => {
    let current: [number, number, number] = [r, g, b];
    for (const layer of stack) {
      const adjusted = applyAdjustmentPixel(
        layer.adjustment!.type,
        layer.adjustment!.params,
        current[0],
        current[1],
        current[2],
      );
      const a = Math.max(0, Math.min(1, layer.opacity));
      current = [
        clamp255(current[0] * (1 - a) + adjusted[0] * a),
        clamp255(current[1] * (1 - a) + adjusted[1] * a),
        clamp255(current[2] * (1 - a) + adjusted[2] * a),
      ];
    }
    return current;
  });
  const base = sanitizePackageName(doc.name).replace(/\.[a-z0-9]+$/i, '');
  const text = format === '3dl' ? format3dlLut(size, grid) : formatCubeLut(doc.name, size, grid);
  return {
    name: `${base}.${format}`,
    format,
    size,
    entries: grid.length,
    adjustments: stack.map((layer) => layer.name),
    warnings,
    base64: Buffer.from(text, 'utf8').toString('base64'),
    bytes: Buffer.byteLength(text),
  };
}

async function outputDir(
  accountDir: string,
  doc: ImageDocument,
  folder: string | undefined,
  suffix: string,
): Promise<{ abs: string; label: string }> {
  if (folder) {
    const resolved = resolveWorkspacePath(folder);
    await assertWorkspacePathAllowed(resolved.abs);
    return { abs: resolved.abs, label: resolved.rel };
  }
  const name = `${sanitizePackageName(doc.name).replace(/\.[a-z0-9]+$/i, '')}-${suffix}`;
  return { abs: join(accountDir, name), label: name };
}

export async function packageDocument(
  accountDir: string,
  doc: ImageDocument,
  options: { folder?: string | undefined } = {},
) {
  const plan = planPackage(doc.layers);
  const dir = await outputDir(accountDir, doc, options.folder, 'package');
  const linksDir = join(dir.abs, 'Links');
  await mkdir(linksDir, { recursive: true });
  const collected: { packageName: string; bytes: number; status: string }[] = [];
  const errors: { path: string; error: string }[] = [];

  for (const asset of plan.assets) {
    const layer = doc.layers.find((l) => l.id === asset.layerId);
    const target = join(linksDir, asset.packageName);
    try {
      if (asset.kind === 'linked' && asset.sourceRef) {
        const resolved = resolveWorkspacePath(asset.sourceRef);
        await assertWorkspacePathAllowed(resolved.abs);
        const bytes = await readFile(resolved.abs);
        await mkdir(dirname(target), { recursive: true });
        await writeFile(target, bytes);
        collected.push({
          packageName: asset.packageName,
          bytes: bytes.length,
          status: 'copied linked file',
        });
      } else if (layer?.smartSourcePngBase64) {
        const bytes = Buffer.from(layer.smartSourcePngBase64, 'base64');
        await writeFile(target, bytes);
        collected.push({
          packageName: asset.packageName,
          bytes: bytes.length,
          status:
            asset.kind === 'linked'
              ? 'written from embedded source (linked file unavailable)'
              : 'written embedded source',
        });
      } else {
        collected.push({
          packageName: asset.packageName,
          bytes: 0,
          status: 'manifest only (no collectable bytes)',
        });
      }
    } catch (error) {
      errors.push({ path: asset.packageName, error: (error as Error).message });
      collected.push({ packageName: asset.packageName, bytes: 0, status: 'failed' });
    }
  }

  const manifest = packageManifestText(doc.name, plan, collected);
  await writeFile(join(dir.abs, 'package-manifest.txt'), manifest);
  await writeFile(
    join(dir.abs, 'package-manifest.json'),
    JSON.stringify({ document: doc.name, plan, collected, errors }, null, 2),
  );
  const fontsReport = plan.fonts.length
    ? plan.fonts
        .map(
          (font) =>
            `${font.family}\n  styles: ${font.styles.join(', ')}\n  sizes: ${font.sizes.join(', ')}\n  layers: ${font.layers.join(', ')}`,
        )
        .join('\n\n')
    : 'No type layers; no fonts used.';
  await writeFile(join(dir.abs, 'fonts-report.txt'), `${fontsReport}\n`);

  return {
    folder: dir.label,
    assets: plan.assets,
    fonts: plan.fonts,
    warnings: plan.warnings,
    collected,
    errors,
    files: [
      ...collected.filter((c) => c.bytes > 0).map((c) => `Links/${c.packageName}`),
      'package-manifest.txt',
      'package-manifest.json',
      'fonts-report.txt',
    ],
  };
}

/** PDF-compatible .ai: one page at document size, paths stroked. */
export async function pathsToAi(doc: ImageDocument): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${doc.name} paths`);
  pdf.setCreator('Dockflow');
  const page = pdf.addPage([doc.width, doc.height]);
  const flipY = (y: number) => doc.height - y;
  for (const path of doc.paths ?? []) {
    const pts = path.points;
    if (pts.length < 2 && !path.closed) continue;
    // pdf-lib has no path-stroke primitive; draw segment by segment,
    // sampling cubic segments so curves survive.
    const segments = path.closed ? pts.length : pts.length - 1;
    for (let i = 0; i < segments; i++) {
      const from = pts[i]!;
      const to = pts[(i + 1) % pts.length]!;
      const hasHandles =
        from.outX !== undefined ||
        from.outY !== undefined ||
        to.inX !== undefined ||
        to.inY !== undefined;
      let prev = { x: from.x, y: from.y };
      const steps = hasHandles ? 24 : 1;
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        let point: { x: number; y: number };
        if (hasHandles) {
          const c1 = { x: from.outX ?? from.x, y: from.outY ?? from.y };
          const c2 = { x: to.inX ?? to.x, y: to.inY ?? to.y };
          const mt = 1 - t;
          point = {
            x: mt ** 3 * from.x + 3 * mt ** 2 * t * c1.x + 3 * mt * t ** 2 * c2.x + t ** 3 * to.x,
            y: mt ** 3 * from.y + 3 * mt ** 2 * t * c1.y + 3 * mt * t ** 2 * c2.y + t ** 3 * to.y,
          };
        } else {
          point = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
        }
        page.drawLine({
          start: { x: prev.x, y: flipY(prev.y) },
          end: { x: point.x, y: flipY(point.y) },
          thickness: 1,
          color: rgb(0, 0, 0),
        });
        prev = point;
      }
    }
  }
  return Buffer.from(await pdf.save());
}

export async function exportPaths(
  doc: ImageDocument,
  options: { format?: 'ai' | 'eps' | undefined } = {},
) {
  const format = options.format ?? 'ai';
  const paths = doc.paths ?? [];
  if (!paths.length) throw new Error('Document has no work paths to export.');
  const base = sanitizePackageName(doc.name).replace(/\.[a-z0-9]+$/i, '');
  const bytes =
    format === 'eps'
      ? Buffer.from(pathsToEps(doc.name, doc.width, doc.height, paths), 'utf8')
      : await pathsToAi(doc);
  return {
    name: `${base}-paths.${format}`,
    format,
    paths: paths.map((path) => ({
      name: path.name,
      points: path.points.length,
      closed: path.closed,
    })),
    base64: bytes.toString('base64'),
    bytes: bytes.length,
  };
}
