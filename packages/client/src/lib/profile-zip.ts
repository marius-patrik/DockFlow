/**
 * Minimal ZIP codec for profile folder import/export — no dependency.
 * Writer: store-only (profile JSONs are tiny); font files carried as
 * `data:font/…;base64,…` URIs (the reader's representation) are
 * decoded back to bytes, so generated WOFF icon fonts export as
 * real font files. Reader: store + deflate (via
 * DecompressionStream), so zips made by Finder/Explorer import too.
 */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of data) crc = (CRC_TABLE[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

export function zipFiles(files: Record<string, string>): Blob {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const nameBytes = encoder.encode(name);
    const fontDataUri = /\.(woff2?|ttf|otf)$/i.test(name)
      ? text.match(/^data:font\/[\w-]+;base64,([A-Za-z0-9+/=]+)$/)
      : null;
    const data = fontDataUri
      ? Uint8Array.from(atob(fontDataUri[1] ?? ''), (char) => char.charCodeAt(0))
      : encoder.encode(text);
    const crc = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, nameBytes.length, true);
    chunks.push(new Uint8Array(local.buffer), nameBytes, data);

    const entry = new DataView(new ArrayBuffer(46));
    entry.setUint32(0, 0x02014b50, true);
    entry.setUint16(4, 20, true);
    entry.setUint16(6, 20, true);
    entry.setUint32(16, crc, true);
    entry.setUint32(20, data.length, true);
    entry.setUint32(24, data.length, true);
    entry.setUint16(28, nameBytes.length, true);
    entry.setUint32(42, offset, true);
    central.push(new Uint8Array(entry.buffer), nameBytes);
    offset += 30 + nameBytes.length + data.length;
  }
  const centralSize = central.reduce((sum, chunk) => sum + chunk.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, Object.keys(files).length, true);
  end.setUint16(10, Object.keys(files).length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);
  return new Blob([...chunks, ...central, new Uint8Array(end.buffer)] as BlobPart[], {
    type: 'application/zip',
  });
}

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart])
    .stream()
    .pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

const FONT_MIME = /\.(woff2?|ttf|otf)$/i;

function fontSubtype(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase();
  return ext === 'ttf' || ext === 'otf' ? 'sfnt' : (ext ?? 'woff');
}

function base64(data: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < data.length; i += 0x8000) {
    binary += String.fromCharCode(...data.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

/**
 * Read a zip (store/deflate) into filename -> text. Font files
 * (woff/woff2/ttf/otf, e.g. VS Code icon-theme fonts) come back as
 * `data:font/…;base64,…` URIs so their bytes survive the text map.
 * Throws on bad input.
 */
export async function unzipFiles(blob: Blob): Promise<Record<string, string>> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder();
  const files: Record<string, string> = {};
  let pos = 0;
  while (pos + 30 <= bytes.length && view.getUint32(pos, true) === 0x04034b50) {
    const method = view.getUint16(pos + 8, true);
    const compressedSize = view.getUint32(pos + 18, true);
    const nameLength = view.getUint16(pos + 26, true);
    const extraLength = view.getUint16(pos + 28, true);
    const name = decoder.decode(bytes.subarray(pos + 30, pos + 30 + nameLength));
    const dataStart = pos + 30 + nameLength + extraLength;
    const compressed = bytes.subarray(dataStart, dataStart + compressedSize);
    if (!name.endsWith('/')) {
      const data = method === 8 ? await inflateRaw(compressed) : compressed;
      files[name] = FONT_MIME.test(name)
        ? `data:font/${fontSubtype(name)};base64,${base64(data)}`
        : decoder.decode(data);
    }
    pos = dataStart + compressedSize;
  }
  if (Object.keys(files).length === 0) throw new Error('No files found in zip');
  return files;
}
