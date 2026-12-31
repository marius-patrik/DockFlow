import { nodeBounds, type VectorDocument, type VectorNode } from '../model';
import { escAttr } from './esc-attr';

/**
 * Image-map HTML for slices + hyperlink objects: rectangle areas from
 * slices, polygon areas from hyperlink object bounds (Attributes).
 */
export function imageMapHtml(
  doc: VectorDocument,
  imageSrc: string,
  mapName = 'dockflow-map',
): string {
  const areas: string[] = [];
  for (const slice of doc.slices) {
    if (!slice.url && !slice.altText) continue;
    areas.push(
      `  <area shape="rect" coords="${[slice.x, slice.y, slice.x + slice.width, slice.y + slice.height].map(Math.round).join(',')}" href="${escAttr(slice.url ?? '#')}"${slice.target ? ` target="${escAttr(slice.target)}"` : ''} alt="${escAttr(slice.altText ?? slice.name)}">`,
    );
  }
  const walk = (nodes: VectorNode[]) => {
    for (const node of nodes) {
      if (node.hyperlink) {
        const b = nodeBounds(node);
        const corners: [number, number][] = [
          [b.x, b.y],
          [b.x + b.width, b.y],
          [b.x + b.width, b.y + b.height],
          [b.x, b.y + b.height],
        ];
        const points = corners.map(([x, y]) => `${Math.round(x)},${Math.round(y)}`).join(',');
        areas.push(
          `  <area shape="poly" coords="${points}" href="${escAttr(node.hyperlink)}" alt="${escAttr(node.altText ?? node.name)}">`,
        );
      }
      if (node.kind === 'group') walk(node.children);
    }
  };
  walk(doc.nodes);
  return [
    `<img src="${escAttr(imageSrc)}" usemap="#${escAttr(mapName)}" alt="${escAttr(doc.metadata.title || doc.name)}">`,
    `<map name="${escAttr(mapName)}">`,
    ...areas,
    '</map>',
    '',
  ].join('\n');
}
