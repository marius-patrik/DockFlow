export function defaultModelFor(libId: string, reference: string, value: string): string | null {
  if (libId.includes('LED') || (/^D/i.test(reference) && /led/i.test(value))) return 'LED_RED';
  if (/zener|5v1/i.test(value)) return 'DZ5V1';
  if (/^D/i.test(reference)) return 'D1N4148';
  if (/^Q/i.test(reference)) return /pnp|2907/i.test(`${libId} ${value}`) ? 'Q2N2907' : 'Q2N2222';
  if (/^M/i.test(reference))
    return /pmos|p-channel/i.test(`${libId} ${value}`) ? 'PMOS_BS250' : 'NMOS_2N7000';
  if (/opamp/i.test(libId) || /^U/i.test(reference)) return 'OPAMP_IDEAL';
  if (/SW_/i.test(libId)) return 'SW_IDEAL';
  return null;
}
