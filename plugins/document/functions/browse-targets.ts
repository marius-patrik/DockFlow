import type { BrowseKind, DocNode } from './view';

/** Browse-object targets (block indexes) for a kind, from doc JSON. */
export function browseTargets(doc: unknown, kind: BrowseKind): number[] {
  const root = (doc && typeof doc === 'object' ? doc : {}) as DocNode;
  const blocks = root.type === 'doc' ? (root.content ?? []) : [root];
  const hasMark = (node: DocNode, mark: string): boolean =>
    JSON.stringify(node).includes(`"type":"${mark}"`);
  const out: number[] = [];
  blocks.forEach((block, index) => {
    const type = block.type ?? '';
    const match =
      kind === 'page'
        ? type === 'pageBreak' || index === 0
        : kind === 'section'
          ? type === 'sectionBreak' || (type === 'heading' && Number(block.attrs?.level) === 1)
          : kind === 'heading'
            ? type === 'heading'
            : kind === 'table'
              ? type === 'table'
              : kind === 'graphic'
                ? ['image', 'documentShape', 'documentDrawing', 'documentChart'].includes(type)
                : kind === 'comment'
                  ? hasMark(block, 'comment')
                  : kind === 'footnote'
                    ? hasMark(block, 'footnote') || type === 'footnote'
                    : kind === 'endnote'
                      ? hasMark(block, 'endnote') || type === 'endnote'
                      : kind === 'field'
                        ? hasMark(block, 'field') || type === 'field'
                        : hasMark(block, 'revision');
    if (match) out.push(index);
  });
  return out;
}
