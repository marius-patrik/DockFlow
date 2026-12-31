import type { ProbeInput } from '../../packages/client/src/lib/geometry-probe/probe-types';

/** Live rect collection, mirroring GeometryProbeOverlay.collectProbeInput. */
export function collectInputInPage(): ProbeInput {
  // Derived tokens compute to token streams (`round(calc(...))`,
  // `max(var(...), 4px)`), not px: resolve through layout. 0 is a
  // real value (flush profiles pin --main-inset: 0).
  const num = (name: string, fallback: number) => {
    if (!getComputedStyle(document.documentElement).getPropertyValue(name).trim()) return fallback;
    const probe = document.createElement('div');
    probe.style.cssText = `position:absolute;visibility:hidden;pointer-events:none;width:var(${name});height:0;`;
    document.body.appendChild(probe);
    const width = probe.getBoundingClientRect().width;
    probe.remove();
    return Number.isFinite(width) ? width : fallback;
  };
  const rect = (id: string, label: string, el: Element) => {
    const r = el.getBoundingClientRect();
    return { id, label, left: r.left, top: r.top, right: r.right, bottom: r.bottom };
  };
  const spacing = num('--shell-spacing', 4);
  const regions = [...document.querySelectorAll('[data-shell-region]:not([data-shell-element])')]
    .map((container) => {
      const id = container.getAttribute('data-shell-region') ?? 'region';
      return {
        id,
        label: id,
        axis: id === 'sidebar' ? ('y' as const) : ('x' as const),
        // Padding owner is the chrome wrapper, not the inner container.
        rect: rect(
          id,
          id,
          document.querySelector(`[data-shell-region-chrome="${id}"]`) ?? container,
        ),
        elements: [
          ...document.querySelectorAll(`[data-shell-element][data-shell-region="${id}"]`),
        ].map((el) =>
          rect(
            el.getAttribute('data-shell-instance') ?? 'element',
            el.getAttribute('data-shell-element') ?? 'element',
            el,
          ),
        ),
      };
    })
    .filter((r) => r.rect.right > r.rect.left && r.rect.bottom > r.rect.top);
  const shellRoot = document.querySelector('[data-window-backdrop]');
  const main = document.querySelector('.dockflow-main-card');
  const pinnedEl = document.querySelector('[data-pinned-surface]');
  const pinnedKind = pinnedEl?.getAttribute('data-pinned-surface') ?? '';
  const dockOffset = Number.parseFloat(pinnedEl?.getAttribute('data-dock-offset') ?? '');
  return {
    spacing,
    mainGap: num('--main-gap', spacing),
    viewport: { width: window.innerWidth, height: window.innerHeight },
    regions,
    shellRoot: shellRoot ? rect('shell', 'Shell', shellRoot) : undefined,
    mainCard: main ? rect('main', 'Main card', main) : undefined,
    pinned: pinnedEl
      ? {
          kind: pinnedKind,
          rect: rect('pinned', 'Pinned surface', pinnedEl),
          // Pinned-app buttons only: start/account/settings/omnibar
          // controls share the surface but not the rail pitch.
          buttons: [...pinnedEl.querySelectorAll('[data-ctx-panel-id]')].map((b, i) =>
            rect(`pinned-${i}`, b.getAttribute('aria-label') ?? `Pinned ${i + 1}`, b),
          ),
          gap: num(pinnedKind === 'dock-floating' ? '--dock-gap' : '--activitybar-gap', spacing),
        }
      : undefined,
    dockOffset: Number.isFinite(dockOffset) ? dockOffset : undefined,
    minTargetSize: num('--min-target-size', 24),
  };
}
