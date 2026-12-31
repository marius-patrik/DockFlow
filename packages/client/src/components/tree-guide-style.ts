/** Indent-guide background for a tree row; colour/width/offset are
 * --tree-guide-* theme vars, visibility is the workbench setting. */
export function treeGuideStyle(
  depth: number,
  treeIndent: number,
  guides: 'none' | 'always' | 'onHover',
): React.CSSProperties {
  // --tree-depth sizes the tree-row ::before guide layer in
  // index.css; set it even when guides are off so the layer geometry
  // stays truthful for profile guide colours.
  if (guides === 'none' || depth === 0) {
    return { '--tree-depth': depth } as React.CSSProperties;
  }
  return {
    '--tree-depth': depth,
    backgroundImage: `repeating-linear-gradient(to right, transparent 0, transparent calc(${treeIndent}px - var(--tree-guide-width)), var(--tree-guide-color) calc(${treeIndent}px - var(--tree-guide-width)), var(--tree-guide-color) ${treeIndent}px)`,
    backgroundSize: `${depth * treeIndent}px 100%`,
    backgroundRepeat: 'no-repeat',
    backgroundPosition: 'var(--tree-guide-offset) 0',
  } as React.CSSProperties;
}
