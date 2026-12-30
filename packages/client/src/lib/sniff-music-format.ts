function ascii(bytes: ArrayLike<number>, start: number, length: number): string {
  let out = '';
  for (let i = start; i < start + length && i < bytes.length; i++) {
    out += String.fromCharCode(bytes[i] ?? 0);
  }
  return out;
}

/** Sniff the container family from magic bytes; null when unknown. */
export function sniffMusicFormat(header: ArrayLike<number>): string | null {
  if (header.length < 4) return null;
  if (ascii(header, 0, 3) === 'ID3') return 'mp3';
  // MPEG audio frame sync (11 bits) with a plausible layer.
  if (header[0] === 0xff && ((header[1] ?? 0) & 0xe0) === 0xe0) {
    const layer = ((header[1] ?? 0) >> 1) & 0x3;
    return layer === 0 ? 'aac' : 'mp3';
  }
  if (ascii(header, 0, 4) === 'fLaC') return 'flac';
  if (ascii(header, 0, 4) === 'OggS') return 'ogg';
  if (ascii(header, 0, 4) === 'RIFF' && ascii(header, 8, 4) === 'WAVE') return 'wav';
  if (ascii(header, 4, 4) === 'ftyp') return 'm4a';
  if (ascii(header, 0, 4) === 'FORM' && ['AIFF', 'AIFC'].includes(ascii(header, 8, 4)))
    return 'aiff';
  if (ascii(header, 0, 4) === 'ADIF') return 'aac';
  if (header[0] === 0x1a && header[1] === 0x45 && header[2] === 0xdf && header[3] === 0xa3)
    return 'webm';
  // ASF/WMA header GUID 30 26 B2 75 8E 66 CF 11 A6 D9 00 AA 00 62 CE 6C
  const asf = [0x30, 0x26, 0xb2, 0x75, 0x8e, 0x66, 0xcf, 0x11];
  if (asf.every((byte, i) => header[i] === byte)) return 'wma';
  if (ascii(header, 0, 4) === 'DSD ') return 'dsf';
  if (ascii(header, 0, 4) === 'FRM8') return 'dff';
  if (ascii(header, 0, 4) === 'MAC ') return 'ape';
  if (ascii(header, 0, 4) === 'TTA1') return 'tta';
  if (ascii(header, 0, 4) === 'wvpk') return 'wavpack';
  if (ascii(header, 0, 4) === 'MThd') return 'midi';
  return null;
}
