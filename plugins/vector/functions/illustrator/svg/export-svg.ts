import { expandStrokeItem } from '../brushes';
import { effectiveLayerState } from '../effective-layer-state';
import { evaluateDocument } from '../evaluate';
import { gradientStopColor } from '../gradient-stop-color';
import { gradientVector } from '../gradient-vector';
import {
  defaultStrokeStyle,
  nodeBounds,
  nodeSubpaths,
  type Paint,
  round,
  subpathToPathData,
  type VectorDocument,
  type VectorNode,
} from '../model';
import { paintBaseColor } from '../paint-base-color';
import { sampleGradientAt } from '../sample-gradient-at';
import { sampleGradientStops } from '../sample-gradient-stops';
import { shapeSvgElement } from '../shape-svg-element';
import { svgSlug } from '../web-export';
import { esc } from './esc';
import { strokeAttrs } from './stroke-attrs';
import type { ExportSvgOptions } from './svg-types';

export function exportSvg(doc: VectorDocument, options: ExportSvgOptions = {}): string {
  const board = options.viewBox ??
    doc.artboards[0] ?? { x: 0, y: 0, width: 800, height: 600, name: 'Artboard' };
  const defs: string[] = [];
  let defCounter = 0;
  const paintRef = (paint: Paint, node: VectorNode): string => {
    if (paint.type === 'none') return 'none';
    if (paint.type === 'solid') return paintBaseColor(paint, doc.swatches) ?? 'none';
    defCounter += 1;
    const id = `paint-${defCounter}`;
    if (paint.type === 'gradient') {
      const bounds = nodeBounds(node);
      // Midpoint diamonds expand to an extra 50%-mix stop for SVG.
      const expanded = [...paint.stops].sort((a, b) => a.offset - b.offset);
      const withMid: typeof expanded = [];
      expanded.forEach((stop, i) => {
        withMid.push(stop);
        const next = expanded[i + 1];
        if (next && stop.midpoint !== undefined && Math.abs(stop.midpoint - 0.5) > 0.001) {
          const midT = stop.offset + (next.offset - stop.offset) * stop.midpoint;
          const sampled = sampleGradientStops(paint.stops, midT, doc.swatches);
          const hex = `#${[sampled.r, sampled.g, sampled.b]
            .map((v) =>
              Math.round(Math.min(1, Math.max(0, v)) * 255)
                .toString(16)
                .padStart(2, '0'),
            )
            .join('')}`;
          withMid.push({ offset: midT, color: hex, opacity: sampled.a });
        }
      });
      const stops = withMid
        .map((stop) => {
          const color = gradientStopColor(stop, doc.swatches);
          return `<stop offset="${round(stop.offset)}" stop-color="${esc(color)}" stop-opacity="${round(stop.opacity)}"/>`;
        })
        .join('');
      const exact = ` data-dockflow-gradient="${esc(JSON.stringify(paint))}"`;
      if (paint.gradientType === 'freeform' || paint.gradientType === 'mesh') {
        // Sampled cell grid as a pattern; exact paint rides the attribute.
        const cells = 16;
        const cw = Math.max(bounds.width, 1) / cells;
        const ch = Math.max(bounds.height, 1) / cells;
        let rects = '';
        for (let row = 0; row < cells; row++) {
          for (let col = 0; col < cells; col++) {
            const pt = { x: bounds.x + (col + 0.5) * cw, y: bounds.y + (row + 0.5) * ch };
            const c = sampleGradientAt(paint, pt, bounds, doc.swatches);
            const hex = `#${[c.r, c.g, c.b]
              .map((v) =>
                Math.round(Math.min(1, Math.max(0, v)) * 255)
                  .toString(16)
                  .padStart(2, '0'),
              )
              .join('')}`;
            rects += `<rect x="${round(col * cw)}" y="${round(row * ch)}" width="${round(cw + 0.5)}" height="${round(ch + 0.5)}" fill="${hex}" fill-opacity="${round(c.a)}"/>`;
          }
        }
        defs.push(
          `    <pattern id="${id}" width="${round(Math.max(bounds.width, 1))}" height="${round(Math.max(bounds.height, 1))}" patternUnits="userSpaceOnUse" patternTransform="translate(${round(bounds.x)} ${round(bounds.y)})"${exact}>${rects}</pattern>`,
        );
      } else if (paint.gradientType === 'linear') {
        const { start, end } = gradientVector(paint, bounds);
        defs.push(
          `    <linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${round(start.x)}" y1="${round(start.y)}" x2="${round(end.x)}" y2="${round(end.y)}"${exact}>${stops}</linearGradient>`,
        );
      } else {
        const cx = paint.vector ? paint.vector.x1 : 0.5;
        const cy = paint.vector ? paint.vector.y1 : 0.5;
        const fx = paint.focal ? paint.focal.x : cx;
        const fy = paint.focal ? paint.focal.y : cy;
        defs.push(
          `    <radialGradient id="${id}" cx="${round(cx)}" cy="${round(cy)}" fx="${round(fx)}" fy="${round(fy)}" r="0.5"${exact}>${stops}</radialGradient>`,
        );
      }
    } else {
      const size = Math.max(paint.scale, 2);
      const tile =
        paint.motif === 'stripes'
          ? `<rect width="${round(size / 2)}" height="${round(size)}" fill="${esc(paint.foreground)}"/>`
          : paint.motif === 'checker'
            ? `<rect width="${round(size / 2)}" height="${round(size / 2)}" fill="${esc(paint.foreground)}"/><rect x="${round(size / 2)}" y="${round(size / 2)}" width="${round(size / 2)}" height="${round(size / 2)}" fill="${esc(paint.foreground)}"/>`
            : paint.motif === 'dots'
              ? `<circle cx="${round(size / 2)}" cy="${round(size / 2)}" r="${round(size * 0.28)}" fill="${esc(paint.foreground)}"/>`
              : `<rect width="${round(size * 0.12)}" height="${round(size)}" fill="${esc(paint.foreground)}"/><rect width="${round(size)}" height="${round(size * 0.12)}" fill="${esc(paint.foreground)}"/>`;
      const background = paint.background
        ? `<rect width="${round(size)}" height="${round(size)}" fill="${esc(paint.background)}"/>`
        : '';
      defs.push(
        `    <pattern id="${id}" width="${round(size)}" height="${round(size)}" patternUnits="userSpaceOnUse" patternTransform="translate(${round(paint.offsetX)} ${round(paint.offsetY)}) rotate(${round(paint.rotation)})" data-dockflow-pattern="${esc(JSON.stringify(paint))}">${background}${tile}</pattern>`,
      );
    }
    return `url(#${id})`;
  };
  const renderNode = (node: VectorNode, indent: string): string[] => {
    const parts = renderNodeRaw(node, indent);
    if (parts.length === 0) return parts;
    // Accessibility + web (§22/§24): alt/title/desc, decorative, hyperlink.
    const label = node.decorative ? '' : (node.altText ?? '');
    const title = label ? `${indent}<title>${esc(label)}</title>` : '';
    const desc = label ? `${indent}<desc>${esc(label)}</desc>` : '';
    const aria = node.decorative
      ? ' aria-hidden="true"'
      : label
        ? ` role="img" aria-label="${esc(label)}"`
        : '';
    if (!node.hyperlink && !label && !node.decorative) return parts;
    const inner = [title, desc, ...parts].filter(Boolean);
    if (node.hyperlink) {
      return [`${indent}<a href="${esc(node.hyperlink)}"${aria}>`, ...inner, `${indent}</a>`];
    }
    return [`${indent}<g${aria}>`, ...inner, `${indent}</g>`];
  };
  const renderNodeRaw = (node: VectorNode, indent: string): string[] => {
    if (!node.visible) return [];
    // Live effects and envelope/blend/repeat containers export as their
    // evaluated artwork (parameters stay in the Dockflow document).
    const isLiveContainer = node.kind === 'group' && (node.envelope || node.blend || node.repeat);
    if (isLiveContainer || (node.appearance.effects ?? []).some((effect) => effect.visible)) {
      return evaluateDocument({ ...doc, nodes: [node] }).flatMap((entry) =>
        renderNode(entry.node, indent),
      );
    }
    if (node.kind === 'group') {
      const attrs: string[] = [`id="${svgSlug(node.name)}" class="${svgSlug(node.name)}"`];
      if (node.appearance.opacity < 1) attrs.push(`opacity="${round(node.appearance.opacity)}"`);
      const styles: string[] = [];
      if (node.appearance.blendMode && node.appearance.blendMode !== 'normal')
        styles.push(`mix-blend-mode:${node.appearance.blendMode}`);
      if (node.appearance.isolateBlending) styles.push('isolation:isolate');
      if (styles.length) attrs.push(`style="${styles.join(';')}"`);
      let children = node.children;
      if (node.clip && children.length > 0) {
        const clipNode = children[children.length - 1];
        defCounter += 1;
        const clipId = `clip-${defCounter}`;
        const clipPaths = (clipNode ? nodeSubpaths(clipNode) : [])
          .map((sp) => `      <path d="${subpathToPathData(sp)}"/>`)
          .join('\n');
        defs.push(`    <clipPath id="${clipId}">\n${clipPaths}\n    </clipPath>`);
        attrs.push(`clip-path="url(#${clipId})"`);
        children = node.clipAppearanceRetained ? children : children.slice(0, -1);
      }
      if (node.opacityMask) {
        defCounter += 1;
        const maskId = `mask-${defCounter}`;
        const maskBody = node.opacityMask.nodes
          .flatMap((maskNode) => renderNode(maskNode, '      '))
          .join('\n');
        defs.push(
          `    <mask id="${maskId}" mask-type="luminance" maskUnits="userSpaceOnUse" x="-100000" y="-100000" width="200000" height="200000">\n${maskBody}\n    </mask>`,
        );
        attrs.push(`mask="url(#${maskId})"`);
        if (node.opacityMask.invert) attrs.push('data-dockflow-mask-invert="true"');
      }
      return [
        `${indent}<g ${attrs.join(' ')}>`,
        ...children.flatMap((child) => renderNode(child, `${indent}  `)),
        `${indent}</g>`,
      ];
    }
    if (node.kind === 'symbol') {
      const transform = node.rotation
        ? ` transform="rotate(${round(node.rotation)} ${round(node.x + node.width / 2)} ${round(node.y + node.height / 2)})"`
        : '';
      const fill = node.overrides?.fillColor ? ` fill="${esc(node.overrides.fillColor)}"` : '';
      const opacity =
        node.appearance.opacity * (node.overrides?.opacity ?? 1) < 1
          ? ` opacity="${round(node.appearance.opacity * (node.overrides?.opacity ?? 1))}"`
          : '';
      return [
        `${indent}<use href="#symbol-${esc(node.symbolId)}" x="${round(node.x)}" y="${round(node.y)}" width="${round(node.width)}" height="${round(node.height)}"${transform}${fill}${opacity}/>`,
      ];
    }
    if (node.kind === 'image') {
      const href = node.src ?? node.linkPath ?? '';
      const crop = node.crop ?? { top: 0, right: 0, bottom: 0, left: 0 };
      const opacity =
        node.appearance.opacity < 1 ? ` opacity="${round(node.appearance.opacity)}"` : '';
      const clip =
        crop.top || crop.right || crop.bottom || crop.left
          ? ` clip-path="inset(${round(crop.top * 100)}% ${round(crop.right * 100)}% ${round(crop.bottom * 100)}% ${round(crop.left * 100)}%)"`
          : '';
      return [
        `${indent}<image id="${svgSlug(node.name)}" class="${svgSlug(node.name)}" href="${esc(href)}" x="${round(node.x)}" y="${round(node.y)}" width="${round(node.width)}" height="${round(node.height)}" preserveAspectRatio="none"${opacity}${clip}/>`,
      ];
    }
    const parts: string[] = [];
    const d = nodeSubpaths(node).map(subpathToPathData).join(' ');
    // Stack stored top-first; SVG paints in document order.
    for (const item of [...node.appearance.items].reverse()) {
      if (!item.visible || item.paint.type === 'none') continue;
      const expanded = expandStrokeItem(doc, node, item);
      if (expanded) {
        // Brush/width strokes export as their expanded artwork.
        for (const expandedNode of expanded) parts.push(...renderNode(expandedNode, indent));
        continue;
      }
      const ref = paintRef(item.paint, node);
      const opacity = round(node.appearance.opacity * item.opacity);
      const blendMode = item.blendMode !== 'normal' ? item.blendMode : node.appearance.blendMode;
      const blend =
        blendMode && blendMode !== 'normal' ? ` style="mix-blend-mode:${blendMode}"` : '';
      if (node.kind === 'text' && !node.glyphSubpaths && item.kind === 'fill') {
        const ch = node.character ?? {};
        const anchor =
          node.paragraph?.align === 'center'
            ? ' text-anchor="middle"'
            : node.paragraph?.align === 'right'
              ? ' text-anchor="end"'
              : '';
        const family = ch.fontFamily ? ` font-family="${esc(ch.fontFamily)}"` : '';
        const spacing = ch.tracking
          ? ` letter-spacing="${round((ch.tracking / 1000) * node.fontSize)}"`
          : '';
        const decoration =
          ch.underline || ch.strikethrough
            ? ` text-decoration="${[ch.underline ? 'underline' : '', ch.strikethrough ? 'line-through' : ''].filter(Boolean).join(' ')}"`
            : '';
        const tspans = node.text
          .split('\n')
          .map(
            (line, i) =>
              `<tspan x="${round(node.x)}" dy="${i === 0 ? 0 : round(ch.leading || node.fontSize * 1.2)}">${esc(line)}</tspan>`,
          )
          .join('');
        parts.push(
          `${indent}<text x="${round(node.x)}" y="${round(node.y)}" font-size="${round(node.fontSize)}"${family}${spacing}${anchor}${decoration} fill="${esc(ref)}" fill-opacity="${opacity}"${blend}>${tspans}</text>`,
        );
      } else if (item.kind === 'fill') {
        const rule =
          node.kind === 'path' && node.fillRule === 'evenodd' ? ' fill-rule="evenodd"' : '';
        const exact = node.kind === 'shape' ? shapeSvgElement(node) : null;
        parts.push(
          exact
            ? `${indent}${exact.replace('/>', ` id="${svgSlug(node.name)}" class="${svgSlug(node.name)}" fill="${esc(ref)}" fill-opacity="${opacity}" stroke="none"${blend}/>`)}`
            : `${indent}<path id="${svgSlug(node.name)}" class="${svgSlug(node.name)}" d="${d}" fill="${esc(ref)}" fill-opacity="${opacity}" stroke="none"${rule}${blend}/>`,
        );
      } else {
        const style = item.stroke ?? defaultStrokeStyle();
        const exactStroke = node.kind === 'shape' ? shapeSvgElement(node) : null;
        parts.push(
          exactStroke
            ? `${indent}${exactStroke.replace('/>', ` id="${svgSlug(node.name)}" class="${svgSlug(node.name)}" fill="none" stroke="${esc(ref)}" stroke-opacity="${opacity}" ${strokeAttrs(style)}${blend}/>`)}`
            : `${indent}<path id="${svgSlug(node.name)}" class="${svgSlug(node.name)}" d="${d}" fill="none" stroke="${esc(ref)}" stroke-opacity="${opacity}" ${strokeAttrs(style)}${blend}/>`,
        );
      }
    }
    return parts;
  };
  // Symbol definitions first so <use> instances resolve; viewBox is the
  // definition bounds, matching instance x/y/width/height placement.
  for (const symbol of doc.symbols) {
    const boxes = symbol.nodes.map((node) => nodeBounds(node));
    const x = boxes.length ? Math.min(...boxes.map((b) => b.x)) : 0;
    const y = boxes.length ? Math.min(...boxes.map((b) => b.y)) : 0;
    const width = boxes.length ? Math.max(...boxes.map((b) => b.x + b.width)) - x : 100;
    const height = boxes.length ? Math.max(...boxes.map((b) => b.y + b.height)) - y : 100;
    defs.push(
      `    <symbol id="symbol-${esc(symbol.id)}" viewBox="${round(x)} ${round(y)} ${round(width || 1)} ${round(height || 1)}">`,
      ...symbol.nodes.flatMap((child) => renderNode(child, '      ')),
      '    </symbol>',
    );
  }
  const exportNodes = (
    options.nodeIds ? doc.nodes.filter((node) => options.nodeIds?.includes(node.id)) : doc.nodes
  ).filter((node) => {
    const state = effectiveLayerState(doc, node.layerId);
    return state.visible && state.print;
  });
  const parts = exportNodes.flatMap((node) => [
    `  <g data-dockflow-layer="${esc(node.layerId ?? doc.activeLayerId)}">`,
    ...renderNode(node, '    '),
    '  </g>',
  ]);
  if (options.background) {
    parts.unshift(
      `  <rect x="${board.x}" y="${board.y}" width="${board.width}" height="${board.height}" fill="${esc(options.background)}"/>`,
    );
  }
  const metadata = encodeURIComponent(
    JSON.stringify({
      swatches: doc.swatches,
      graphicStyles: doc.graphicStyles,
      characterStyles: doc.characterStyles,
      paragraphStyles: doc.paragraphStyles,
      brushes: doc.brushes,
      symbols: doc.symbols,
      widthProfiles: doc.widthProfiles,
      transparencyGrid: doc.transparencyGrid,
      rasterEffectsResolution: doc.rasterEffectsResolution,
      recentColors: doc.recentColors,
      artboards: doc.artboards,
      activeArtboardId: doc.activeArtboardId,
      artboardPresets: doc.artboardPresets,
      layers: doc.layers,
      activeLayerId: doc.activeLayerId,
      layerComps: doc.layerComps,
      pasteRemembersLayers: doc.pasteRemembersLayers,
    }),
  );
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${board.x} ${board.y} ${board.width} ${board.height}" width="${board.width}" height="${board.height}">`,
    `  <metadata data-dockflow="${metadata}"/>`,
    ...(defs.length ? ['  <defs>', ...defs, '  </defs>'] : []),
    ...parts,
    '</svg>',
    '',
  ].join('\n');
}
