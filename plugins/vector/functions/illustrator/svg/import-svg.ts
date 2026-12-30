import { omitUndefined } from '@dockflow/lib/omit-undefined';
import {
  type Appearance,
  createDocument,
  fillItem,
  newId,
  nodeSubpaths,
  solidPaint,
  type Vec,
  type VectorDocument,
  type VectorNode,
} from '../model';
import { appearanceOf } from './appearance-of';
import { apply } from './apply';
import { attrs } from './attrs';
import { multiply } from './multiply';
import { num } from './num';
import { parseDefs } from './parse-defs';
import { parsePathData } from './parse-path-data';
import { parseTransform } from './parse-transform';
import { IDENTITY, type Matrix } from './svg-types';
import { transformSubpaths } from './transform-subpaths';

export function importSvg(svg: string, name = 'Imported artwork'): VectorDocument {
  const doc = createDocument(name);
  const root = attrs(svg.match(/<svg[^>]*>/)?.[0] ?? '');
  const viewBox = (root.viewBox ?? '')
    .split(/[\s,]+/)
    .filter(Boolean)
    .map(Number);
  if (viewBox.length === 4) {
    const [vbX = 0, vbY = 0, vbWidth = 800, vbHeight = 600] = viewBox;
    doc.artboards[0] = {
      id: 'artboard-1',
      name: 'Artboard 1',
      ...doc.artboards[0],
      x: vbX,
      y: vbY,
      width: vbWidth,
      height: vbHeight,
    };
  } else if (root.width && root.height) {
    const firstBoard = doc.artboards[0];
    if (firstBoard) {
      firstBoard.width = num(root.width, 800);
      firstBoard.height = num(root.height, 600);
    }
  }
  const defs = parseDefs(svg);
  const metadata = svg.match(/<metadata[^>]*data-dockflow="([^"]*)"/)?.[1];
  if (metadata) {
    try {
      const parsed = JSON.parse(decodeURIComponent(metadata)) as Partial<VectorDocument>;
      if (Array.isArray(parsed.swatches)) doc.swatches = parsed.swatches;
      if (Array.isArray(parsed.graphicStyles)) doc.graphicStyles = parsed.graphicStyles;
      if (Array.isArray(parsed.characterStyles)) doc.characterStyles = parsed.characterStyles;
      if (Array.isArray(parsed.paragraphStyles)) doc.paragraphStyles = parsed.paragraphStyles;
      if (Array.isArray(parsed.recentColors)) doc.recentColors = parsed.recentColors;
      if (Array.isArray(parsed.brushes)) doc.brushes = parsed.brushes;
      if (Array.isArray(parsed.symbols)) doc.symbols = parsed.symbols;
      if (Array.isArray(parsed.widthProfiles)) doc.widthProfiles = parsed.widthProfiles;
      if (parsed.transparencyGrid) doc.transparencyGrid = parsed.transparencyGrid;
      if (typeof parsed.rasterEffectsResolution === 'number')
        doc.rasterEffectsResolution = parsed.rasterEffectsResolution;
      if (Array.isArray(parsed.artboards) && parsed.artboards.length > 0)
        doc.artboards = parsed.artboards;
      if (typeof parsed.activeArtboardId === 'string')
        doc.activeArtboardId = parsed.activeArtboardId;
      if (Array.isArray(parsed.artboardPresets)) doc.artboardPresets = parsed.artboardPresets;
      if (Array.isArray(parsed.layers) && parsed.layers.length > 0) doc.layers = parsed.layers;
      if (typeof parsed.activeLayerId === 'string') doc.activeLayerId = parsed.activeLayerId;
      if (Array.isArray(parsed.layerComps)) doc.layerComps = parsed.layerComps;
      doc.pasteRemembersLayers = parsed.pasteRemembersLayers === true;
    } catch {
      /* foreign metadata */
    }
  }
  const nodes: VectorNode[] = [];
  const stack: { matrix: Matrix; appearance: Appearance; layerId?: string | undefined }[] = [
    {
      matrix: IDENTITY,
      appearance: { items: [fillItem(solidPaint('#000000'))], opacity: 1 },
    },
  ];
  const tagRe =
    /<(\/?)(g|path|rect|circle|ellipse|line|polygon|polyline|text|use|defs|symbol|clipPath|mask)\b([^>]*?)(\/?)>(?:((?:<tspan[\s\S]*?<\/tspan>)+|[^<]*)<\/text>)?/g;
  let skipDepth = 0;
  for (const m of svg.matchAll(tagRe)) {
    const [, closing, tag = '', attrText = '', selfClose, textContent] = m;
    if (tag === 'defs' || tag === 'symbol' || tag === 'clipPath' || tag === 'mask') {
      if (closing) skipDepth = Math.max(0, skipDepth - 1);
      else if (!selfClose) skipDepth++;
      continue;
    }
    if (skipDepth > 0) continue;
    if (closing) {
      if (tag === 'g' && stack.length > 1) stack.pop();
      continue;
    }
    const a = attrs(attrText);
    const parent = stack[stack.length - 1];
    if (parent === undefined) continue;
    const matrix = multiply(parent.matrix, parseTransform(a.transform));
    const appearance = appearanceOf(a, parent.appearance, defs);
    if (tag === 'g') {
      if (!selfClose)
        stack.push({ matrix, appearance, layerId: a['data-dockflow-layer'] ?? parent.layerId });
      continue;
    }
    const base = {
      id: newId(),
      name: a.id ?? tag,
      appearance,
      visible: true,
      locked: false,
      layerId: parent.layerId ?? doc.activeLayerId,
    };
    if (tag === 'use') {
      const href = (a.href ?? a['xlink:href'] ?? '').replace(/^#/, '');
      const symbol =
        doc.symbols.find(
          (candidate) => `symbol-${candidate.id}` === href || candidate.id === href,
        ) ?? doc.symbols.find((candidate) => href.endsWith(candidate.id));
      if (symbol) {
        const origin = apply(matrix, { x: num(a.x), y: num(a.y) });
        const rotate = a.transform?.match(/rotate\(([-\d.]+)/);
        nodes.push({
          ...base,
          kind: 'symbol',
          name: symbol.name,
          symbolId: symbol.id,
          x: origin.x,
          y: origin.y,
          width: num(a.width, 100),
          height: num(a.height, 100),
          rotation: rotate ? num(rotate[1]) : undefined,
          appearance: { items: [], opacity: num(a.opacity, 1) },
        });
      }
    } else if (tag === 'path') {
      nodes.push({
        ...base,
        kind: 'path',
        subpaths: transformSubpaths(parsePathData(a.d ?? ''), matrix),
      });
    } else if (tag === 'rect' || tag === 'circle' || tag === 'ellipse') {
      const isRect = tag === 'rect';
      const cx = num(a.cx);
      const cy = num(a.cy);
      const rx = tag === 'circle' ? num(a.r) : num(a.rx);
      const ry = tag === 'circle' ? num(a.r) : num(a.ry);
      const x = isRect ? num(a.x) : cx - rx;
      const y = isRect ? num(a.y) : cy - ry;
      const w = isRect ? num(a.width) : rx * 2;
      const h = isRect ? num(a.height) : ry * 2;
      const shapeNode: VectorNode = {
        ...base,
        kind: 'shape',
        shape: isRect ? 'rect' : 'ellipse',
        x,
        y,
        width: w,
        height: h,
      };
      nodes.push(
        matrix === IDENTITY
          ? shapeNode
          : { ...base, kind: 'path', subpaths: transformSubpaths(nodeSubpaths(shapeNode), matrix) },
      );
    } else if (tag === 'line' || tag === 'polygon' || tag === 'polyline') {
      const pts: Vec[] =
        tag === 'line'
          ? [
              { x: num(a.x1), y: num(a.y1) },
              { x: num(a.x2), y: num(a.y2) },
            ]
          : (a.points ?? '')
              .trim()
              .split(/[\s,]+/)
              .filter(Boolean)
              .map(Number)
              .reduce<Vec[]>((acc, v, idx, arr) => {
                if (idx % 2 === 0) acc.push({ x: v, y: arr[idx + 1] ?? 0 });
                return acc;
              }, []);
      nodes.push({
        ...base,
        kind: 'path',
        subpaths: transformSubpaths(
          [{ closed: tag === 'polygon', anchors: pts.map((point) => ({ point })) }],
          matrix,
        ),
      });
    } else if (tag === 'text') {
      const origin = apply(matrix, { x: num(a.x), y: num(a.y) });
      nodes.push({
        ...base,
        kind: 'text',
        text: (textContent ?? '')
          .replace(/<tspan[^>]*>/g, '\n')
          .replace(/<[^>]+>/g, '')
          .trim(),
        x: origin.x,
        y: origin.y,
        fontSize: num(a['font-size'], 24),
        character: omitUndefined({
          fontFamily: a['font-family']?.replace(/['"]/g, '') || undefined,
          tracking: a['letter-spacing']
            ? (num(a['letter-spacing']) / num(a['font-size'], 24)) * 1000
            : undefined,
          underline: a['text-decoration']?.includes('underline') || undefined,
          strikethrough: a['text-decoration']?.includes('line-through') || undefined,
        }),
        paragraph: {
          align:
            a['text-anchor'] === 'middle'
              ? 'center'
              : a['text-anchor'] === 'end'
                ? 'right'
                : 'left',
        },
      });
    }
  }
  doc.nodes = nodes;
  return doc;
}
