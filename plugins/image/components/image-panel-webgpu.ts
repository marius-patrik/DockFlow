import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { imageChecker } from '../functions/image-workspace';
import type { ImageOutputs } from './image-host/image-host-types';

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

type RenderLayer = {
  visible: boolean;
  opacity: number;
  blendMode: Layer['blendMode'];
  maskPngBase64?: string | null | undefined;
  maskEnabled?: boolean | undefined;
  pngBase64: string;
};

/** Per-canvas renderer state. One adapter/device/context configuration
 * lives for the canvas's whole life: requesting a fresh device and
 * reconfiguring the context on every render (the old behaviour) raced
 * concurrent renders against each other and destroyed the canvas
 * texture under in-flight work, which presented as a black canvas. */
type RendererState = {
  generation: number;
  devicePromise: Promise<GPUDevice> | null;
  device: GPUDevice | null;
  configuredDevice: GPUDevice | null;
  shader: GPUShaderModule | null;
  sampler: GPUSampler | null;
  dummy: GPUTexture | null;
  pipelines: Map<string, GPURenderPipeline>;
  lastError: string | null;
};
const renderers = new WeakMap<HTMLCanvasElement, RendererState>();

function rendererFor(canvas: HTMLCanvasElement): RendererState {
  let state = renderers.get(canvas);
  if (!state) {
    state = {
      generation: 0,
      devicePromise: null,
      device: null,
      configuredDevice: null,
      shader: null,
      sampler: null,
      dummy: null,
      pipelines: new Map(),
      lastError: null,
    };
    renderers.set(canvas, state);
  }
  return state;
}

function resetDevice(state: RendererState) {
  state.devicePromise = null;
  state.device = null;
  state.configuredDevice = null;
  state.shader = null;
  state.sampler = null;
  state.dummy = null;
  state.pipelines.clear();
}

async function deviceFor(state: RendererState): Promise<GPUDevice> {
  if (!state.devicePromise) {
    state.devicePromise = (async () => {
      const gpu = (navigator as unknown as { gpu?: GPU }).gpu;
      if (!gpu) throw new Error('WebGPU unavailable in this browser');
      const adapter = await gpu.requestAdapter();
      if (!adapter) throw new Error('No WebGPU adapter');
      const device = await adapter.requestDevice();
      state.device = device;
      device.addEventListener('uncapturederror', (event) => {
        state.lastError = (event as GPUUncapturedErrorEvent).error.message;
      });
      fireAndForget(
        'watch WebGPU device loss',
        device.lost.then(() => {
          // Drop every cached object minted from the lost device so the
          // next render rebuilds instead of submitting to a dead device.
          if (state.device === device) resetDevice(state);
        }),
      );
      return device;
    })();
    // A failed request must not poison the canvas for its whole life.
    state.devicePromise.catch(() => resetDevice(state));
  }
  return state.devicePromise;
}

const pngBlob = (base64: string) =>
  new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], { type: 'image/png' });

async function decodeLayer(layer: RenderLayer, doc: Doc): Promise<ImageBitmap> {
  let bitmap = await createImageBitmap(pngBlob(layer.pngBase64));
  if (layer.maskPngBase64 && layer.maskEnabled !== false) {
    const maskBitmap = await createImageBitmap(pngBlob(layer.maskPngBase64));
    const off = new OffscreenCanvas(doc.width, doc.height);
    const octx = off.getContext('2d');
    if (!octx) throw new Error('OffscreenCanvas 2D context unavailable');
    octx.drawImage(bitmap, 0, 0);
    octx.globalCompositeOperation = 'destination-in';
    octx.drawImage(maskBitmap, 0, 0);
    const masked = await createImageBitmap(off);
    bitmap.close();
    maskBitmap.close();
    bitmap = masked;
  }
  return bitmap;
}

/** WebGPU tile renderer: each layer bitmap is split into 256px tile
 * textures, drawn as quads over a checkerboard with per-layer opacity
 * and GPU blend state. Final architecture (no Canvas2D interim).
 *
 * Lifecycle contract (issue #1833): all async work — device request and
 * bitmap decoding — finishes BEFORE `getCurrentTexture()` is called,
 * and encoding + submit then happen synchronously in the same task.
 * A canvas texture expires when the task/frame that acquired it ends,
 * so holding it across an `await` (the old code began the pass, then
 * awaited fetch/createImageBitmap per tile) submits against a
 * destroyed texture and presents black. Renders are generation-guarded:
 * a newer call supersedes any older one still decoding, and only the
 * latest generation ever encodes or submits. */
