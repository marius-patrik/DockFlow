import { positive } from './calculators-positive';

export function attenuator(input: {
  topology: 'pi' | 't' | 'bridged-t';
  attenuationDb: number;
  impedanceOhm: number;
}) {
  const db = positive('attenuationDb', input.attenuationDb);
  const z = positive('impedanceOhm', input.impedanceOhm);
  const ratio = 10 ** (db / 20);
  if (input.topology === 'pi') {
    return {
      topology: input.topology,
      shuntOhm: (z * (ratio + 1)) / (ratio - 1),
      seriesOhm: (z * (ratio * ratio - 1)) / (2 * ratio),
    };
  }
  if (input.topology === 't') {
    return {
      topology: input.topology,
      seriesOhm: (z * (ratio - 1)) / (ratio + 1),
      shuntOhm: (2 * z * ratio) / (ratio * ratio - 1),
    };
  }
  return {
    topology: input.topology,
    seriesOhm: z,
    bridgeOhm: z * (ratio - 1),
    shuntOhm: z / (ratio - 1),
  };
}
