import { applyStackingOp } from '@/lib/window-manager/apply-stacking-op';
import { normalizeStackingOrder } from '@/lib/window-manager/normalize-stacking-order';
import type { StackingOp } from '@/lib/window-manager/stacking-order';
import { applyStackingOrder } from './apply-stacking-order';
import { saveLayout } from './save-layout';
import { setWindowsMeta, windowsMeta } from './set-windows-meta';
import { floatingWindowKeys } from './windows-floating-window-keys';
import { stackingKeyForPanel } from './windows-stacking-key-for-panel';

/**
 * Explicit stacking operation on a floating window (slice 11):
 * raise/lower swap with the neighbour, front/back move to the ends.
 * Tiled/edge windows are peers in-flow and report false.
 */
export function stackWindowById(id: string, op: StackingOp): boolean {
  const key = stackingKeyForPanel(id);
  if (!key) return false;
  const order = applyStackingOp(
    normalizeStackingOrder(windowsMeta.stackingOrder, floatingWindowKeys()),
    key,
    op,
  );
  setWindowsMeta({ ...windowsMeta, stackingOrder: order });
  applyStackingOrder();
  saveLayout();
  return true;
}
