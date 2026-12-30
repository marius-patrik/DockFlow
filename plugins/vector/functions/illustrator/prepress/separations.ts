import { evaluateDocument } from '../evaluate';
import { hexToCmyk } from '../hex-to-cmyk';
import type { VectorDocument } from '../model';
import { paintBaseColor } from '../paint-base-color';
import { type InkAlias, type InkAliasIssue, resolveInkAliases } from '../resolve-ink-aliases';
import { nodeArea } from './node-area';
import type { InkPlate } from './prepress-types';

/** Separations preview data: CMYK process plates + one plate per used
 * spot swatch, with coverage and ink-limit readout (§21). Ink aliases
 * (§8/§21) merge a spot ink onto another spot or process plate; invalid
 * aliases are named in `inkAliasIssues` and the ink keeps its own plate. */
export function separations(
  doc: VectorDocument,
  options: {
    convertSpotToProcess?: boolean | undefined;
    inkAliases?: readonly InkAlias[] | undefined;
  } = {},
): {
  plates: InkPlate[];
  totalInkMax: number;
  spotNames: string[];
  inkAliasIssues: InkAliasIssue[];
} {
  const channels = ['Cyan', 'Magenta', 'Yellow', 'Black'] as const;
  const aliasResolution = resolveInkAliases(
    doc.swatches.filter((s) => s.kind === 'spot').map((s) => s.name),
    options.inkAliases ?? [],
  );
  const plateColors = ['#00aeef', '#ec008c', '#fff200', '#000000'];
  const totals = channels.map(() => ({ objects: 0, weighted: 0, area: 0, max: 0 }));
  const spots = new Map<
    string,
    { color: string; objects: number; weighted: number; area: number; max: number }
  >();
  let totalInkMax = 0;
  for (const entry of evaluateDocument(doc, { forPrint: true })) {
    const node = entry.node;
    if (!node.visible) continue;
    const area = nodeArea(node);
    for (const item of node.appearance.items) {
      if (!item.visible || item.paint.type === 'none') continue;
      const color = paintBaseColor(item.paint, doc.swatches);
      if (!color) continue;
      const paint = item.paint;
      const swatch =
        paint.type === 'solid' && paint.swatchId
          ? doc.swatches.find((s) => s.id === paint.swatchId)
          : undefined;
      const alpha = item.opacity * node.appearance.opacity;
      if (swatch?.kind === 'spot' && !options.convertSpotToProcess) {
        const tint = (item.paint.type === 'solid' ? (item.paint.tint ?? 100) : 100) / 100;
        const target = aliasResolution.mapping[swatch.name] ?? swatch.name;
        const channel = channels.findIndex((name) => name === target);
        if (channel >= 0) {
          const total = totals[channel];
          if (total && tint * alpha > 0.001) {
            total.objects += 1;
            total.weighted += tint * alpha * area;
            total.area += area;
            total.max = Math.max(total.max, tint * alpha);
            totalInkMax = Math.max(totalInkMax, tint * alpha);
          }
          continue;
        }
        const targetSwatch = doc.swatches.find((s) => s.kind === 'spot' && s.name === target);
        const plate = spots.get(target) ?? {
          color: targetSwatch?.color ?? swatch.color,
          objects: 0,
          weighted: 0,
          area: 0,
          max: 0,
        };
        plate.objects += 1;
        plate.weighted += tint * alpha * area;
        plate.area += area;
        plate.max = Math.max(plate.max, tint * alpha);
        spots.set(target, plate);
        continue;
      }
      const cmyk = hexToCmyk(color);
      const values = [cmyk.c, cmyk.m, cmyk.y, cmyk.k].map((v) => (v / 100) * alpha);
      totalInkMax = Math.max(
        totalInkMax,
        values.reduce((a, b) => a + b, 0),
      );
      values.forEach((value, index) => {
        const total = totals[index];
        if (value <= 0.001 || !total) return;
        total.objects += 1;
        total.weighted += value * area;
        total.area += area;
        total.max = Math.max(total.max, value);
      });
    }
  }
  const plates: InkPlate[] = channels.map((name, index) => {
    const total = totals[index] ?? { objects: 0, weighted: 0, area: 0, max: 0 };
    return {
      name,
      kind: 'process',
      color: plateColors[index] ?? '#000000',
      objects: total.objects,
      coverage: total.area ? total.weighted / total.area : 0,
      maxInk: total.max,
    };
  });
  for (const [name, plate] of spots) {
    plates.push({
      name,
      kind: 'spot',
      color: plate.color,
      objects: plate.objects,
      coverage: plate.area ? plate.weighted / plate.area : 0,
      maxInk: plate.max,
    });
  }
  return {
    plates,
    totalInkMax,
    spotNames: [...spots.keys()],
    inkAliasIssues: aliasResolution.issues,
  };
}
