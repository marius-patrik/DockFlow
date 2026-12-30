import { canonicalSerialize } from './canonical-serialize';
import { contentHash } from './content-hash';

export function performanceFixture(objects = 10_000) {
  const count = Math.max(0, Math.min(100_000, Math.floor(objects) || 0));
  const items = Array.from({ length: count }, (_, i) => ({
    id: `obj-${i}`,
    kind: i % 7 === 0 ? 'mesh' : i % 5 === 0 ? 'gradient' : 'path',
    x: (i * 37) % 2000,
    y: (i * 91) % 2000,
  }));
  return {
    objects: count,
    meshes: items.filter((i) => i.kind === 'mesh').length,
    gradients: items.filter((i) => i.kind === 'gradient').length,
    hash: contentHash(canonicalSerialize(items)),
    budgets: { dragFrameMs: 16, selectionMs: 50, panelOpenMs: 100 },
  };
}
