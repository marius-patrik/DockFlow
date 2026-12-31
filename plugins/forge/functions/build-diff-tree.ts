import type { DiffFileRef, DiffTreeNode } from '@dockflow/lib/github-diff';

/** Build a directory tree over changed files, folders first, name-sorted. */
export function buildDiffTree(files: DiffFileRef[]): DiffTreeNode[] {
  const root: DiffTreeNode = {
    name: '',
    path: '',
    file: null,
    children: [],
    additions: 0,
    deletions: 0,
  };
  for (const file of files) {
    const parts = file.filename.split('/').filter(Boolean);
    let node = root;
    let path = '';
    parts.forEach((part, depth) => {
      path = path ? `${path}/${part}` : part;
      let child = node.children.find((entry) => entry.name === part);
      if (!child) {
        child = { name: part, path, file: null, children: [], additions: 0, deletions: 0 };
        node.children.push(child);
      }
      child.additions += file.additions;
      child.deletions += file.deletions;
      if (depth === parts.length - 1) child.file = file;
      node = child;
    });
  }
  const sort = (nodes: DiffTreeNode[]) => {
    nodes.sort((a, b) =>
      a.file && !b.file ? 1 : !a.file && b.file ? -1 : a.name.localeCompare(b.name),
    );
    for (const node of nodes) sort(node.children);
  };
  sort(root.children);
  return root.children;
}