export async function renderWebGpu(
  canvas: HTMLCanvasElement,
  doc: Doc,
  preview: { x: number; y: number }[],
  brush: { size: number; color: string; erase: boolean },
  view: { zoom: number; panX: number; panY: number } = { zoom: 1, panX: 0, panY: 0 },
  compositePngBase64?: string,
  checkerPrefs: ReturnType<typeof imageChecker> = imageChecker(undefined),
) {
  void preview;
  void brush; // preview dabs drawn by overlay canvas in panel
  if (canvas.width === 0 || canvas.height === 0 || doc.width === 0 || doc.height === 0) return;
  const state = rendererFor(canvas);
  const generation = ++state.generation;
  const isCurrent = () => state.generation === generation;
  const device = await deviceFor(state);
  if (!isCurrent()) return;

  // Server composite of record (adjustment/fill/clipping/styles/blends);
  // per-layer drawing is only the pre-composite fallback.
  const renderLayers: RenderLayer[] = compositePngBase64
    ? [
        {
          visible: true,
          opacity: 1,
          blendMode: 'normal',
          maskPngBase64: null,
          pngBase64: compositePngBase64,
        },
      ]
    : doc.layers;
  const decoded: { layer: RenderLayer; bitmap: ImageBitmap }[] = [];
  try {
    for (const layer of renderLayers) {
      if (!layer.visible) continue;
      const bitmap = await decodeLayer(layer, doc);
      if (!isCurrent()) {
        bitmap.close();
        return;
      }
      decoded.push({ layer, bitmap });
    }
  } finally {
    if (!isCurrent()) for (const { bitmap } of decoded) bitmap.close();
  }
  if (!isCurrent()) return;
  // The canvas may have been resized (which replaces its texture)
  // while decoding; a zero size means the panel is hidden — the
  // ResizeObserver in the panel re-renders when it has a size again.
  if (canvas.width === 0 || canvas.height === 0) {
    for (const { bitmap } of decoded) bitmap.close();
    return;
  }

  const gpu = (navigator as unknown as { gpu: GPU }).gpu;
  const ctx = canvas.getContext('webgpu') as unknown as GPUCanvasContext;
  const format = gpu.getPreferredCanvasFormat();
  if (state.configuredDevice !== device) {
    ctx.configure({ device, format, alphaMode: 'opaque' });
    state.configuredDevice = device;
    state.shader = null;
    state.sampler = null;
    state.dummy = null;
    state.pipelines.clear();
  }
  state.shader ??= device.createShaderModule({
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
  const shader = state.shader;
  state.sampler ??= device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
  const sampler = state.sampler;
  state.dummy ??= device.createTexture({
    size: [1, 1],
    format: 'rgba8unorm',
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  const dummy = state.dummy;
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
  const pipelineFor = (mode: Layer['blendMode']) => {
    let pipeline = state.pipelines.get(mode);
    if (!pipeline) {
      pipeline = device.createRenderPipeline({
        layout: 'auto',
        vertex: { module: shader, entryPoint: 'vs' },
        fragment: {
          module: shader,
          entryPoint: 'fs',
          targets: [{ format, blend: blendFor(mode) }],
        },
        primitive: { topology: 'triangle-strip' },
      });
      state.pipelines.set(mode, pipeline);
    }
    return pipeline;
  };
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

  // Upload every tile before acquiring the canvas texture; queue
  // copies are ordered ahead of the submit below.
  const transient: (GPUTexture | GPUBuffer)[] = [];
  const quads: {
    rect: Float32Array;
    opacity: number;
    checker: boolean;
    view: GPUTextureView;
    mode: Layer['blendMode'];
  }[] = [
    {
      rect: toClip(0, 0, doc.width, doc.height),
      opacity: 1,
      checker: true,
      view: dummy.createView(),
      mode: 'normal',
    },
  ];
  for (const { layer, bitmap } of decoded) {
    for (let ty = 0; ty < doc.height; ty += TILE)
      for (let tx = 0; tx < doc.width; tx += TILE) {
        const w = Math.min(TILE, doc.width - tx),
          h = Math.min(TILE, doc.height - ty);
        const texture = device.createTexture({
          size: [w, h],
          format: 'rgba8unorm',
          usage:
            GPUTextureUsage.TEXTURE_BINDING |
            GPUTextureUsage.COPY_DST |
            GPUTextureUsage.RENDER_ATTACHMENT,
        });
        transient.push(texture);
        device.queue.copyExternalImageToTexture({ source: bitmap, origin: [tx, ty] }, { texture }, [
          w,
          h,
        ]);
        quads.push({
          rect: toClip(tx, ty, w, h),
          opacity: layer.opacity,
          checker: false,
          view: texture.createView(),
          mode: layer.blendMode,
        });
      }
  }

  // Synchronous from here: acquire the canvas texture, encode, submit.
  // No await may intervene or the canvas texture expires (see above).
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
  for (const quad of quads) {
    const uniform = device.createBuffer({
      size: 64,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    transient.push(uniform);
    const data = new Float32Array(16);
    data.set(quad.rect);
    data[4] = quad.opacity;
    data[5] = quad.checker ? 1 : 0;
    data[6] = checkerPrefs.divisions;
    data.set(checkerPrefs.colour1, 8);
    data.set(checkerPrefs.colour2, 12);
    device.queue.writeBuffer(uniform, 0, data);
    const pipeline = pipelineFor(quad.mode);
    pass.setPipeline(pipeline);
    pass.setBindGroup(
      0,
      device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: uniform } },
          { binding: 1, resource: quad.view },
          { binding: 2, resource: sampler },
        ],
      }),
    );
    pass.draw(4);
  }
  pass.end();
  state.lastError = null;
  device.queue.submit([encoder.finish()]);
  // Free this frame's textures/buffers/bitmaps once the GPU is done
  // with them; destroying earlier would invalidate submitted work.
  void device.queue.onSubmittedWorkDone().then(() => {
    for (const resource of transient) resource.destroy();
    for (const { bitmap } of decoded) bitmap.close();
  });
  if (state.lastError && isCurrent()) throw new Error(state.lastError);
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
