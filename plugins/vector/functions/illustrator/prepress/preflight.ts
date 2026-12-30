import { hexToCmyk } from '../hex-to-cmyk';
import type { VectorDocument } from '../model';
import { paintBaseColor } from '../paint-base-color';
import { linkInventory } from './link-inventory';
import type { PreflightIssue } from './prepress-types';
import { separations } from './separations';
import { walk } from './walk';

/** Preflight checks (§21): missing fonts (against the supplied available
 * list), RGB artwork in a CMYK document, total ink over the limit,
 * hairline strokes, overprinting white, spot usage, live transparency. */
export function preflight(
  doc: VectorDocument,
  options: {
    inkLimit?: number | undefined;
    availableFonts?: string[] | undefined;
    hairlinePt?: number | undefined;
  } = {},
): { issues: PreflightIssue[]; ok: boolean; summary: Record<string, number> } {
  const inkLimit = options.inkLimit ?? 3.0;
  const hairline = options.hairlinePt ?? 0.25;
  const issues: PreflightIssue[] = [];
  const fonts = new Set<string>();
  let transparency = 0;
  walk(doc.nodes, (node) => {
    if (node.kind === 'text') fonts.add(node.character?.fontFamily ?? 'Noto Sans');
    if (node.appearance.opacity < 1 || node.appearance.blendMode) transparency += 1;
    for (const item of node.appearance.items) {
      if (!item.visible) continue;
      if (item.opacity < 1 || item.blendMode !== 'normal') transparency += 1;
      if (item.kind === 'stroke' && item.stroke && item.stroke.weight < hairline) {
        issues.push({
          severity: 'warning',
          code: 'hairline',
          message: `Hairline stroke ${item.stroke.weight}pt on “${node.name}” may drop out in print`,
          nodeId: node.id,
        });
      }
      const color = paintBaseColor(item.paint, doc.swatches);
      if (
        item.overprint &&
        color &&
        hexToCmyk(color).k === 0 &&
        color.toLowerCase() === '#ffffff'
      ) {
        issues.push({
          severity: 'error',
          code: 'overprint-white',
          message: `Overprinting white on “${node.name}” will disappear on press`,
          nodeId: node.id,
        });
      }
    }
  });
  const links = linkInventory(doc);
  for (const link of links) {
    if (link.status === 'missing')
      issues.push({
        severity: 'error',
        code: 'missing-link',
        message: `Linked image “${link.name}” (${link.path || 'no path'}) is missing`,
        nodeId: link.nodeId,
      });
    else if (link.status === 'modified')
      issues.push({
        severity: 'warning',
        code: 'modified-link',
        message: `Linked image “${link.name}” (${link.path || 'no path'}) changed on disk since placement`,
        nodeId: link.nodeId,
      });
    if (link.effectivePpi > 0 && link.effectivePpi < 72)
      issues.push({
        severity: 'error',
        code: 'low-res-image',
        message: `Image “${link.name}” prints at ${link.effectivePpi} ppi effective (below 72 ppi)`,
        nodeId: link.nodeId,
      });
    else if (link.effectivePpi > 0 && link.effectivePpi < 150)
      issues.push({
        severity: 'warning',
        code: 'low-res-image',
        message: `Image “${link.name}” prints at ${link.effectivePpi} ppi effective (below 150 ppi)`,
        nodeId: link.nodeId,
      });
  }
  if (options.availableFonts) {
    const available = new Set(options.availableFonts.map((f) => f.toLowerCase()));
    for (const font of fonts) {
      if (!available.has(font.toLowerCase()))
        issues.push({
          severity: 'error',
          code: 'missing-font',
          message: `Font “${font}” is not available on the server`,
        });
    }
  }
  const sep = separations(doc);
  if (sep.totalInkMax > inkLimit)
    issues.push({
      severity: 'warning',
      code: 'total-ink',
      message: `Maximum total ink ${(sep.totalInkMax * 100).toFixed(0)}% exceeds the ${(inkLimit * 100).toFixed(0)}% limit`,
    });
  if (doc.colorMode === 'cmyk') {
    const rgbSwatches = doc.swatches.filter((s) => s.kind === 'process' && !s.global).length;
    if (rgbSwatches > 0)
      issues.push({
        severity: 'info',
        code: 'rgb-in-cmyk',
        message:
          'CMYK document: RGB colours convert to process CMYK on PDF/X and separations output',
      });
  }
  if (sep.spotNames.length)
    issues.push({
      severity: 'info',
      code: 'spot-colours',
      message: `Spot colours in use: ${sep.spotNames.join(', ')} (convert-to-process is a print option)`,
    });
  if (transparency > 0)
    issues.push({
      severity: 'info',
      code: 'transparency',
      message: `${transparency} object(s) use transparency/blend modes; flattener preset applies to PDF/X-1a and EPS`,
    });
  const summary = {
    errors: issues.filter((i) => i.severity === 'error').length,
    warnings: issues.filter((i) => i.severity === 'warning').length,
    info: issues.filter((i) => i.severity === 'info').length,
    fonts: fonts.size,
    plates: sep.plates.length,
    links: links.length,
    images: links.length,
  };
  return { issues, ok: summary.errors === 0, summary };
}
