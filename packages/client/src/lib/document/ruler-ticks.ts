/** Ruler ticks every 0.5cm, labelled each cm, up to lengthCm. */
export function rulerTicks(lengthCm: number, originCm = 0) {
  const ticks: Array<{ cm: number; major: boolean; label: string | null }> = [];
  const steps = Math.max(0, Math.floor(Math.min(100, lengthCm) * 2));
  for (let i = 0; i <= steps; i += 1) {
    const cm = originCm + i / 2;
    ticks.push({ cm, major: i % 2 === 0, label: i % 2 === 0 ? String(Math.round(cm)) : null });
  }
  return ticks;
}
