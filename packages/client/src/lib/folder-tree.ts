import { foldLibraryText } from './fold-library-text';
import type { BrowsingTrack, FolderNode } from './music-browsing-depth';

/** Filesystem tree from track locations; folder trackIds include
 *  descendants so a folder plays as a unit. */
export function folderTree(tracks: BrowsingTrack[]): FolderNode[] {
  const root: FolderNode = {
    name: '',
    path: '',
    trackCount: 0,
    totalDurationMs: 0,
    trackIds: [],
    children: [],
  };
  for (const track of tracks) {
    const location = (track.location ?? '').replace(/\\/g, '/');
    const parts = location.split('/').filter(Boolean);
    if (parts.length < 2) continue;
    let node = root;
    for (const part of parts.slice(0, -1)) {
      const path = node.path ? `${node.path}/${part}` : part;
      let child = node.children.find((c) => c.path === path);
      if (!child) {
        child = { name: part, path, trackCount: 0, totalDurationMs: 0, trackIds: [], children: [] };
        node.children.push(child);
      }
      node = child;
      node.trackCount += 1;
      node.totalDurationMs += track.durationMs ?? 0;
      node.trackIds.push(track.id);
    }
  }
  const sortNodes = (nodes: FolderNode[]) => {
    nodes.sort((a, b) => foldLibraryText(a.name).localeCompare(foldLibraryText(b.name)));
    for (const node of nodes) sortNodes(node.children);
  };
  sortNodes(root.children);
  return root.children;
}
