import { clamp } from './colour-clamp';
import { hexToHsb } from './hex-to-hsb';
import { hsbToHex } from './hsb-to-hex';

export function saturateHex(color: string, amount: number): string {
  const hsb = hexToHsb(color);
  return hsbToHex({ ...hsb, s: clamp(hsb.s + amount, 0, 100) });
}
