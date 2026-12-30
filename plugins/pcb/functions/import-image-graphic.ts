import type { Board } from './board';
import type { ImageImport } from './interchange';
import { f3 } from './interchange-f3';
import { newReport } from './new-report';
import { newUuid } from './schematic';

/** Read image dimensions from the header and scale to a board graphic. */
export function importImageGraphic(
  bytes: Uint8Array,
  options: {
    widthMm?: number | undefined;
    dpi?: number | undefined;
    layer?: string | undefined;
    x?: number | undefined;
    y?: number | undefined;
  } = {},
): ImageImport {
  const report = newReport('image graphic');
  let format: ImageImport['format'] | null = null;
  let widthPx = 0;
  let heightPx = 0;
  const u32be = (offset: number) =>
    ((bytes[offset] as number) << 24) |
    ((bytes[offset + 1] as number) << 16) |
    ((bytes[offset + 2] as number) << 8) |
    (bytes[offset + 3] as number);
  const u16le = (offset: number) =>
    (bytes[offset] as number) | ((bytes[offset + 1] as number) << 8);
  if (bytes[0] === 0x89 && bytes[1] === 0x50) {
    format = 'png';
    widthPx = u32be(16);
    heightPx = u32be(20);
  } else if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    format = 'jpeg';
    for (let i = 2; i + 9 < bytes.length; i += 1) {
      if (bytes[i] === 0xff && (bytes[i + 1] === 0xc0 || bytes[i + 1] === 0xc2)) {
        heightPx = ((bytes[i + 5] as number) << 8) | (bytes[i + 6] as number);
        widthPx = ((bytes[i + 7] as number) << 8) | (bytes[i + 8] as number);
        break;
      }
    }
  } else if (bytes[0] === 0x47 && bytes[1] === 0x49) {
    format = 'gif';
    widthPx = u16le(6);
    heightPx = u16le(8);
  } else if (bytes[0] === 0x42 && bytes[1] === 0x4d) {
    format = 'bmp';
    widthPx = u16le(18) | (u16le(20) << 16);
    heightPx = Math.abs(u16le(22) | (u16le(24) << 16));
  }
  if (!format || widthPx <= 0 || heightPx <= 0) {
    throw new Error('Unsupported image (expected PNG/JPEG/GIF/BMP with readable header)');
  }
  const dpi = options.dpi ?? 300;
  const widthMm = options.widthMm ?? (widthPx / dpi) * 25.4;
  const heightMm = widthMm * (heightPx / widthPx);
  const x = options.x ?? 10;
  const y = options.y ?? 10;
  const layer = options.layer ?? 'F.SilkS';
  const graphics: Board['graphics'] = [
    {
      uuid: newUuid(),
      kind: 'rect',
      layer,
      start: [x, y],
      end: [x + widthMm, y + heightMm],
      width: 0.1,
    },
    {
      uuid: newUuid(),
      kind: 'text',
      layer,
      start: [x, y - 1],
      end: [x, y - 1],
      width: 0.15,
      text: `${format.toUpperCase()} ${widthPx}x${heightPx}px @ ${dpi}dpi`,
    },
  ];
  report.mapped.push(
    `${format} ${widthPx}x${heightPx}px → ${f3(widthMm)}x${f3(heightMm)}mm on ${layer}`,
  );
  report.approximated.push('image placed as scaled outline + caption graphic');
  return { format, widthPx, heightPx, widthMm, heightMm, graphics, report };
}
