import type { ClipperLike, Ring } from './pathfinder';

export function toClipperPaths(c: ClipperLike, rings: Ring[]) {
  const paths = new c.PathsD();
  for (const ring of rings) {
    const path = new c.PathD();
    for (const [x, y] of ring) path.push_back(new c.PointD(x, y, 0));
    paths.push_back(path);
  }
  return paths;
}
