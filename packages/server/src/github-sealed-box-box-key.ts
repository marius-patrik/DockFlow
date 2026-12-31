import { hsalsa20 } from './github-sealed-box-hsalsa20';

export function boxKey(sharedSecret: Uint8Array): Uint8Array {
  return hsalsa20(sharedSecret, new Uint8Array(16));
}
