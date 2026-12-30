import { imageChecker } from '../functions/image-workspace';
import type { ImageOutputs } from './image-host/image-host-types';
import { imageChecker } from '@dockflow/plugin-image/functions/image-workspace';
import type { RouterOutputs } from '@/lib/trpc';

export type Doc = ImageOutputs['get'];
export type Layer = Doc['layers'][number];
export const LAYER_BLEND_MODES = [
  'normal',
  'dissolve',
  'darken',
  'multiply',
  'color-burn',
  'linear-burn',
  'darker-color',
  'lighten',
  'screen',
  'color-dodge',
  'linear-dodge',
  'lighter-color',
  'overlay',
  'soft-light',
  'hard-light',
  'vivid-light',
  'linear-light',
  'pin-light',
  'hard-mix',
  'difference',
  'exclusion',
  'subtract',
  'divide',
  'hue',
  'saturation',
  'color',
  'luminosity',
] as const;
export type LayerBlendMode = (typeof LAYER_BLEND_MODES)[number];
const TILE = 256;

/** WebGPU tile renderer: each layer bitmap is split into 256px tile
 * textures, drawn as quads over a checkerboard with per-layer opacity
 * and GPU blend state. Final architecture (no Canvas2D interim). */
export async function renderWebGpu(
  canvas: HTMLCanvasElement,
  doc: Doc,
  preview: { x: number; y: number }[],
  brush: { size: number; color: string; erase: boolean },
  view: { zoom: number; panX: number; panY: number } = { zoom: 1, panX: 0, panY: 0 },
  compositePngBase64?: string,
  checkerPrefs: ReturnType<typeof imageChecker> = imageChecker(undefined),
) {
  const gpu = (navigator as unknown as { gpu?: GPU }).gpu;
  if (!gpu) throw new Error('WebGPU unavailable in this browser');
  const adapter = await gpu.requestAdapter();
  if (!adapter) throw new Error('No WebGPU adapter');
  const device = await adapter.requestDevice();
  const ctx = canvas.getContext('webgpu') as unknown as GPUCanvasContext;
  const format = gpu.getPreferredCanvasFormat();
  ctx.configure({ device, format, alphaMode: 'opaque' });
  const shader = device.createShaderModule({
    code: `
    struct U { rect: vec4f, opacity: f32, checker: f32, divisions: f32, pad: f32, colour1: vec4f, colour2: vec4f };
    @group(0) @binding(0) var<uniform> u: U;
    @group(0) @binding(1) var tex: texture_2d<f32>;
    @group(0) @binding(2) var samp: sampler;
    struct V { @builtin(position) pos: vec4f, @location(0) uv: vec2f };
    @vertex fn vs(@builtin(vertex_index) i: u32) -> V {
      var pts = array<vec2f,4>(vec2f(0,0), vec2f(1,0), vec2f(0,1), vec2f(1,1));
      let p = pts[i]; var v: V;
      v.pos = vec4f(u.rect.x + p.x * u.rect.z, u.rect.y + p.y * u.rect.w, 0, 1);
      v.uv = p; return v;
    }
    @fragment fn fs(v: V) -> @location(0) vec4f {
      if (u.checker > 0.5) {
        if (u.divisions < 0.5) { return vec4f(u.colour1.rgb, 1.0); }
        let c = (floor(v.uv.x * u.divisions) + floor(v.uv.y * u.divisions)) % 2.0;
        return vec4f(mix(u.colour1.rgb, u.colour2.rgb, c), 1.0);
      }
      let t = textureSample(tex, samp, v.uv);
      return vec4f(t.rgb, t.a * u.opacity);
    }`,
  });
  const sampler = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
  const dummy = device.createTexture({
    size: [1, 1],
    format: 'rgba8unorm',
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  const blendFor = (mode: Layer['blendMode']): GPUBlendState => {
    const over: GPUBlendComponent = {
      srcFactor: 'src-alpha',
      dstFactor: 'one-minus-src-alpha',
      operation: 'add',
    };
    if (mode === 'multiply')
      return { color: { srcFactor: 'dst', dstFactor: 'zero', operation: 'add' }, alpha: over };
    if (mode === 'screen')
      return {
        color: { srcFactor: 'one', dstFactor: 'one-minus-src', operation: 'add' },
        alpha: over,
      };
    if (mode === 'darken')
      return { color: { srcFactor: 'one', dstFactor: 'one', operation: 'min' }, alpha: over };
    if (mode === 'lighten')
      return { color: { srcFactor: 'one', dstFactor: 'one', operation: 'max' }, alpha: over };
    return { color: over, alpha: over };
  };
  const pipelineFor = (mode: Layer['blendMode']) =>
    device.createRenderPipeline({
      layout: 'auto',
      vertex: { module: shader, entryPoint: 'vs' },
      fragment: { module: shader, entryPoint: 'fs', targets: [{ format, blend: blendFor(mode) }] },
      primitive: { topology: 'triangle-strip' },
    });
  const fit = Math.min(canvas.width / doc.width, canvas.height / doc.height);
  const scale = fit * view.zoom;
  const ox = (canvas.width - doc.width * scale) / 2 + view.panX * devicePixelRatio,
    oy = (canvas.height - doc.height * scale) / 2 + view.panY * devicePixelRatio;
  const toClip = (x: number, y: number, w: number, h: number) =>
    new Float32Array([
      ((ox + x * scale) / canvas.width) * 2 - 1,
      1 - ((oy + y * scale) / canvas.height) * 2,
      ((w * scale) / canvas.width) * 2,
      ((-h * scale) / canvas.height) * 2,
    ]);
  const encoder = device.createCommandEncoder();
  const pass = encoder.beginRenderPass({
    colorAttachments: [
      {
        view: ctx.getCurrentTexture().createView(),
        loadOp: 'clear',
        clearValue: { r: 0.12, g: 0.12, b: 0.12, a: 1 },
        storeOp: 'store',
      },
    ],
  });
  const drawQuad = (
    rect: Float32Array,
    opacity: number,
    checker: boolean,
    view: GPUTextureView,
    mode: Layer['blendMode'],
  ) => {
    const uniform = device.createBuffer({
      size: 64,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    const data = new Float32Array(16);
    data.set(rect);
    data[4] = opacity;
    data[5] = checker ? 1 : 0;
    data[6] = checkerPrefs.divisions;
    data.set(checkerPrefs.colour1, 8);
    data.set(checkerPrefs.colour2, 12);
    device.queue.writeBuffer(uniform, 0, data);
    const pipeline = pipelineFor(mode);
    pass.setPipeline(pipeline);
    pass.setBindGroup(
      0,
      device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: uniform } },
          { binding: 1, resource: view },
          { binding: 2, resource: sampler },
        ],
      }),
    );
    pass.draw(4);
  };
  drawQuad(toClip(0, 0, doc.width, doc.height), 1, true, dummy.createView(), 'normal');
  // Server composite of record (adjustment/fill/clipping/styles/blends);
  // per-layer drawing is only the pre-composite fallback.
  const renderLayers = compositePngBase64
    ? [
        {
          ...doc.layers[0]!,
          visible: true,
          opacity: 1,
          blendMode: 'normal' as const,
          maskPngBase64: null,
          pngBase64: compositePngBase64,
        },
      ]
    : doc.layers;
  for (const layer of renderLayers) {
    if (!layer.visible) continue;
    const blob = await (await fetch(`data:image/png;base64,${layer.pngBase64}`)).blob();
    let bitmap = await createImageBitmap(blob);
    if (layer.maskPngBase64 && layer.maskEnabled !== false) {
      const maskBlob = await (await fetch(`data:image/png;base64,${layer.maskPngBase64}`)).blob();
      const maskBitmap = await createImageBitmap(maskBlob);
      const off = new OffscreenCanvas(doc.width, doc.height);
      const octx = off.getContext('2d')!;
      octx.drawImage(bitmap, 0, 0);
      octx.globalCompositeOperation = 'destination-in';
      octx.drawImage(maskBitmap, 0, 0);
      bitmap = await createImageBitmap(off);
    }
    for (let ty = 0; ty < doc.height; ty += TILE)
      for (let tx = 0; tx < doc.width; tx += TILE) {
        const w = Math.min(TILE, doc.width - tx),
          h = Math.min(TILE, doc.height - ty);
        const tile = await createImageBitmap(bitmap, tx, ty, w, h);
        const texture = device.createTexture({
          size: [w, h],
          format: 'rgba8unorm',
          usage:
            GPUTextureUsage.TEXTURE_BINDING |
            GPUTextureUsage.COPY_DST |
            GPUTextureUsage.RENDER_ATTACHMENT,
        });
        device.queue.copyExternalImageToTexture({ source: tile }, { texture }, [w, h]);
        drawQuad(toClip(tx, ty, w, h), layer.opacity, false, texture.createView(), layer.blendMode);
      }
  }
  pass.end();
  device.queue.submit([encoder.finish()]);
  void preview;
  void brush; // preview dabs drawn by overlay canvas in panel
}

export function download(name: string, base64: string, type: string) {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
export const fileToBase64 = async (file: File) => {
  const buf = new Uint8Array(await file.arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 32768)
    s += String.fromCharCode(...buf.subarray(i, i + 32768));
  return btoa(s);
};

export const hexToRgb = (hex: string) => {
  const n = parseInt(hex.slice(1, 7), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
};
