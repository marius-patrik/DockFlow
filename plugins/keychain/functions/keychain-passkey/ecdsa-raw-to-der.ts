import { concatBytes } from './concat-bytes';

/** Convert a raw ECDSA r||s signature (WebCrypto) to ASN.1 DER (WebAuthn). */
export function ecdsaRawToDer(raw: Uint8Array): Uint8Array {
  const half = raw.length / 2;
  const integer = (bytes: Uint8Array): Uint8Array => {
    let start = 0;
    while (start < bytes.length - 1 && bytes[start] === 0) start++;
    let value: Uint8Array = bytes.slice(start);
    if ((value[0] ?? 0) & 0x80) value = concatBytes(new Uint8Array([0]), value);
    return concatBytes(new Uint8Array([0x02, value.length]), value);
  };
  const body = concatBytes(integer(raw.slice(0, half)), integer(raw.slice(half)));
  return concatBytes(new Uint8Array([0x30, body.length]), body);
}
