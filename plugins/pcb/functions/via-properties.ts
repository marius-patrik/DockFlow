import { RHO_CU } from './calculators';
import { positive } from './calculators-positive';
import { trackCurrentCapacity } from './track-current-capacity';

export function viaProperties(input: {
  drillMm: number;
  platingThicknessUm: number;
  boardThicknessMm: number;
  temperatureRiseC?: number | undefined;
}) {
  const drill = positive('drillMm', input.drillMm);
  const plating = positive('platingThicknessUm', input.platingThicknessUm) / 1000;
  const height = positive('boardThicknessMm', input.boardThicknessMm);
  const barrelAreaMm2 = Math.PI * ((drill / 2 + plating) ** 2 - (drill / 2) ** 2);
  const resistanceOhm = (RHO_CU * (height / 1000)) / (barrelAreaMm2 / 1e6);
  // IPC-2221 with the barrel unwrapped to an equivalent track width.
  const { currentA } = trackCurrentCapacity({
    widthMm: Math.PI * drill,
    copperThicknessUm: plating * 1000,
    temperatureRiseC: input.temperatureRiseC ?? 10,
    layer: 'internal',
  });
  const heightIn = height / 25.4;
  const drillIn = drill / 25.4;
  const inductanceNh = 5.08 * heightIn * (Math.log((4 * heightIn) / drillIn) + 1);
  return { barrelAreaMm2, resistanceOhm, currentCapacityA: currentA, inductanceNh };
}
