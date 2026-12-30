import type { PlaylistDetails, PlaylistFolderNode } from './music-playlist-depth';

/** Nested folder tree over playlists; root playlists have folder ''. */
export function playlistFolderTree(playlists: Array<{ id: number; details: PlaylistDetails }>): {
  rootIds: number[];
  folders: PlaylistFolderNode[];
} {
  const rootIds: number[] = [];
  const folders: PlaylistFolderNode[] = [];
  const byPath = new Map<string, PlaylistFolderNode>();
  const ensure = (path: string): PlaylistFolderNode => {
    const existing = byPath.get(path);
    if (existing) return existing;
    const segments = path.split('/');
    const node: PlaylistFolderNode = {
      name: segments[segments.length - 1] ?? path,
      path,
      playlistIds: [],
      children: [],
    };
    byPath.set(path, node);
    if (segments.length > 1) ensure(segments.slice(0, -1).join('/')).children.push(node);
    else folders.push(node);
    return node;
  };
  for (const playlist of playlists) {
    if (!playlist.details.folder) rootIds.push(playlist.id);
    else ensure(playlist.details.folder).playlistIds.push(playlist.id);
  }
  const sortNodes = (nodes: PlaylistFolderNode[]) => {
    nodes.sort((a, b) => a.name.localeCompare(b.name));
    for (const node of nodes) sortNodes(node.children);
  };
  sortNodes(folders);
  return { rootIds, folders };
}
