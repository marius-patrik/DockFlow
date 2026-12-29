import { Encoder } from 'cbor-x';

// Canonical CBOR: plain maps, byte strings for Uint8Array, minimal lengths.
export const cborEncoder = new Encoder({
  useRecords: false,
  mapsAsObjects: false,
  tagUint8Array: false,
  variableMapSize: true,
});
