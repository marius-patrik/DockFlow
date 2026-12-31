import { encodePsdChannel, psdPlanes } from './psd-rle';
import type { PsdLayerInput } from './psd-types';
import type { RasterImage } from './raster-codecs';
import { checkImage } from './raster-codecs-check-image';

class Writer {
  parts: Uint8Array[] = [];
  bytes(data: Uint8Array) {
    this.parts.push(data);
  }
  u8(v: number) {
    this.bytes(new Uint8Array([v & 0xff]));
  }
  u16(v: number) {
    const b = new Uint8Array(2);
    new DataView(b.buffer).setUint16(0, v);
    this.bytes(b);
  }
  i16(v: number) {
    const b = new Uint8Array(2);
    new DataView(b.buffer).setInt16(0, v);
    this.bytes(b);
  }
  u32(v: number) {
    const b = new Uint8Array(4);
    new DataView(b.buffer).setUint32(0, v);
    this.bytes(b);
  }
  i32(v: number) {
    const b = new Uint8Array(4);
    new DataView(b.buffer).setInt32(0, v);
    this.bytes(b);
  }
  ascii(text: string) {
    this.bytes(new TextEncoder().encode(text));
  }
  get length() {
    return this.parts.reduce((n, p) => n + p.length, 0);
  }
  build(): Uint8Array {
    const out = new Uint8Array(this.length);
    let offset = 0;
    for (const part of this.parts) {
      out.set(part, offset);
      offset += part.length;
    }
    return out;
  }
}

/** Encode layered PSD v1 (RGB, 8-bit, RLE channels). Layers must be
 * full-canvas; the composite is `image`. Alpha false forces opaque. */
export function encodePsd(
  image: RasterImage,
  options: { alpha?: boolean; layers?: PsdLayerInput[] } = {},
): Uint8Array {
  checkImage(image);
  const alpha = options.alpha ?? true;
  const layers: PsdLayerInput[] =
    options.layers && options.layers.length > 0 ? options.layers : [{ name: 'Background', image }];
  for (const layer of layers) {
    checkImage(layer.image);
    if (layer.image.width !== image.width || layer.image.height !== image.height) {
      throw new Error(
        `PSD layer "${layer.name}" is ${layer.image.width}x${layer.image.height}, canvas is ${image.width}x${image.height}: full-canvas layers only`,
      );
    }
  }
  const { width, height } = image;
  const channelIds = [-1, 0, 1, 2]; // alpha, R, G, B
  const layerChannels = layers.map((layer) => {
    const planes = psdPlanes(layer.image, alpha);
    // order alpha,R,G,B to match channelIds
    return [planes[3]!, planes[0]!, planes[1]!, planes[2]!].map((plane) =>
      encodePsdChannel(plane, width, height),
    );
  });

  const layerInfo = new Writer();
  layerInfo.i16(-layers.length); // negative: alpha channel present
  layers.forEach((layer, index) => {
    layerInfo.i32(0); // top
    layerInfo.i32(0); // left
    layerInfo.i32(height); // bottom
    layerInfo.i32(width); // right
    layerInfo.u16(channelIds.length);
    channelIds.forEach((id, c) => {
      layerInfo.i16(id);
      layerInfo.u32(2 + (layerChannels[index]?.[c]?.length ?? 0)); // + compression word
    });
    layerInfo.ascii('8BIM');
    layerInfo.ascii('norm');
    layerInfo.u8(Math.round(Math.min(1, Math.max(0, layer.opacity ?? 1)) * 255));
    layerInfo.u8(0); // clipping
    layerInfo.u8(layer.visible === false ? 2 : 0); // flags: bit1 hidden
    layerInfo.u8(0); // filler
    const extra = new Writer();
    extra.u32(0); // layer mask data
    extra.u32(0); // blending ranges
    const nameBytes = new TextEncoder().encode(layer.name);
    const pascal = new Uint8Array(Math.ceil((nameBytes.length + 1) / 4) * 4);
    pascal[0] = Math.min(nameBytes.length, 255);
    pascal.set(nameBytes.subarray(0, 255), 1);
    extra.bytes(pascal);
    // Unicode layer name tagged block ('luni')
    const luni = new Writer();
    luni.u32(layer.name.length);
    for (const ch of layer.name) luni.u16(ch.codePointAt(0) ?? 0);
    const luniData = luni.build();
    extra.ascii('8BIM');
    extra.ascii('luni');
    extra.u32(luniData.length);
    extra.bytes(luniData);
    if (luniData.length % 2 === 1) extra.u8(0);
    const extraBytes = extra.build();
    layerInfo.u32(extraBytes.length);
    layerInfo.bytes(extraBytes);
  });
  layers.forEach((_, index) => {
    for (const channel of layerChannels[index] ?? []) {
      layerInfo.u16(1); // RLE
      layerInfo.bytes(channel);
    }
  });
  const layerInfoBytes = layerInfo.build();
  const layerInfoPadded =
    layerInfoBytes.length % 2 === 1 ? new Uint8Array([...layerInfoBytes, 0]) : layerInfoBytes;

  const out = new Writer();
  out.ascii('8BPS');
  out.u16(1); // version
  out.bytes(new Uint8Array(6)); // reserved
  out.u16(4); // channels RGBA
  out.u32(height);
  out.u32(width);
  out.u16(8); // depth
  out.u16(3); // RGB
  out.u32(0); // colour mode data
  out.u32(0); // image resources
  out.u32(4 + layerInfoPadded.length + 4); // layer/mask info length
  out.u32(layerInfoPadded.length);
  out.bytes(layerInfoPadded);
  out.u32(0); // global layer mask info
  // Composite image data: RLE, R,G,B,A planes
  out.u16(1);
  for (const plane of psdPlanes(image, alpha)) {
    out.bytes(encodePsdChannel(plane, width, height));
  }
  return out.build();
}
