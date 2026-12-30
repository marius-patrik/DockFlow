/** Component body height estimate from the footprint library id (mm). */
export function componentHeight(libId: string): number {
  const id = libId.toLowerCase();
  if (/capacitor.*(radial|electrolytic)|cp_radial/.test(id)) return 11;
  if (/pinheader|pin_header|header/.test(id)) return 8.5;
  if (/usb|hdmi|rj45|ethernet/.test(id)) return 6;
  if (/terminal|phoenix|screw/.test(id)) return 10;
  if (/sot-223|dpack|to-220|to-252/.test(id)) return 2.3;
  if (/sot-23|sod-123|sod-323/.test(id)) return 1.1;
  if (/qfn|dfn|bga|lga/.test(id)) return 0.9;
  if (/soic|so-|tssop|ssop|qfp|lqfp|tqfp/.test(id)) return 1.6;
  if (/dip|pdip/.test(id)) return 5;
  if (/led/.test(id)) return 1.1;
  if (/crystal|oscillator/.test(id)) return 1;
  if (/inductor/.test(id)) return 3;
  if (/resistor.*(0402|0603|0805|1206|1210|2010|2512)|capacitor.*(0402|0603|0805|1206)/.test(id))
    return 0.8;
  if (/battery|cr2032/.test(id)) return 4;
  return 1.6;
}
