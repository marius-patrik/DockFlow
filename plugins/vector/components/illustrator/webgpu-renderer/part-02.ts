import type { BlendMode } from '../../../functions/illustrator/model';

export const SHADER = /* wgsl */ `
struct Uniforms {
  scale: f32, offsetX: f32, offsetY: f32, width: f32, height: f32,
  clipStart: f32, clipCount: f32, maskStart: f32, maskCount: f32,
  maskInvert: f32, maskClip: f32, pad: f32
}
@group(0) @binding(0) var<uniform> u: Uniforms;
@group(0) @binding(1) var<storage, read> edges: array<vec4f>;
@group(0) @binding(2) var<storage, read> edgeMeta: array<vec4f>;
struct VsOut {
  @builtin(position) pos: vec4f,
  @location(0) colour: vec4f,
  @location(1) docPos: vec2f
}
@vertex fn vs(@location(0) p: vec2f, @location(1) c: vec4f) -> VsOut {
  let x = ((p.x * u.scale + u.offsetX) / u.width) * 2.0 - 1.0;
  let y = 1.0 - ((p.y * u.scale + u.offsetY) / u.height) * 2.0;
  return VsOut(vec4f(x, y, 0.0, 1.0), c, p);
}
fn crosses(p: vec2f, e: vec4f) -> bool {
  // Ray casting: edge (e.xy)-(e.zw) crosses the +x ray starting at p.
  if ((e.y > p.y) == (e.w > p.y)) { return false; }
  let xInt = e.x + (p.y - e.y) / (e.w - e.y) * (e.z - e.x);
  return p.x < xInt;
}
@fragment fn fs(in: VsOut) -> @location(0) vec4f {
  var colour = in.colour;
  if (u.clipCount > 0.5) {
    var inside = false;
    let start = u32(u.clipStart);
    let count = u32(u.clipCount);
    for (var i = 0u; i < count; i++) {
      if (crosses(in.docPos, edges[start + i])) { inside = !inside; }
    }
    if (!inside) { discard; }
  }
  if (u.maskCount > 0.5) {
    var maskAlpha = 0.0;
    var insideShape = false;
    var currentShape = -1.0;
    var shapeLuminance = 0.0;
    var shapeOpacity = 0.0;
    var anyInside = false;
    let start = u32(u.maskStart);
    let count = u32(u.maskCount);
    for (var i = 0u; i < count; i++) {
      let edgeInfo = edgeMeta[start + i];
      if (edgeInfo.x != currentShape) {
        if (insideShape) {
          maskAlpha = max(maskAlpha, shapeLuminance * shapeOpacity);
          anyInside = true;
        }
        currentShape = edgeInfo.x;
        shapeLuminance = edgeInfo.y;
        shapeOpacity = edgeInfo.z;
        insideShape = false;
      }
      if (crosses(in.docPos, edges[start + i])) { insideShape = !insideShape; }
    }
    if (insideShape) {
      maskAlpha = max(maskAlpha, shapeLuminance * shapeOpacity);
      anyInside = true;
    }
    if (!anyInside && u.maskClip < 0.5 && u.maskInvert < 0.5) {
      maskAlpha = 1.0;
    }
    if (u.maskInvert > 0.5) { maskAlpha = 1.0 - maskAlpha; }
    colour.a *= maskAlpha;
    if (colour.a <= 0.001) { discard; }
  }
  return colour;
}
`;
/** WebGPU blend states per blend mode (overlay/hue-family approximate to
 * normal on GPU; Canvas2D fallback renders them exactly). */
export function blendState(mode: BlendMode): GPUBlendState {
  switch (mode) {
    case 'multiply':
      return {
        color: { srcFactor: 'dst', dstFactor: 'one-minus-src-alpha', operation: 'add' },
        alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
      };
    case 'screen':
      return {
        color: { srcFactor: 'one', dstFactor: 'one-minus-src', operation: 'add' },
        alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
      };
    case 'darken':
      return {
        color: { srcFactor: 'one', dstFactor: 'one', operation: 'min' },
        alpha: { srcFactor: 'one', dstFactor: 'one', operation: 'max' },
      };
    case 'lighten':
      return {
        color: { srcFactor: 'one', dstFactor: 'one', operation: 'max' },
        alpha: { srcFactor: 'one', dstFactor: 'one', operation: 'max' },
      };
    default:
      return {
        color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' },
        alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
      };
  }
}
export const COMPOSITE: Record<BlendMode, GlobalCompositeOperation> = {
  normal: 'source-over',
  darken: 'darken',
  multiply: 'multiply',
  'color-burn': 'color-burn',
  lighten: 'lighten',
  screen: 'screen',
  'color-dodge': 'color-dodge',
  overlay: 'overlay',
  'soft-light': 'soft-light',
  'hard-light': 'hard-light',
  difference: 'difference',
  exclusion: 'exclusion',
  hue: 'hue',
  saturation: 'saturation',
  color: 'color',
  luminosity: 'luminosity',
};
