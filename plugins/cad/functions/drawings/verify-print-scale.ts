/** 1:1 print verification: measured calibration bar vs expected. */
export function verifyPrintScale(input: { expectedMm: number; measuredMm: number }) {
  const errorPercent = ((input.measuredMm - input.expectedMm) / input.expectedMm) * 100;
  return {
    expectedMm: input.expectedMm,
    measuredMm: input.measuredMm,
    errorPercent,
    pass: Math.abs(errorPercent) <= 0.5,
    correctionFactor: input.expectedMm / input.measuredMm,
  };
}
