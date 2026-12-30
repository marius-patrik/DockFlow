let curveIdCounter = 0;

export function nextCurveId(prefix: string): string {
  curveIdCounter += 1;
  return `${prefix}-${curveIdCounter}-${Math.random().toString(36).slice(2, 8)}`;
}
