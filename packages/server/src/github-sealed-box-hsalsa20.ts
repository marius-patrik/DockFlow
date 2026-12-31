import { hsalsa } from '@noble/ciphers/salsa.js';
import { SIGMA } from './github-sealed-box';
import { bytesOf } from './github-sealed-box-bytes-of';
import { words } from './github-sealed-box-words';

/** HSalsa20(key, 16-byte input) — noble exports hsalsa over word arrays. */
export function hsalsa20(key: Uint8Array, input: Uint8Array): Uint8Array {
  const out = new Uint32Array(8);
  hsalsa(SIGMA, words(key), words(input), out);
  return bytesOf(out);
}
