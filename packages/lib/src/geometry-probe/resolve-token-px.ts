/**
 * Resolve a CSS length token to px through layout. Computed custom
 * properties keep their token stream (`round(calc(0px * 1), 2px)`,
 * `max(var(--main-gap), 4px)`), so parseFloat reads NaN for exactly
 * the derived spacing tokens the probe asserts against; a probe
 * element's used width is the resolved value. 0 is a real value
 * (flush profiles pin `--main-inset: 0`), never a fallback trigger.
 */
export function resolveTokenPx(name: string, fallback: number, doc: Document = document): number {
  const declared = doc.defaultView
    ?.getComputedStyle(doc.documentElement)
    .getPropertyValue(name)
    .trim();
  if (!declared) return fallback;
  const probe = doc.createElement('div');
  probe.style.cssText = `position:absolute;visibility:hidden;pointer-events:none;width:var(${name});height:0;`;
  doc.body.appendChild(probe);
  const width = probe.getBoundingClientRect().width;
  probe.remove();
  return Number.isFinite(width) ? width : fallback;
}
