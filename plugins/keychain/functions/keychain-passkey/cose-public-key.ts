import { cborEncoder } from './cbor-encoder';

/** COSE_Key for ES256: {1:2 (EC2), 3:-7 (ES256), -1:1 (P-256), -2:x, -3:y}. */
export function cosePublicKey(x: Uint8Array, y: Uint8Array): Uint8Array {
  return new Uint8Array(
    cborEncoder.encode(
      new Map<number, unknown>([
        [1, 2],
        [3, -7],
        [-1, 1],
        [-2, x],
        [-3, y],
      ]),
    ),
  );
}
