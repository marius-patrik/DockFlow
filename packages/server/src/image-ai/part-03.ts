/** Part 3 of 3 — split from ../image-ai.ts; entry re-exports all parts. */
import { createHash } from 'node:crypto';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { ImageDocument } from '../image-core';

export function provenanceManifest(doc: ImageDocument) {
  return {
    format: 'dockflow-content-credentials/1',
    document: doc.name,
    width: doc.width,
    height: doc.height,
    generatedContent: (doc.provenance ?? []).some((r) => r.generated),
    records: doc.provenance ?? [],
  };
}
export function verifyProvenance(doc: ImageDocument): { valid: boolean; records: number } {
  let prev = 'dockflow-genesis';
  for (const record of doc.provenance ?? []) {
    const expected = createHash('sha256')
      .update(prev + JSON.stringify({ ...record, hash: undefined }))
      .digest('hex');
    if (expected !== record.hash) return { valid: false, records: doc.provenance?.length ?? 0 };
    prev = record.hash;
  }
  return { valid: true, records: doc.provenance?.length ?? 0 };
}
export const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();
export function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
/** Embeds the provenance manifest as a PNG iTXt chunk (C2PA-style content
 * credentials carrier) and reads it back for verification. */
export function embedCredentials(png: Buffer, manifest: unknown): Buffer {
  const keyword = Buffer.from('dockflow:content-credentials', 'latin1');
  const text = Buffer.from(JSON.stringify(manifest), 'utf8');
  const data = Buffer.concat([keyword, Buffer.from([0, 0, 0, 0, 0]), text]);
  const type = Buffer.from('iTXt', 'ascii');
  const chunk = Buffer.alloc(12 + data.length);
  chunk.writeUInt32BE(data.length, 0);
  type.copy(chunk, 4);
  data.copy(chunk, 8);
  chunk.writeUInt32BE(crc32(Buffer.concat([type, data])), 8 + data.length);
  // Insert before IEND (last 12 bytes).
  return Buffer.concat([png.subarray(0, png.length - 12), chunk, png.subarray(png.length - 12)]);
}
export function extractCredentials(png: Buffer): unknown | null {
  let offset = 8;
  while (offset + 12 <= png.length) {
    const length = png.readUInt32BE(offset);
    const type = png.subarray(offset + 4, offset + 8).toString('ascii');
    if (type === 'iTXt') {
      const data = png.subarray(offset + 8, offset + 8 + length);
      const nul = data.indexOf(0);
      if (data.subarray(0, nul).toString('latin1') === 'dockflow:content-credentials') {
        // iTXt: keyword\0 compressionFlag compressionMethod language\0 translated\0 text
        let p = nul + 3;
        p = data.indexOf(0, p) + 1;
        p = data.indexOf(0, p) + 1;
        try {
          return JSON.parse(data.subarray(p).toString('utf8'));
        } catch (error) {
          ignoreCaughtError(
            'extract credentials in image ai',
            error,
            'malformed or absent input is an expected validation outcome',
          );
          return null;
        }
      }
    }
    offset += 12 + length;
  }
  return null;
}
