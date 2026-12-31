import { hexToLab } from '../hex-to-lab';
import { labToHex } from './lab-to-hex';

/** True when the Lab colour sits inside the sRGB gamut. */
export function labInGamut(l: number, a: number, b: number): boolean {
  const back = hexToLab(labToHex(l, a, b));
  return Math.hypot(back.l - l, back.a - a, back.b - b) < 1.5;
}
