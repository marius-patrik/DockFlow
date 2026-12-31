import { normalizeGenre } from './normalize-genre';

export interface GenreTreeNode {
  name: string;
  path: string[];
  count: number;
  trackIds: number[];
  children: GenreTreeNode[];
}

/** Hierarchy over the library's genres; parents include descendants. */
export function genreTree(tracks: Array<{ id: number; genre?: string | null }>): GenreTreeNode[] {
  const roots: GenreTreeNode[] = [];
  for (const track of tracks) {
    const { path } = normalizeGenre(track.genre ?? '');
    let level = roots;
    for (let depth = 0; depth < path.length; depth += 1) {
      const name = path[depth] as string;
      let node = level.find((entry) => entry.name === name);
      if (!node) {
        node = { name, path: path.slice(0, depth + 1), count: 0, trackIds: [], children: [] };
        level.push(node);
      }
      node.count += 1;
      node.trackIds.push(track.id);
      level = node.children;
    }
  }
  const sortNodes = (nodes: GenreTreeNode[]): GenreTreeNode[] =>
    nodes
      .map((node) => ({ ...node, children: sortNodes(node.children) }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  return sortNodes(roots);
}
