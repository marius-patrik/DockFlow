import { afterEach, describe, expect, test } from 'bun:test';
import { type Doc, renderWebGpu } from '@dockflow/plugin-image/components/image-panel-webgpu';

/** Regression tests for issue #1833 (image canvas mostly black).
 * A recording fake GPU proves the lifecycle contract: decoding finishes
 * before the canvas texture is acquired, one device serves the canvas
 * for its whole life, only the latest concurrent render submits, and
 * per-frame resources are destroyed after the work completes. */

type Events = string[];

function installFakeGpu(events: Events, decodeGate?: () => Promise<void>) {
  let devices = 0;
  let submits = 0;
  let configures = 0;
  const destroyed: string[] = [];
  const makeTexture = (label: string) => ({
    label,
    createView: () => ({ label }),
    destroy: () => destroyed.push(label),
  });
  const device = {
    lost: new Promise(() => {}),
    addEventListener: () => {},
    createShaderModule: () => ({}),
    createSampler: () => ({}),
    createTexture: () => makeTexture('texture'),
    createBuffer: () => ({ destroy: () => destroyed.push('buffer') }),
    createRenderPipeline: () => ({ getBindGroupLayout: () => ({}) }),
    createBindGroup: () => ({}),
    createCommandEncoder: () => ({
      beginRenderPass: () => ({
        setPipeline: () => {},
        setBindGroup: () => {},
        draw: () => events.push('draw'),
        end: () => events.push('pass-end'),
      }),
      finish: () => ({}),
    }),
    queue: {
      writeBuffer: () => {},
      copyExternalImageToTexture: () => events.push('upload'),
      submit: () => {
        submits++;
        events.push('submit');
      },
      onSubmittedWorkDone: () => Promise.resolve(),
    },
  };
  const gpu = {
    requestAdapter: async () => ({
      requestDevice: async () => {
        devices++;
        return device;
      },
    }),
    getPreferredCanvasFormat: () => 'bgra8unorm',
  };
  const canvas = {
    width: 800,
    height: 600,
    getContext: () => ({
      configure: () => {
        configures++;
        events.push('configure');
      },
      getCurrentTexture: () => {
        events.push('acquire-canvas-texture');
        return makeTexture('canvas');
      },
    }),
  };
  const globals = globalThis as Record<string, unknown>;
  const saved = {
    navigator: globals.navigator,
    ['GPUTextureUsage']: globals.GPUTextureUsage,
    ['GPUBufferUsage']: globals.GPUBufferUsage,
    createImageBitmap: globals.createImageBitmap,
    devicePixelRatio: globals.devicePixelRatio,
  };
  globals.navigator = { gpu };
  globals['GPUTextureUsage'] = {
    ['TEXTURE_BINDING']: 1,
    ['COPY_DST']: 2,
    ['RENDER_ATTACHMENT']: 4,
  };
  globals['GPUBufferUsage'] = { ['UNIFORM']: 1, ['COPY_DST']: 2 };
  globals.devicePixelRatio = 1;
  globals.createImageBitmap = async () => {
    if (decodeGate) await decodeGate();
    events.push('decoded');
    return { width: 512, height: 384, close: () => events.push('bitmap-closed') };
  };
  return {
    canvas: canvas as unknown as HTMLCanvasElement,
    stats: () => ({ devices, submits, configures, destroyed }),
    restore: () => Object.assign(globals, saved),
  };
}

const doc = {
  width: 512,
  height: 384,
  layers: [
    {
      visible: true,
      opacity: 1,
      blendMode: 'normal',
      maskPngBase64: null,
      pngBase64: btoa('png'),
    },
  ],
} as unknown as Doc;
const brush = { size: 24, color: '#000000', erase: false };

let restore: (() => void) | null = null;
afterEach(() => restore?.());

describe('image WebGPU canvas lifecycle (#1833)', () => {
  test('decodes before acquiring the canvas texture, then submits in the same task', async () => {
    const events: Events = [];
    const fake = installFakeGpu(events);
    restore = fake.restore;
    await renderWebGpu(fake.canvas, doc, [], brush);
    expect(events.indexOf('decoded')).toBeLessThan(events.indexOf('acquire-canvas-texture'));
    expect(events.indexOf('upload')).toBeLessThan(events.indexOf('acquire-canvas-texture'));
    expect(events.indexOf('acquire-canvas-texture')).toBeLessThan(events.indexOf('submit'));
    expect(fake.stats().submits).toBe(1);
  });

  test('reuses one device and one context configuration across renders', async () => {
    const events: Events = [];
    const fake = installFakeGpu(events);
    restore = fake.restore;
    await renderWebGpu(fake.canvas, doc, [], brush, { zoom: 1, panX: 0, panY: 0 });
    await renderWebGpu(fake.canvas, doc, [], brush, { zoom: 2, panX: 10, panY: 5 });
    await renderWebGpu(fake.canvas, doc, [], brush, { zoom: 0.5, panX: 0, panY: 0 });
    expect(fake.stats()).toMatchObject({ devices: 1, configures: 1, submits: 3 });
  });

  test('only the latest of a concurrent burst submits', async () => {
    const events: Events = [];
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const fake = installFakeGpu(events, () => gate);
    restore = fake.restore;
    const renders = Array.from({ length: 10 }, (_, i) =>
      renderWebGpu(fake.canvas, doc, [], brush, { zoom: 1 + i * 0.1, panX: i, panY: 0 }),
    );
    release();
    await Promise.all(renders);
    expect(fake.stats()).toMatchObject({ devices: 1, submits: 1 });
  });

  test('destroys per-frame textures and buffers after submitted work completes', async () => {
    const events: Events = [];
    const fake = installFakeGpu(events);
    restore = fake.restore;
    await renderWebGpu(fake.canvas, doc, [], brush);
    await Promise.resolve();
    await Promise.resolve();
    const { destroyed } = fake.stats();
    // 512x384 in 256px tiles = 4 tile textures, plus checker + tile uniforms.
    expect(destroyed.filter((d) => d === 'texture')).toHaveLength(4);
    expect(destroyed.filter((d) => d === 'buffer')).toHaveLength(5);
    expect(events).toContain('bitmap-closed');
  });

  test('a zero-size (hidden) canvas renders nothing and requests no device', async () => {
    const events: Events = [];
    const fake = installFakeGpu(events);
    restore = fake.restore;
    (fake.canvas as { width: number }).width = 0;
    await renderWebGpu(fake.canvas, doc, [], brush);
    expect(fake.stats()).toMatchObject({ devices: 0, submits: 0 });
  });
});
