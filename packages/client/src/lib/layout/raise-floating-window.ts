import { applyStackingOp } from '@/lib/window-manager/apply-stacking-op';
import { normalizeStackingOrder } from '@/lib/window-manager/normalize-stacking-order';
import { applyStackingOrder } from './apply-stacking-order';
import { setWindowsMeta, windowsMeta } from './set-windows-meta';
import { floatingWindowKeys } from './windows-floating-window-keys';
import { stackingKeyForPanel } from './windows-stacking-key-for-panel';

/** Raise a floating window to the front of its band (activation). */
export function raiseFloatingWindow(panelId: string) {
  const key = stackingKeyForPanel(panelId);
  if (!key) return;
  const order = applyStackingOp(
    normalizeStackingOrder(windowsMeta.stackingOrder, floatingWindowKeys()),
    key,
    'front',
  );
  setWindowsMeta({ ...windowsMeta, stackingOrder: order });
  applyStackingOrder();
}
