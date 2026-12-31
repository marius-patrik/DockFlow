/* ---------------- Zoom (§11.3) ---------------- */

export function clampZoom(percent: number): number {
  return Math.min(400, Math.max(10, Math.round(percent)));
}
