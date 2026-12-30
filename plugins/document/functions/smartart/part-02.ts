import { normalizeSmartArt } from './normalize-smart-art';
import {
  type DocumentSmartArt,
  PAD,
  type SmartArtConnector,
  type SmartArtGeometry,
  type SmartArtNode,
  type SmartArtNodeShape,
  W,
} from './smartart-model';

export function smartArtGeometry(input: DocumentSmartArt): SmartArtGeometry {
  const graphic = normalizeSmartArt(input);
  const height = Math.round(
    Math.min(1200, Math.max(300, (graphic.heightCm / graphic.widthCm) * W)),
  );
  const items = graphic.items;
  const n = items.length;
  const nodes: SmartArtNode[] = [];
  const connectors: SmartArtConnector[] = [];
  const node = (
    itemIndex: number,
    x: number,
    y: number,
    w: number,
    h: number,
    shape: SmartArtNodeShape = 'rounded',
    extra: Partial<SmartArtNode> = {},
  ) => nodes.push({ itemIndex, x, y, w, h, shape, icon: false, ...extra });
  const link = (x1: number, y1: number, x2: number, y2: number, arrow = false) =>
    connectors.push({ x1, y1, x2, y2, arrow });
  const innerW = W - PAD * 2;
  const innerH = height - PAD * 2;
  const cx = W / 2;
  const cy = height / 2;

  const rows = (shape: SmartArtNodeShape, indent: boolean) => {
    const gap = 18;
    const h = (innerH - gap * (n - 1)) / n;
    items.forEach((item, i) => {
      const inset = indent ? item.level * 70 : (n - 1 - i) * 26;
      node(
        i,
        PAD + inset,
        PAD + i * (h + gap),
        innerW - inset * (indent ? 1 : 2),
        h,
        shape,
        shape === 'trapezoid'
          ? {
              points: [
                [PAD + inset + 40, PAD + i * (h + gap)],
                [W - PAD - inset - 40, PAD + i * (h + gap)],
                [W - PAD - inset, PAD + i * (h + gap) + h],
                [PAD + inset, PAD + i * (h + gap) + h],
              ],
            }
          : {},
      );
    });
  };
  const columns = (shape: SmartArtNodeShape, arrows: boolean) => {
    const gap = shape === 'chevron' ? 8 : 44;
    const w = (innerW - gap * (n - 1)) / n;
    const h = Math.min(innerH, 240);
    const y = cy - h / 2;
    items.forEach((_, i) => {
      node(i, PAD + i * (w + gap), y, w, h, shape);
      if (arrows && i > 0)
        link(PAD + i * (w + gap) - gap + 4, cy, PAD + i * (w + gap) - 4, cy, true);
    });
  };
  const around = (
    shape: SmartArtNodeShape,
    centreFirst: boolean,
    arrows: boolean,
    icons = false,
  ) => {
    const start = centreFirst ? 1 : 0;
    const count = n - start;
    if (centreFirst) {
      const d = Math.min(innerW, innerH) * 0.34;
      node(0, cx - d / 2, cy - d / 2, d, d, 'circle', { icon: icons });
    }
    const rx = innerW / 2 - 110;
    const ry = innerH / 2 - 70;
    const w = Math.min(230, Math.max(120, (innerW / Math.max(1, count)) * 0.92));
    const h = shape === 'circle' ? Math.min(w, 190) : 110;
    const centres: [number, number][] = [];
    for (let k = 0; k < count; k += 1) {
      const angle = (k / Math.max(1, count)) * Math.PI * 2 - Math.PI / 2;
      const x = cx + Math.cos(angle) * rx;
      const y = cy + Math.sin(angle) * ry;
      centres.push([x, y]);
      node(start + k, x - w / 2, y - h / 2, w, h, shape, { icon: icons });
      if (centreFirst) link(cx, cy, x, y, arrows);
    }
    if (!centreFirst && count > 1) {
      centres.forEach(([x, y], k) => {
        const [nx, ny] = centres[(k + 1) % count] ?? [x, y];
        link(x, y, nx, ny, true);
      });
    }
  };
  const grid = (titleFirst: boolean) => {
    const start = titleFirst ? 1 : 0;
    const count = n - start;
    let top = PAD;
    if (titleFirst) {
      node(0, PAD, PAD, innerW, 90, 'rect');
      top = PAD + 118;
    }
    const cols = Math.max(1, Math.ceil(Math.sqrt(count)));
    const rowsCount = Math.ceil(count / cols);
    const gap = 22;
    const w = (innerW - gap * (cols - 1)) / cols;
    const h = (height - PAD - top - gap * (rowsCount - 1)) / rowsCount;
    for (let k = 0; k < count; k += 1) {
      node(
        start + k,
        PAD + (k % cols) * (w + gap),
        top + Math.floor(k / cols) * (h + gap),
        w,
        h,
        'rect',
      );
    }
  };
  const pyramid = (inverted: boolean, segmented: boolean) => {
    const gap = segmented ? 6 : 14;
    const h = (innerH - gap * (n - 1)) / n;
    items.forEach((_, i) => {
      const frac = inverted ? (i + 1) / n : (n - i) / n;
      const w = innerW * (0.34 + 0.66 * frac);
      const y = PAD + i * (h + gap);
      const topFrac = inverted ? i / n : (n - i - 1) / n;
      const topW = segmented ? innerW * (0.06 + 0.94 * topFrac) : w - 70;
      const botW = segmented ? innerW * (0.06 + 0.94 * frac) : w;
      node(i, cx - botW / 2, y, botW, h, 'segment', {
        points: [
          [cx - topW / 2, y],
          [cx + topW / 2, y],
          [cx + botW / 2, y + h],
          [cx - botW / 2, y + h],
        ],
      });
    });
  };
  const tree = (horizontal: boolean) => {
    interface TreeNode {
      index: number;
      children: TreeNode[];
    }
    const roots: TreeNode[] = [];
    const stack: TreeNode[] = [];
    items.forEach((item, index) => {
      const entry: TreeNode = { index, children: [] };
      while (stack.length > item.level) stack.pop();
      if (stack.length === 0) roots.push(entry);
      else stack[stack.length - 1]!.children.push(entry);
      stack[item.level] = entry;
      stack.length = item.level + 1;
    });
    let leaf = 0;
    const leaves = Math.max(
      1,
      items.filter((_, i) => !items[i + 1] || items[i + 1]!.level <= items[i]!.level).length,
    );
    const maxDepth = Math.max(...items.map((i) => i.level)) + 1;
    const place = (entry: TreeNode): number => {
      const depth = items[entry.index]!.level;
      let slot: number;
      if (entry.children.length === 0) {
        slot = leaf;
        leaf += 1;
      } else {
        const slots = entry.children.map(place);
        slot = ((slots[0] ?? 0) + (slots[slots.length - 1] ?? 0)) / 2;
      }
      const along = leaves === 1 ? 0.5 : slot / (leaves - 1 || 1);
      const across = maxDepth === 1 ? 0.5 : depth / (maxDepth - 1);
      const w = horizontal ? innerW / maxDepth - 60 : Math.min(250, innerW / leaves - 24);
      const h = horizontal ? Math.min(110, innerH / leaves - 18) : 104;
      const x = horizontal ? PAD + across * (innerW - w) : PAD + along * (innerW - w);
      const y = horizontal ? PAD + along * (innerH - h) : PAD + across * (innerH - h);
      node(entry.index, x, y, w, h, 'rounded');
      for (const child of entry.children) {
        const childNode = nodes.find((entry2) => entry2.itemIndex === child.index);
        if (childNode) {
          if (horizontal) link(x + w, y + h / 2, childNode.x, childNode.y + childNode.h / 2);
          else link(x + w / 2, y + h, childNode.x + childNode.w / 2, childNode.y);
        }
      }
      return slot;
    };
    roots.forEach(place);
    nodes.sort((a, b) => a.itemIndex - b.itemIndex);
  };

  switch (graphic.layoutId) {
    case 'vertical-list':
      rows('rounded', true);
      break;
    case 'trapezoid-list':
      rows('trapezoid', false);
      break;
    case 'horizontal-list':
      columns('rounded', false);
      break;
    case 'basic-process':
      columns('rounded', true);
      break;
    case 'chevron-process':
      columns('chevron', false);
      break;
    case 'step-up-process': {
      const gap = 30;
      const w = (innerW - gap * (n - 1)) / n;
      const h = Math.min(200, innerH * 0.42);
      items.forEach((_, i) => {
        const y = height - PAD - h - (n === 1 ? 0 : (i / (n - 1)) * (innerH - h));
        node(i, PAD + i * (w + gap), y, w, h, 'rounded');
        if (i > 0) link(PAD + i * (w + gap) - gap, y + h, PAD + i * (w + gap), y + h - 10, true);
      });
      break;
    }
    case 'basic-cycle':
      around('circle', false, true);
      break;
    case 'block-cycle':
      around('rounded', false, true);
      break;
    case 'radial-cycle':
      around('circle', true, true);
      break;
    case 'radial-relationship':
      around('rounded', true, false);
      break;
    case 'converging':
    case 'diverging': {
      const d = Math.min(innerW, innerH) * 0.36;
      node(0, cx - d / 2, cy - d / 2, d, d, 'circle');
      const rest = n - 1;
      for (let k = 0; k < rest; k += 1) {
        const side = k % 2 === 0 ? -1 : 1;
        const rowIndex = Math.floor(k / 2);
        const rowsOnSide = Math.ceil(rest / 2);
        const y = PAD + ((rowIndex + 0.5) / rowsOnSide) * innerH;
        const w = 250;
        const h = Math.min(120, innerH / rowsOnSide - 24);
        const x = side < 0 ? PAD : W - PAD - w;
        node(k + 1, x, y - h / 2, w, h, 'rounded');
        const edgeX = side < 0 ? x + w : x;
        if (graphic.layoutId === 'converging') link(edgeX, y, cx + side * (d / 2), cy, true);
        else link(cx + side * (d / 2), cy, edgeX, y, true);
      }
      break;
    }
    case 'org-chart':
      tree(false);
      break;
    case 'horizontal-hierarchy':
      tree(true);
      break;
    case 'table-hierarchy':
      rows('rect', true);
      break;
    case 'basic-matrix':
      grid(false);
      break;
    case 'grid-matrix':
      grid(false);
      break;
    case 'titled-matrix':
      grid(n > 1);
      break;
    case 'basic-pyramid':
      pyramid(false, false);
      break;
    case 'inverted-pyramid':
      pyramid(true, false);
      break;
    case 'segmented-pyramid':
      pyramid(false, true);
      break;
    case 'picture-list': {
      const gap = 18;
      const h = (innerH - gap * (n - 1)) / n;
      items.forEach((_, i) => {
        const y = PAD + i * (h + gap);
        node(i, PAD, y, h, h, 'circle', { icon: true });
        node(i, PAD + h + 24, y, innerW - h - 24, h, 'rounded');
      });
      break;
    }
    case 'picture-process': {
      const gap = 40;
      const w = (innerW - gap * (n - 1)) / n;
      const d = Math.min(w, innerH * 0.52);
      items.forEach((_, i) => {
        const x = PAD + i * (w + gap);
        node(i, x + (w - d) / 2, PAD, d, d, 'circle', { icon: true });
        node(i, x, PAD + d + 22, w, height - PAD - (PAD + d + 22), 'rounded');
        if (i > 0) link(x - gap + 4, PAD + d / 2, x - 4, PAD + d / 2, true);
      });
      break;
    }
    case 'picture-cycle':
      around('circle', false, true, true);
      break;
    default:
      rows('rounded', true);
  }
  return { width: W, height, nodes, connectors };
}
