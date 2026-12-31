import { ALT_NODE_KINDS, type AltTextKind, type AltTextTarget } from './accessibility-model';
import { altOf } from './alt-of';
import { fileNameOf } from './file-name-of';
import { kindLabel } from './kind-label';
import { modelOf } from './model-of';
import { nodeText } from './node-text';
import { topBlocks } from './top-blocks';
import { walkDoc } from './walk-doc';

/** Every object that carries (or should carry) alt text, in document order. */
export function collectAltTextTargets(doc: unknown): AltTextTarget[] {
  const blocks = topBlocks(doc);
  const targets: AltTextTarget[] = [];
  const ordinals = new Map<AltTextKind, number>();
  for (const { node, path, blockIndex } of walkDoc(doc)) {
    const kind = node.type ? ALT_NODE_KINDS[node.type] : undefined;
    if (!kind) continue;
    const model = modelOf(node, kind);
    const resolvedKind: AltTextKind =
      kind === 'shape' && typeof model.text === 'string' && model.text ? 'textbox' : kind;
    const ordinal = (ordinals.get(resolvedKind) ?? 0) + 1;
    ordinals.set(resolvedKind, ordinal);
    const alt = altOf(node, resolvedKind);
    const series = Array.isArray(model.series) ? model.series : [];
    const nextBlock = blocks[blockIndex + 1];
    const caption =
      nextBlock && /caption/i.test(String(nextBlock.attrs?.styleId ?? ''))
        ? nodeText(nextBlock).trim()
        : '';
    const arrange = (
      node.attrs?.arrange && typeof node.attrs.arrange === 'object' ? node.attrs.arrange : {}
    ) as Record<string, unknown>;
    targets.push({
      index: targets.length,
      kind: resolvedKind,
      label:
        alt.title || alt.description
          ? `${kindLabel(resolvedKind)}: ${(alt.title || alt.description).slice(0, 40)}`
          : `${kindLabel(resolvedKind)} ${ordinal}`,
      path,
      blockIndex,
      alt,
      floating: typeof arrange.wrap === 'string' && arrange.wrap !== 'inline',
      context: {
        fileName: fileNameOf(node.attrs?.src),
        chartTitle: typeof model.title === 'string' ? model.title : '',
        seriesNames: series
          .map((entry) =>
            entry && typeof entry === 'object'
              ? String((entry as Record<string, unknown>).name ?? '')
              : '',
          )
          .filter(Boolean)
          .slice(0, 8),
        shapeText: typeof model.text === 'string' ? model.text.slice(0, 200) : '',
        equationSource:
          typeof node.attrs?.source === 'string' ? node.attrs.source.slice(0, 200) : '',
        caption: caption.slice(0, 300),
      },
    });
  }
  return targets;
}
