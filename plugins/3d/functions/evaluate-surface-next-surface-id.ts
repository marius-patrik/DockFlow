let surfaceIdCounter = 0;

export function nextSurfaceId(): string {
  surfaceIdCounter += 1;
  return `spoint-${surfaceIdCounter}-${Math.random().toString(36).slice(2, 8)}`;
}
