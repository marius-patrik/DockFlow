export const clampZoom = (zoom: number) =>
  Number.isFinite(zoom) ? Math.min(400, Math.max(10, Math.round(zoom))) : 100;
