import {
  flattenSubpath,
  nodeSubpaths,
  type Vec,
  type VectorDocument,
} from '@/lib/illustrator/model';

/**
 * WebGPU scene renderer (final architecture, Patrik 2026-12-27): flattened
 * fills triangulated by ear clipping, strokes as segment quads, one vertex
 * buffer per frame. Canvas2D fallback only when WebGPU is unavailable.
 */
interface Vertex {
  x: number;
  y: number;
  r: number;
  g: number;
  b: number;
  a: number;
}
function parseColour(value: string | null, opacity: number): [number, number, number, number] {
  if (!value) return [0, 0, 0, 0];
  const hex = value.match(/^#([0-9a-f]{6})$/i);
  if (hex) {
    const n = Number.parseInt(hex[1], 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, opacity];
  }
  const rgb = value.match(/rgba?\(([^)]+)\)/);
  if (rgb) {
    const parts = rgb[1].split(',').map((p) => Number.parseFloat(p));
    return [
      (parts[0] ?? 0) / 255,
      (parts[1] ?? 0) / 255,
      (parts[2] ?? 0) / 255,
      (parts[3] ?? 1) * opacity,
    ];
  }
  return [0.2, 0.2, 0.2, opacity];
}
function signedArea(pts: Vec[]): number {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    area += a.x * b.y - b.x * a.y;
  }
  return area / 2;
}
function earClip(input: Vec[]): Vec[] {
  const pts = signedArea(input) < 0 ? [...input].reverse() : [...input];
  const triangles: Vec[] = [];
  const cross = (a: Vec, b: Vec, c: Vec) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  const inside = (p: Vec, a: Vec, b: Vec, c: Vec) =>
    cross(a, b, p) >= 0 && cross(b, c, p) >= 0 && cross(c, a, p) >= 0;
  let guard = pts.length * pts.length + 10;
  while (pts.length > 3 && guard-- > 0) {
    let clipped = false;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[(i + pts.length - 1) % pts.length];
      const b = pts[i];
      const c = pts[(i + 1) % pts.length];
      if (cross(a, b, c) <= 0) continue;
      if (pts.some((p) => p !== a && p !== b && p !== c && inside(p, a, b, c))) continue;
      triangles.push(a, b, c);
      pts.splice(i, 1);
      clipped = true;
      break;
    }
    if (!clipped) break;
  }
  if (pts.length === 3) triangles.push(...pts);
  return triangles;
}
export interface ViewTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
}
export function buildVertices(doc: VectorDocument, selectedId: string | null): Vertex[] {
  const vertices: Vertex[] = [];
  const push = (p: Vec, colour: [number, number, number, number]) =>
    vertices.push({ x: p.x, y: p.y, r: colour[0], g: colour[1], b: colour[2], a: colour[3] });
  for (const board of doc.artboards) {
    const corners = [
      { x: board.x, y: board.y },
      { x: board.x + board.width, y: board.y },
      { x: board.x + board.width, y: board.y + board.height },
      { x: board.x, y: board.y + board.height },
    ];
    for (const p of earClip(corners)) push(p, [1, 1, 1, 1]);
  }
  for (const node of doc.nodes) {
    if (!node.visible) continue;
    const fill = parseColour(node.appearance.fill, node.appearance.opacity);
    const stroke = parseColour(node.appearance.stroke, node.appearance.opacity);
    for (const sp of nodeSubpaths(node)) {
      const pts = flattenSubpath(sp);
      if (sp.closed && node.appearance.fill) {
        for (const p of earClip(pts)) push(p, fill);
      }
      if (node.appearance.stroke) {
        const half = node.appearance.strokeWidth / 2;
        const segments = sp.closed ? pts.length : pts.length - 1;
        for (let i = 0; i < segments; i++) {
          const a = pts[i];
          const b = pts[(i + 1) % pts.length];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const len = Math.hypot(dx, dy) || 1;
          const nx = (-dy / len) * half;
          const ny = (dx / len) * half;
          const quad = [
            { x: a.x + nx, y: a.y + ny },
            { x: a.x - nx, y: a.y - ny },
            { x: b.x - nx, y: b.y - ny },
            { x: a.x + nx, y: a.y + ny },
            { x: b.x - nx, y: b.y - ny },
            { x: b.x + nx, y: b.y + ny },
          ];
          for (const p of quad) push(p, stroke);
        }
      }
      if (node.id === selectedId) {
        for (const anchor of sp.anchors) {
          const s = 3;
          const square = [
            { x: anchor.point.x - s, y: anchor.point.y - s },
            { x: anchor.point.x + s, y: anchor.point.y - s },
            { x: anchor.point.x + s, y: anchor.point.y + s },
            { x: anchor.point.x - s, y: anchor.point.y + s },
          ];
          for (const p of earClip(square)) push(p, [0.1, 0.45, 1, 1]);
        }
      }
    }
  }
  return vertices;
}
const SHADER = /* wgsl */ `
struct Uniforms { scale: f32, offsetX: f32, offsetY: f32, width: f32, height: f32 }
@group(0) @binding(0) var<uniform> u: Uniforms;
struct VsOut { @builtin(position) pos: vec4f, @location(0) colour: vec4f }
@vertex fn vs(@location(0) p: vec2f, @location(1) c: vec4f) -> VsOut {
  let x = ((p.x * u.scale + u.offsetX) / u.width) * 2.0 - 1.0;
  let y = 1.0 - ((p.y * u.scale + u.offsetY) / u.height) * 2.0;
  return VsOut(vec4f(x, y, 0.0, 1.0), c);
}
@fragment fn fs(in: VsOut) -> @location(0) vec4f { return in.colour; }
`;
export class IllustratorRenderer {
  private device: GPUDevice | null = null;
  private context: GPUCanvasContext | null = null;
  private pipeline: GPURenderPipeline | null = null;
  private uniformBuffer: GPUBuffer | null = null;
  readonly backend: 'webgpu' | 'canvas2d';
  private constructor(
    private canvas: HTMLCanvasElement,
    backend: 'webgpu' | 'canvas2d',
  ) {
    this.backend = backend;
  }
  static async create(canvas: HTMLCanvasElement): Promise<IllustratorRenderer> {
    const gpu = (navigator as Navigator & { gpu?: GPU }).gpu;
    if (gpu) {
      try {
        const adapter = await gpu.requestAdapter();
        if (adapter) {
          const renderer = new IllustratorRenderer(canvas, 'webgpu');
          renderer.device = await adapter.requestDevice();
          renderer.context = canvas.getContext('webgpu') as GPUCanvasContext;
          const format = gpu.getPreferredCanvasFormat();
          renderer.context.configure({
            device: renderer.device,
            format,
            alphaMode: 'premultiplied',
          });
          const module = renderer.device.createShaderModule({ code: SHADER });
          renderer.pipeline = renderer.device.createRenderPipeline({
            layout: 'auto',
            vertex: {
              module,
              entryPoint: 'vs',
              buffers: [
                {
                  arrayStride: 24,
                  attributes: [
                    { shaderLocation: 0, offset: 0, format: 'float32x2' },
                    { shaderLocation: 1, offset: 8, format: 'float32x4' },
                  ],
                },
              ],
            },
            fragment: {
              module,
              entryPoint: 'fs',
              targets: [
                {
                  format,
                  blend: {
                    color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' },
                    alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
                  },
                },
              ],
            },
            primitive: { topology: 'triangle-list' },
          });
          renderer.uniformBuffer = renderer.device.createBuffer({
            size: 32,
            usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
          });
          return renderer;
        }
      } catch {
        /* fall through to Canvas2D */
      }
    }
    return new IllustratorRenderer(canvas, 'canvas2d');
  }
  draw(doc: VectorDocument, view: ViewTransform, selectedId: string | null): void {
    const { canvas } = this;
    const dpr = window.devicePixelRatio || 1;
    const width = Math.max(1, Math.floor(canvas.clientWidth * dpr));
    const height = Math.max(1, Math.floor(canvas.clientHeight * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const vertices = buildVertices(doc, selectedId);
    if (
      this.backend === 'webgpu' &&
      this.device &&
      this.context &&
      this.pipeline &&
      this.uniformBuffer
    ) {
      const data = new Float32Array(vertices.length * 6);
      vertices.forEach((v, i) => {
        data.set([v.x, v.y, v.r, v.g, v.b, v.a], i * 6);
      });
      const vertexBuffer = this.device.createBuffer({
        size: Math.max(24, data.byteLength),
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
      });
      this.device.queue.writeBuffer(vertexBuffer, 0, data);
      this.device.queue.writeBuffer(
        this.uniformBuffer,
        0,
        new Float32Array([
          view.scale * dpr,
          view.offsetX * dpr,
          view.offsetY * dpr,
          width,
          height,
          0,
          0,
          0,
        ]),
      );
      const bindGroup = this.device.createBindGroup({
        layout: this.pipeline.getBindGroupLayout(0),
        entries: [{ binding: 0, resource: { buffer: this.uniformBuffer } }],
      });
      const encoder = this.device.createCommandEncoder();
      const pass = encoder.beginRenderPass({
        colorAttachments: [
          {
            view: this.context.getCurrentTexture().createView(),
            clearValue: { r: 0.16, g: 0.16, b: 0.17, a: 1 },
            loadOp: 'clear',
            storeOp: 'store',
          },
        ],
      });
      pass.setPipeline(this.pipeline);
      pass.setBindGroup(0, bindGroup);
      pass.setVertexBuffer(0, vertexBuffer);
      pass.draw(vertices.length);
      pass.end();
      this.device.queue.submit([encoder.finish()]);
      vertexBuffer.destroy();
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#29292b';
    ctx.fillRect(0, 0, canvas.clientWidth, canvas.clientHeight);
    ctx.translate(view.offsetX, view.offsetY);
    ctx.scale(view.scale, view.scale);
    for (const board of doc.artboards) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(board.x, board.y, board.width, board.height);
    }
    for (const node of doc.nodes) {
      if (!node.visible) continue;
      for (const sp of nodeSubpaths(node)) {
        const pts = flattenSubpath(sp);
        ctx.beginPath();
        pts.forEach((p, i) => {
          if (i === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        if (sp.closed) ctx.closePath();
        ctx.globalAlpha = node.appearance.opacity;
        if (sp.closed && node.appearance.fill) {
          ctx.fillStyle = node.appearance.fill;
          ctx.fill();
        }
        if (node.appearance.stroke) {
          ctx.strokeStyle = node.appearance.stroke;
          ctx.lineWidth = node.appearance.strokeWidth;
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
      if (node.kind === 'text' && !node.glyphSubpaths) {
        ctx.fillStyle = node.appearance.fill ?? '#000';
        ctx.font = `${node.fontSize}px sans-serif`;
        ctx.fillText(node.text, node.x, node.y);
      }
    }
  }
}
