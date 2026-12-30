/**
 * Resize sign for a panel sidebar handle: +1 when moving the handle
 * physically right (pointer drag right, ArrowRight) widens the
 * sidebar, -1 when it narrows it. `side` names the inline edge the
 * sidebar sits on (`left` = inline-start, `right` = inline-end) and
 * the handle sits on the opposite logical edge (`end-0`/`start-0`),
 * so under `dir="rtl"` the handle's physical edge flips and the sign
 * flips with it.
 */
export function panelSidebarResizeSign(
  side: 'left' | 'right',
  direction: string | null | undefined,
): 1 | -1 {
  return (side === 'left') !== (direction === 'rtl') ? 1 : -1;
}
