import { defaultMagicWand } from './default-magic-wand';
import type { VectorDocument } from './model';
import { paintBaseColor } from './paint-base-color';
import { proxyPaint } from './proxy-paint';
import { selectableTopLevel } from './selectable-top-level';
import type { MagicWandOptions } from './selection';
import { findNode } from './selection-find-node';
import { rgb } from './selection-rgb';

const colourDistance = (a: string | null, b: string | null): number => {
  if (a === b) return 0;
  const ca = rgb(a);
  const cb = rgb(b);
  if (!ca || !cb) return Number.POSITIVE_INFINITY;
  return Math.hypot(ca[0] - cb[0], ca[1] - cb[1], ca[2] - cb[2]);
};

export function magicWand(
  doc: VectorDocument,
  referenceId: string,
  options: MagicWandOptions = defaultMagicWand(),
): string[] {
  const reference = findNode(doc, referenceId);
  if (!reference) return [];
  const refFill = paintBaseColor(proxyPaint(reference.appearance, 'fill'), doc.swatches);
  const refStroke = paintBaseColor(proxyPaint(reference.appearance, 'stroke'), doc.swatches);
  const refWeight =
    reference.appearance.items.find((i) => i.kind === 'stroke')?.stroke?.weight ?? 0;
  const selectable = new Set(selectableTopLevel(doc));
  return doc.nodes
    .filter((node) => {
      if (!selectable.has(node.id)) return false;
      if (
        options.fillColour &&
        colourDistance(paintBaseColor(proxyPaint(node.appearance, 'fill'), doc.swatches), refFill) >
          options.tolerance
      )
        return false;
      if (
        options.strokeColour &&
        colourDistance(
          paintBaseColor(proxyPaint(node.appearance, 'stroke'), doc.swatches),
          refStroke,
        ) > options.tolerance
      )
        return false;
      const weight = node.appearance.items.find((i) => i.kind === 'stroke')?.stroke?.weight ?? 0;
      if (options.strokeWeight && Math.abs(weight - refWeight) > options.tolerance / 32)
        return false;
      if (
        options.opacity &&
        Math.abs(node.appearance.opacity - reference.appearance.opacity) > options.tolerance / 255
      )
        return false;
      if (
        options.blendingMode &&
        (node.appearance.blendMode ?? 'normal') !== (reference.appearance.blendMode ?? 'normal')
      )
        return false;
      return true;
    })
    .map((n) => n.id);
}
