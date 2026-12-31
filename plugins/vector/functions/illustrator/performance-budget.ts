import { arr } from './core-engine-arr';
import { flattenNodes } from './core-engine-flatten-nodes';
import { rec } from './core-engine-rec';

/** Frame estimate vs the 16 ms tool-drag budget (comparative units). */
export function performanceBudget(doc: unknown) {
  const flat = flattenNodes(doc);
  let anchors = 0;
  for (const f of flat) {
    for (const sub of arr(rec(f.node).subpaths)) anchors += arr(rec(sub).anchors).length;
  }
  const estimatedMs = Math.round((flat.length * 0.004 + anchors * 0.002) * 100) / 100;
  return {
    objects: flat.length,
    anchors,
    estimatedFrameMs: estimatedMs,
    budgetMs: 16,
    withinBudget: estimatedMs <= 16,
    verdict:
      estimatedMs <= 16 ? 'within 16ms drag budget (estimate)' : 'over budget — virtualise/stream',
  };
}
