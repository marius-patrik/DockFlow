import { SPACING_TABLE } from './calculators';
import { positive } from './calculators-positive';

export function electricalSpacing(input: {
  voltageV: number;
  location: 'internal' | 'externalUncoated' | 'externalCoated';
}) {
  const voltage = positive('voltageV', input.voltageV);
  const row = SPACING_TABLE.find((entry) => voltage <= entry.maxVoltage);
  if (!row) {
    // Above 500 V IPC-2221 is linear: 0.00305 mm/V internal/coated,
    // 0.005 mm/V external uncoated (above the 500 V base spacing).
    const perVolt = input.location === 'externalUncoated' ? 0.005 : 0.00305;
    const base = SPACING_TABLE[SPACING_TABLE.length - 1]?.[input.location] ?? 0;
    return { spacingMm: base + perVolt * (voltage - 500), tableRowMaxVoltage: null };
  }
  return { spacingMm: row[input.location], tableRowMaxVoltage: row.maxVoltage };
}
