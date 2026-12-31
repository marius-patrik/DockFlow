/** PackBits encode one channel plane (row-major, width*height bytes) as
 * PSD RLE: per-row byte counts followed by PackBits rows. */
export function encodePsdChannel(plane: Uint8Array, width: number, height: number): Uint8Array {
  const rows: Uint8Array[] = [];
  for (let y = 0; y < height; y++) {
    const row = plane.subarray(y * width, (y + 1) * width);
    const out: number[] = [];
    let x = 0;
    while (x < width) {
      let run = 1;
      while (x + run < width && row[x + run] === row[x] && run < 128) run++;
      if (run >= 3) {
        out.push(257 - run, row[x] as number);
        x += run;
      } else {
        const start = x;
        x += run;
        while (x < width && x - start < 128) {
          let next = 1;
          while (x + next < width && row[x + next] === row[x] && next < 3) next++;
          if (next >= 3) break;
          x += next;
          if (x - start >= 128) break;
        }
        const count = Math.min(x - start, 128);
        out.push(count - 1);
        for (let i = 0; i < count; i++) out.push(row[start + i] as number);
        x = start + count;
      }
    }
    rows.push(new Uint8Array(out));
  }
  const total = height * 2 + rows.reduce((n, r) => n + r.length, 0);
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  rows.forEach((row, y) => {
    view.setUint16(y * 2, row.length);
  });
  let offset = height * 2;
  for (const row of rows) {
    out.set(row, offset);
    offset += row.length;
  }
  return out;
}

/** Decode a PSD RLE channel plane at `offset`; returns plane + next offset. */
export function decodePsdChannel(
  bytes: Uint8Array,
  offset: number,
  width: number,
  height: number,
): { plane: Uint8Array; next: number } {
  const need = (n: number) => {
    if (offset + n > bytes.length) throw new Error('truncated PSD');
  };
  need(height * 2);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const counts: number[] = [];
  for (let y = 0; y < height; y++) counts.push(view.getUint16(offset + y * 2));
  offset += height * 2;
  const plane = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    const rowBytes = counts[y] as number;
    need(rowBytes);
    let src = offset;
    const rowEnd = offset + rowBytes;
    let x = 0;
    while (src < rowEnd && x < width) {
      const header = bytes[src++] as number;
      if (header < 128) {
        const count = header + 1;
        for (let i = 0; i < count && x < width; i++)
          plane[y * width + x++] = bytes[src++] as number;
      } else if (header > 128) {
        const count = 257 - header;
        const value = bytes[src++] as number;
        for (let i = 0; i < count && x < width; i++) plane[y * width + x++] = value;
      }
    }
    offset = rowEnd;
  }
  return { plane, next: offset };
}

/** Split RGBA into R,G,B,A planes, optionally forcing alpha opaque. */
export function psdPlanes(
  image: { width: number; height: number; rgba: Uint8Array },
  alpha: boolean,
): Uint8Array[] {
  const pixels = image.width * image.height;
  const planes = [0, 1, 2, 3].map(() => new Uint8Array(pixels));
  for (let i = 0; i < pixels; i++) {
    for (let c = 0; c < 4; c++) {
      planes[c]![i] = c === 3 && !alpha ? 255 : (image.rgba[i * 4 + c] as number);
    }
  }
  return planes;
}

/** Join R,G,B,A planes (alpha plane optional) into RGBA. */
export function psdJoinPlanes(
  planes: (Uint8Array | undefined)[],
  width: number,
  height: number,
): Uint8Array {
  const pixels = width * height;
  const rgba = new Uint8Array(pixels * 4);
  for (let i = 0; i < pixels; i++) {
    rgba[i * 4] = planes[0]?.[i] ?? 0;
    rgba[i * 4 + 1] = planes[1]?.[i] ?? 0;
    rgba[i * 4 + 2] = planes[2]?.[i] ?? 0;
    rgba[i * 4 + 3] = planes[3]?.[i] ?? 255;
  }
  return rgba;
}
