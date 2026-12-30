import { normalizeStackingOrder } from '@/lib/window-manager/normalize-stacking-order';
import { stackingZIndex } from '@/lib/window-manager/stacking-z-index';
import { floatingElements } from './floating-elements';
import { api } from './set-api';
import { setWindowsMeta, windowsMeta } from './set-windows-meta';

/**
 * Apply the persisted stacking order (slice 11) to floating window
 * elements: normal windows bottom -> top, always-on-top band above.
 * Reconciles stale/new keys into the meta without saving (the next
 * layout save persists it).
 */
export function applyStackingOrder() {
  if (!api) return;
  const floating = api.groups.filter(
    (group) => group.api.location.type === 'floating' && group.panels.length > 0,
  );
  const order = normalizeStackingOrder(
    windowsMeta.stackingOrder,
    floating.map((group) => group.panels[0]?.id ?? ''),
  );
  if (order.join('\n') !== windowsMeta.stackingOrder.join('\n')) {
    setWindowsMeta({ ...windowsMeta, stackingOrder: order });
  }
  const onTopKeys = new Set(
    floating
      .filter((group) => group.panels.some((panel) => windowsMeta.alwaysOnTop.includes(panel.id)))
      .map((group) => group.panels[0]?.id ?? ''),
  );
  const elements = floatingElements();
  floating.forEach((group, index) => {
    const element = elements[index];
    if (!element) return;
    const key = group.panels[0]?.id ?? '';
    element.dataset.alwaysOnTop = onTopKeys.has(key) ? 'true' : 'false';
    element.style.zIndex = String(stackingZIndex(order, key, onTopKeys));
  });
}
