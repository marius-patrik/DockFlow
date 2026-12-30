import { applyStackingOrder } from './apply-stacking-order';
import { saveLayout } from './save-layout';
import { setWindowsMeta, windowsMeta } from './set-windows-meta';

export function toggleAlwaysOnTopById(id: string): boolean {
  const onTop = windowsMeta.alwaysOnTop.includes(id);
  setWindowsMeta({
    ...windowsMeta,
    alwaysOnTop: onTop
      ? windowsMeta.alwaysOnTop.filter((entry) => entry !== id)
      : [...windowsMeta.alwaysOnTop, id],
  });
  applyStackingOrder();
  saveLayout();
  return !onTop;
}
