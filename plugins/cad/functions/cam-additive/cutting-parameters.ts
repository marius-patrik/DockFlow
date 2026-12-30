import { CUTTING_PROCESSES, type CuttingProcess } from './additive-catalogue';
import { clamp } from './clamp';

/** Cut speed (mm/min) + power setting by process/material/thickness. */
export function cuttingParameters(
  process: CuttingProcess,
  materialId: string,
  thicknessMm: number,
): { speedMmMin: number; power: number; kerfMm: number; pierceSeconds: number } {
  const t = clamp(thicknessMm, 0.1, 100);
  const id = materialId.toLowerCase();
  const materialFactor =
    id.includes('aluminium') || id.includes('aluminum')
      ? 0.8
      : id.includes('stainless')
        ? 0.65
        : id.includes('wood') || id.includes('mdf') || id.includes('acrylic') || id.includes('abs')
          ? 1.6
          : 1;
  const base = CUTTING_PROCESSES[process];
  if (process === 'laser')
    return {
      speedMmMin: Math.round((9000 / (t + 1)) * materialFactor),
      power: Math.round(clamp(30 + t * 9, 10, 100)),
      kerfMm: base.kerfMm + t * 0.01,
      pierceSeconds: base.pierceSeconds + t * 0.15,
    };
  if (process === 'plasma')
    return {
      speedMmMin: Math.round((5200 / (t + 2)) * materialFactor),
      power: Math.round(clamp(25 + t * 7, 20, 200)),
      kerfMm: base.kerfMm + t * 0.04,
      pierceSeconds: base.pierceSeconds + t * 0.2,
    };
  return {
    speedMmMin: Math.round((1400 / (t + 2)) * materialFactor),
    power: Math.round(clamp(2500 + t * 60, 1000, 6200)),
    kerfMm: base.kerfMm + t * 0.01,
    pierceSeconds: base.pierceSeconds + t * 0.8,
  };
}
