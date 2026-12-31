export function powerNetVoltage(name: string): number | null {
  const upper = name.toUpperCase().replace(/\s/g, '');
  const match = upper.match(/^([+-]?)(\d+)(?:V(\d+))?V?$/);
  if (match && upper.includes('V')) {
    const volts = Number(match[2]) + (match[3] ? Number(match[3]) / 10 ** match[3].length : 0);
    return match[1] === '-' ? -volts : volts;
  }
  if (upper === 'VCC' || upper === '+VCC') return 5;
  if (upper === 'VDD' || upper === '+VDD') return 3.3;
  if (upper === 'VEE' || upper === '-VEE') return -5;
  if (upper === 'VSS') return 0;
  return null;
}
