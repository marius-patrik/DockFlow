import type { DockGroup } from './core';

/** Initial floating-window geometry: near the source group, capped, and
 * clamped fully inside the viewport (positions are viewport coords). */
export function floatGeometry(group: DockGroup) {
  const box = group.api.boundingBox;
  // boundingBox is relative to the Dockview root, not the viewport —
  // add the root's viewport offset or the window spawns shifted up/left
  // by the titlebar/sidebar (overlapping the titlebar).
  const root = document.querySelector('.dockflow-main-card')?.getBoundingClientRect();
  const width = Math.min(720, Math.max(320, box?.width ?? 720), window.innerWidth - 32);
  const height = Math.min(480, Math.max(240, box?.height ?? 480), window.innerHeight - 32);
  const x = Math.min(
    Math.max(16, (root?.left ?? 0) + (box?.left ?? 120) + 24),
    window.innerWidth - width - 16,
  );
  const y = Math.min(
    Math.max(16, (root?.top ?? 0) + (box?.top ?? 80) + 24),
    window.innerHeight - height - 16,
  );
  return { x, y, width, height };
}
