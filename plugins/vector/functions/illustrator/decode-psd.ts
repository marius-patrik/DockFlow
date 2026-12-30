import { decodePsdChannel, psdJoinPlanes } from './psd-rle';
import type { DecodedPsd, PsdLayer } from './psd-types';

/** Decode PSD v1 (RGB, 8-bit, raw or RLE channels) written by encodePsd
 * and compatible writers. Fails closed with named errors. */
export function decodePsd(bytes: Uint8Array): DecodedPsd {
  if (bytes.length < 4 || new TextDecoder('latin1').decode(bytes.slice(0, 4)) !== '8BPS') {
    throw new Error('not a PSD: missing 8BPS signature');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const need = (offset: number, n: number) => {
    if (offset + n > bytes.length) throw new Error('truncated PSD');
  };
  need(0, 26);
  const version = view.getUint16(4);
  if (version === 2) throw new Error('PSB (PSD version 2) is not supported');
  if (version !== 1) throw new Error(`unsupported PSD version ${version}`);
  const channels = view.getUint16(12);
  const height = view.getUint32(14);
  const width = view.getUint32(18);
  const depth = view.getUint16(22);
  const colourMode = view.getUint16(24);
  if (depth !== 8) throw new Error(`unsupported PSD depth ${depth} (8-bit only)`);
  if (colourMode !== 3) throw new Error(`unsupported PSD colour mode ${colourMode} (RGB only)`);
  let offset = 26;
  const skipSection = () => {
    need(offset, 4);
    const length = view.getUint32(offset);
    offset += 4;
    need(offset, length);
    const start = offset;
    offset += length;
    return { start, length };
  };
  skipSection(); // colour mode data
  skipSection(); // image resources
  need(offset, 4);
  const layerMaskLength = view.getUint32(offset);
  offset += 4;
  need(offset, layerMaskLength);
  const layerMaskEnd = offset + layerMaskLength;

  const layers: PsdLayer[] = [];
  if (layerMaskLength >= 4) {
    const layerInfoLength = view.getUint32(offset);
    offset += 4;
    const layerInfoEnd = offset + layerInfoLength;
    if (layerInfoLength >= 2) {
      const layerCount = Math.abs(view.getInt16(offset));
      offset += 2;
      interface Pending {
        name: string;
        opacity: number;
        visible: boolean;
        channelIds: number[];
        channelLengths: number[];
        top: number;
        left: number;
        layerWidth: number;
        layerHeight: number;
      }
      const pending: Pending[] = [];
      for (let i = 0; i < layerCount; i++) {
        need(offset, 16);
        const top = view.getInt32(offset);
        const left = view.getInt32(offset + 4);
        const bottom = view.getInt32(offset + 8);
        const right = view.getInt32(offset + 12);
        offset += 16;
        need(offset, 2);
        const channelCount = view.getUint16(offset);
        offset += 2;
        const channelIds: number[] = [];
        const channelLengths: number[] = [];
        for (let c = 0; c < channelCount; c++) {
          need(offset, 6);
          channelIds.push(view.getInt16(offset));
          channelLengths.push(view.getUint32(offset + 2));
          offset += 6;
        }
        need(offset, 12);
        offset += 8; // blend signature + key
        const opacity = (bytes[offset] as number) / 255;
        const flags = bytes[offset + 2] as number;
        offset += 4;
        need(offset, 4);
        const extraLength = view.getUint32(offset);
        offset += 4;
        need(offset, extraLength);
        const extraEnd = offset + extraLength;
        const maskLength = view.getUint32(offset);
        offset += 4 + maskLength;
        const rangesLength = view.getUint32(offset);
        offset += 4 + rangesLength;
        const nameLength = bytes[offset] as number;
        const pascalTotal = Math.ceil((nameLength + 1) / 4) * 4;
        let name = new TextDecoder().decode(bytes.slice(offset + 1, offset + 1 + nameLength));
        offset += pascalTotal;
        while (offset + 12 <= extraEnd) {
          const sig = new TextDecoder('latin1').decode(bytes.slice(offset, offset + 4));
          const key = new TextDecoder('latin1').decode(bytes.slice(offset + 4, offset + 8));
          const dataLength = view.getUint32(offset + 8);
          const dataStart = offset + 12;
          if ((sig === '8BIM' || sig === '8B64') && key === 'luni' && dataLength >= 4) {
            const chars = view.getUint32(dataStart);
            let unicode = '';
            for (let c = 0; c < chars; c++) {
              unicode += String.fromCodePoint(view.getUint16(dataStart + 4 + c * 2));
            }
            if (unicode) name = unicode;
          }
          offset = dataStart + dataLength + (dataLength % 2);
        }
        offset = extraEnd;
        pending.push({
          name,
          opacity,
          visible: (flags & 2) === 0,
          channelIds,
          channelLengths,
          top,
          left,
          layerWidth: right - left,
          layerHeight: bottom - top,
        });
      }
      for (const layer of pending) {
        const planes: (Uint8Array | undefined)[] = [undefined, undefined, undefined, undefined];
        layer.channelIds.forEach((id, c) => {
          const length = layer.channelLengths[c] as number;
          need(offset, length);
          const compression = view.getUint16(offset);
          const dataStart = offset + 2;
          const lw = Math.max(layer.layerWidth, 0);
          const lh = Math.max(layer.layerHeight, 0);
          let plane: Uint8Array;
          if (compression === 0) {
            plane = bytes.slice(dataStart, dataStart + lw * lh);
          } else if (compression === 1) {
            plane = decodePsdChannel(bytes, dataStart, lw, lh).plane;
          } else {
            throw new Error(`unsupported PSD channel compression ${compression}`);
          }
          const index = id === -1 ? 3 : id;
          if (index >= 0 && index < 4) {
            // Place layer plane onto full canvas
            const full = new Uint8Array(width * height);
            for (let y = 0; y < lh; y++) {
              const cy = layer.top + y;
              if (cy < 0 || cy >= height) continue;
              for (let x = 0; x < lw; x++) {
                const cx = layer.left + x;
                if (cx < 0 || cx >= width) continue;
                full[cy * width + cx] = plane[y * lw + x] as number;
              }
            }
            planes[index] = full;
          }
          offset += length;
        });
        layers.push({
          name: layer.name,
          opacity: layer.opacity,
          visible: layer.visible,
          image: { width, height, rgba: psdJoinPlanes(planes, width, height) },
        });
      }
    }
    offset = Math.max(offset, layerInfoEnd);
  }
  offset = layerMaskEnd;
  // Composite image data
  need(offset, 2);
  const compression = view.getUint16(offset);
  offset += 2;
  const planes: (Uint8Array | undefined)[] = [];
  for (let c = 0; c < channels; c++) {
    if (compression === 0) {
      need(offset, width * height);
      planes.push(bytes.slice(offset, offset + width * height));
      offset += width * height;
    } else if (compression === 1) {
      const decoded = decodePsdChannel(bytes, offset, width, height);
      planes.push(decoded.plane);
      offset = decoded.next;
    } else {
      throw new Error(`unsupported PSD compression ${compression}`);
    }
  }
  return {
    width,
    height,
    composite: { width, height, rgba: psdJoinPlanes(planes, width, height) },
    layers,
  };
}
