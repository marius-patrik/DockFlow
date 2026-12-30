import { FONT_MIME } from './profile-zip';

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart])
    .stream()
    .pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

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
