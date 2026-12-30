import type { StructureNode } from './a11y-report-types';
import { ALT_NODE_KINDS, type DocNode } from './accessibility-model';
import { collectAltTextTargets } from './collect-alt-text-targets';
import { headingLevel } from './heading-level';
import { nodeText } from './node-text';
import { normalizeA11yMetadata } from './normalize-a11y-metadata';
import { topBlocks } from './top-blocks';

/** Tagged-PDF-ready structure manifest (Document/H/P/Figure/Table/…). */
export function structureTree(doc: unknown, metadataInput?: unknown): StructureNode {
  const metadata = normalizeA11yMetadata(metadataInput);
  const targets = new Map(
    collectAltTextTargets(doc).map((target) => [target.path.join('.'), target]),
  );
  const convert = (node: DocNode, path: number[]): StructureNode | null => {
    const level = headingLevel(node);
    if (level) return { tag: `H${level}`, text: nodeText(node).trim() };
    const kind = node.type ? ALT_NODE_KINDS[node.type] : undefined;
    if (kind && kind !== 'table') {
      const target = targets.get(path.join('.'));
      if (target?.alt.decorative) return { tag: 'Artifact' };
      return {
        tag: 'Figure',
        alt: target?.alt.description || target?.alt.title || '',
      };
    }
    if (node.type === 'table') {
      return {
        tag: 'Table',
        children: (node.content ?? [])
          .filter((row) => row.type === 'tableRow')
          .map((row) => ({
            tag: 'TR',
            children: (row.content ?? []).map((cell) => ({
              tag: cell.type === 'tableHeader' ? 'TH' : 'TD',
              text: nodeText(cell).trim(),
            })),
          })),
      };
    }
    if (node.type === 'bulletList' || node.type === 'orderedList') {
      return {
        tag: 'L',
        children: (node.content ?? []).map((item) => ({
          tag: 'LI',
          text: nodeText(item).trim(),
        })),
      };
    }
    const text = nodeText(node).trim();
    return text ? { tag: 'P', text } : null;
  };
  const children = topBlocks(doc)
    .map((block, index) => convert(block, [index]))
    .filter((node): node is StructureNode => node !== null);
  return {
    tag: 'Document',
    text: metadata.title,
    lang: metadata.language,
    children,
  };
}
