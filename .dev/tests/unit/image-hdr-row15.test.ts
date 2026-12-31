import { describe, expect, test } from 'bun:test';
import { decoderFidelity, exrRawToFloatTiff } from '../../../packages/server/src/image-decoders';
import {
  assertHeicBasePreserved,
  heifNclx,
  heifSourceBitDepth,
} from '../../../packages/server/src/image-hdr';

function box(type: string, payload: Buffer): Buffer {
  const out = Buffer.alloc(8 + payload.length);
  out.writeUInt32BE(out.length, 0);
  out.write(type, 4, 'ascii');
  payload.copy(out, 8);
  return out;
}

/** Minimal HEIF: ftyp + meta(version/flags + iprp/ipco/colr+hvcC). */
function heif(transfer: number, sourceDepth = 10, primaries = 9): Buffer {
  const colrPayload = Buffer.alloc(11);
  colrPayload.write('nclx', 0, 'ascii');
  colrPayload.writeUInt16BE(primaries, 4);
  colrPayload.writeUInt16BE(transfer, 6);
  colrPayload.writeUInt16BE(9, 8);
  colrPayload[10] = 0x80;
  const hvcCPayload = Buffer.alloc(23);
  hvcCPayload[19] = sourceDepth - 8;
  const ipco = box('ipco', Buffer.concat([box('colr', colrPayload), box('hvcC', hvcCPayload)]));
  const meta = box('meta', Buffer.concat([Buffer.alloc(4), box('iprp', ipco)]));
  const ftyp = box('ftyp', Buffer.from('heic\0\0\0\0heicmif1', 'binary'));
  return Buffer.concat([ftyp, meta]);
}

describe('row 15 HEIC HDR fidelity', () => {
  test('parses nclx coding and hvcC source depth from ipco', () => {
    expect(heifNclx(heif(16))).toEqual({ primaries: 9, transfer: 16, matrix: 9, fullRange: true });
    expect(heifSourceBitDepth(heif(16, 10))).toBe(10);
    expect(heifSourceBitDepth(heif(13, 8))).toBe(8);
    expect(heifNclx(Buffer.from('not heif'))).toBeNull();
  });

  test('PQ/HLG base without gain map refuses by name, even at 16-bit PNG', () => {
    expect(() => assertHeicBasePreserved(heif(16), 16)).toThrow(/PQ HDR base/);
    expect(() => assertHeicBasePreserved(heif(16), 16)).toThrow(/crush the HDR headroom/);
    expect(() => assertHeicBasePreserved(heif(18), 16)).toThrow(/HLG HDR base/);
  });

  test('>8-bit SDR source downconverted to 8-bit PNG refuses; preserved depth passes', () => {
    expect(() => assertHeicBasePreserved(heif(13, 10, 12), 8)).toThrow(/10-bit source/);
    expect(() => assertHeicBasePreserved(heif(13, 10, 12), 16)).not.toThrow();
    expect(() => assertHeicBasePreserved(heif(13, 8, 1), 8)).not.toThrow();
    expect(() => assertHeicBasePreserved(Buffer.from('junk'), 8)).not.toThrow();
  });

  test('fidelity contract names the refusals', () => {
    expect(decoderFidelity('heic')?.losses.join(' ')).toContain('PQ/HLG base');
    expect(decoderFidelity('heic')?.losses.join(' ')).toContain('refuses by name');
    expect(decoderFidelity('exr')?.losses.join(' ')).toContain('non-finite samples refuse');
  });
});

describe('row 15 EXR HDR fidelity', () => {
  const stderr = 'Stream #0:0: Video: exr, gbrapf32le, 1x1, 25 fps';
  const raw = (values: number[]) => {
    // gbrapf32le plane order G,B,R,A for one pixel.
    const [r = 0, g = 0, b = 0, a = 1] = values;
    const planes = new Float32Array([g, b, r, a]);
    return Buffer.from(planes.buffer);
  };

  test('finite HDR headroom outside 0..1 survives', () => {
    expect(() => exrRawToFloatTiff(raw([4, 0.5, -0.25, 1]), stderr)).not.toThrow();
  });

  test('NaN/Infinity samples refuse by name', () => {
    expect(() => exrRawToFloatTiff(raw([Number.NaN, 0, 0, 1]), stderr)).toThrow(/non-finite/);
    expect(() => exrRawToFloatTiff(raw([0, Number.POSITIVE_INFINITY, 0, 1]), stderr)).toThrow(
      /non-finite/,
    );
  });
});
