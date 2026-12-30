import type { VectorBlackDisplay } from '../../../functions/illustrator/resolve-vector-black-display';
import {
  displayColorForVectorBlack,
  displayRgbaForVectorBlack,
} from '../../../functions/illustrator/resolve-vector-black-display';
/** Part 3 of 3 — split from ../webgpu-renderer.ts; entry re-exports all parts. */

import { type EvaluatedNode, evaluateDocument } from '../../../functions/illustrator/evaluate';
import { gradientStopColor } from '../../../functions/illustrator/gradient-stop-color';
import { gradientVector } from '../../../functions/illustrator/gradient-vector';
import {
  type AppearanceItem,
  BLEND_MODES,
  type BlendMode,
  flattenSubpath,
  nodeBounds,
  nodeSubpaths,
  type Vec,
  type VectorDocument,
  type VectorNode,
} from '../../../functions/illustrator/model';
import { paintBaseColor } from '../../../functions/illustrator/paint-base-color';
import { paintColorAt } from '../../../functions/illustrator/paint-color-at';
import { sampleGradientAt } from '../../../functions/illustrator/sample-gradient-at';
import type { ViewTransform } from './part-01';
import { buildVertexBatches } from './part-01';
import { blendState, COMPOSITE, SHADER } from './part-02';
import { strokePolygons } from './stroke-polygons';

export class IllustratorRenderer {
  private device: GPUDevice | null = null;
  private context: GPUCanvasContext | null = null;
  private pipelines = new Map<BlendMode, GPURenderPipeline>();
  private uniformBuffer: GPUBuffer | null = null;
  private imageCache = new Map<string, HTMLImageElement>();
  readonly backend: 'webgpu' | 'canvas2d';
  private constructor(
    private canvas: HTMLCanvasElement,
    backend: 'webgpu' | 'canvas2d',
  ) {
    this.backend = backend;
  }
  static async create(
    canvas: HTMLCanvasElement,
    options?: { gpuPreview?: boolean },
  ): Promise<IllustratorRenderer> {
    // Performance preference: GPU preview off forces the Canvas2D
    // backend even when WebGPU is available.
    const gpu =
      options?.gpuPreview === false ? undefined : (navigator as Navigator & { gpu?: GPU }).gpu;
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
          const modes: BlendMode[] = BLEND_MODES;
          for (const mode of modes) {
            renderer.pipelines.set(
              mode,
              renderer.device.createRenderPipeline({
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
                  targets: [{ format, blend: blendState(mode) }],
                },
                primitive: { topology: 'triangle-list' },
              }),
            );
          }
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
  draw(
    doc: VectorDocument,
    view: ViewTransform,
    selectedId: string | null,
    blackDisplay: VectorBlackDisplay = 'rich',
  ): void {
    const { canvas } = this;
    const dpr = window.devicePixelRatio || 1;
    const width = Math.max(1, Math.floor(canvas.clientWidth * dpr));
    const height = Math.max(1, Math.floor(canvas.clientHeight * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    if (this.backend === 'webgpu' && this.device && this.context) {
      const device = this.device;
      const batches = buildVertexBatches(doc, selectedId, blackDisplay);
      // Clip/mask edges for the fragment shader, concatenated per batch.
      const edgeData: number[] = [];
      const metaData: number[] = [];
      const batchRanges = batches.map((batch) => {
        const clipStart = edgeData.length / 4;
        for (const polygon of batch.clipPolygons ?? []) {
          for (let i = 0; i < polygon.length; i++) {
            const a = polygon[i];
            const b = polygon[(i + 1) % polygon.length];
            if (a === undefined || b === undefined) continue;
            edgeData.push(a.x, a.y, b.x, b.y);
            metaData.push(0, 0, 0, 0);
          }
        }
        const clipCount = edgeData.length / 4 - clipStart;
        const maskStart = edgeData.length / 4;
        (batch.maskShapes ?? []).forEach((shape, shapeIndex) => {
          for (let i = 0; i < shape.points.length; i++) {
            const a = shape.points[i];
            const b = shape.points[(i + 1) % shape.points.length];
            if (a === undefined || b === undefined) continue;
            edgeData.push(a.x, a.y, b.x, b.y);
            metaData.push(shapeIndex, shape.luminance, shape.opacity, 0);
          }
        });
        const maskCount = edgeData.length / 4 - maskStart;
        return { clipStart, clipCount, maskStart, maskCount };
      });
      const storageBuffer = (values: number[]) => {
        const data = new Float32Array(values.length ? values : [0, 0, 0, 0]);
        const buffer = device.createBuffer({
          size: data.byteLength,
          usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
        });
        device.queue.writeBuffer(buffer, 0, data);
        return buffer;
      };
      const edgesBuffer = storageBuffer(edgeData);
      const metaBuffer = storageBuffer(metaData);
      const encoder = device.createCommandEncoder();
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
      const buffers: GPUBuffer[] = [edgesBuffer, metaBuffer];
      batches.forEach((batch, batchIndex) => {
        const pipeline = this.pipelines.get(batch.blendMode) ?? this.pipelines.get('normal');
        if (!pipeline) return;
        const data = new Float32Array(batch.vertices.length * 6);
        batch.vertices.forEach((v, i) => {
          data.set([v.x, v.y, v.r, v.g, v.b, v.a], i * 6);
        });
        const vertexBuffer = device.createBuffer({
          size: Math.max(24, data.byteLength),
          usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
        });
        buffers.push(vertexBuffer);
        device.queue.writeBuffer(vertexBuffer, 0, data);
        const range = batchRanges[batchIndex];
        const uniformBuffer = device.createBuffer({
          size: 48,
          usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
        });
        buffers.push(uniformBuffer);
        device.queue.writeBuffer(
          uniformBuffer,
          0,
          new Float32Array([
            view.scale * dpr,
            view.offsetX * dpr,
            view.offsetY * dpr,
            width,
            height,
            range?.clipStart ?? 0,
            range?.clipCount ?? 0,
            range?.maskStart ?? 0,
            range?.maskCount ?? 0,
            batch.maskInvert ? 1 : 0,
            batch.maskClip ? 1 : 0,
            0,
          ]),
        );
        const bindGroup = device.createBindGroup({
          layout: pipeline.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: { buffer: uniformBuffer } },
            { binding: 1, resource: { buffer: edgesBuffer } },
            { binding: 2, resource: { buffer: metaBuffer } },
          ],
        });
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, bindGroup);
        pass.setVertexBuffer(0, vertexBuffer);
        pass.draw(batch.vertices.length);
      });
      pass.end();
      device.queue.submit([encoder.finish()]);
      for (const buffer of buffers) buffer.destroy();
      return;
    }
    this.drawCanvas2d(doc, view, dpr, blackDisplay);
  }
  private canvasPaint(
    ctx: CanvasRenderingContext2D,
    doc: VectorDocument,
    node: VectorNode,
    item: AppearanceItem,
    blackDisplay: VectorBlackDisplay,
  ): string | CanvasGradient | CanvasPattern | null {
    const paint = item.paint;
    if (paint.type === 'none') return null;
    if (paint.type === 'solid') {
      const color = paintBaseColor(paint, doc.swatches);
      return color === null ? null : displayColorForVectorBlack(color, blackDisplay);
    }
    const bounds = nodeBounds(node);
    if (paint.type === 'gradient') {
      if (paint.gradientType === 'freeform' || paint.gradientType === 'mesh') {
        // Canvas2D fallback: sampled centre colour (WebGPU path samples
        // per-vertex via paintColorAt, which handles freeform/mesh).
        const c = displayRgbaForVectorBlack(
          sampleGradientAt(
            paint,
            { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 },
            bounds,
            doc.swatches,
          ),
          blackDisplay,
        );
        return `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${c.a})`;
      }
      let gradient: CanvasGradient;
      if (paint.gradientType === 'linear') {
        const { start, end } = gradientVector(paint, bounds);
        gradient = ctx.createLinearGradient(start.x, start.y, end.x, end.y);
      } else {
        const cx = bounds.x + (paint.vector ? paint.vector.x1 : 0.5) * bounds.width;
        const cy = bounds.y + (paint.vector ? paint.vector.y1 : 0.5) * bounds.height;
        const fx =
          bounds.x +
          (paint.focal ? paint.focal.x : paint.vector ? paint.vector.x1 : 0.5) * bounds.width;
        const fy =
          bounds.y +
          (paint.focal ? paint.focal.y : paint.vector ? paint.vector.y1 : 0.5) * bounds.height;
        gradient = ctx.createRadialGradient(
          fx,
          fy,
          0,
          cx,
          cy,
          Math.max(bounds.width, bounds.height) / 2,
        );
      }
      for (const stop of paint.stops) {
        const rgba = displayRgbaForVectorBlack(
          paintColorAt(
            { type: 'solid', color: gradientStopColor(stop, doc.swatches) },
            { x: 0, y: 0 },
            bounds,
            doc.swatches,
            stop.opacity,
          ),
          blackDisplay,
        );
        gradient.addColorStop(
          Math.min(1, Math.max(0, stop.offset)),
          `rgba(${Math.round(rgba.r * 255)},${Math.round(rgba.g * 255)},${Math.round(rgba.b * 255)},${rgba.a})`,
        );
      }
      return gradient;
    }
    const tile = document.createElement('canvas');
    const size = Math.max(4, Math.round(paint.scale));
    tile.width = size;
    tile.height = size;
    const tileCtx = tile.getContext('2d');
    if (!tileCtx) return displayColorForVectorBlack(paint.foreground, blackDisplay);
    if (paint.background) {
      tileCtx.fillStyle = displayColorForVectorBlack(paint.background, blackDisplay);
      tileCtx.fillRect(0, 0, size, size);
    }
    tileCtx.fillStyle = displayColorForVectorBlack(paint.foreground, blackDisplay);
    if (paint.motif === 'stripes') tileCtx.fillRect(0, 0, size / 2, size);
    else if (paint.motif === 'checker') {
      tileCtx.fillRect(0, 0, size / 2, size / 2);
      tileCtx.fillRect(size / 2, size / 2, size / 2, size / 2);
    } else if (paint.motif === 'dots') {
      tileCtx.beginPath();
      tileCtx.arc(size / 2, size / 2, size * 0.28, 0, Math.PI * 2);
      tileCtx.fill();
    } else {
      tileCtx.fillRect(0, 0, size * 0.12, size);
      tileCtx.fillRect(0, 0, size, size * 0.12);
      if (paint.motif === 'crosshatch') {
        tileCtx.strokeStyle = paint.foreground;
        tileCtx.lineWidth = size * 0.1;
        tileCtx.beginPath();
        tileCtx.moveTo(0, size);
        tileCtx.lineTo(size, 0);
        tileCtx.stroke();
      }
    }
    const pattern = ctx.createPattern(tile, 'repeat');
    if (pattern && (paint.rotation || paint.offsetX || paint.offsetY)) {
      const rad = (paint.rotation * Math.PI) / 180;
      pattern.setTransform(
        new DOMMatrix([
          Math.cos(rad),
          Math.sin(rad),
          -Math.sin(rad),
          Math.cos(rad),
          paint.offsetX,
          paint.offsetY,
        ]),
      );
    }
    return pattern;
  }
  private drawCanvas2d(
    doc: VectorDocument,
    view: ViewTransform,
    dpr: number,
    blackDisplay: VectorBlackDisplay,
  ): void {
    const { canvas } = this;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#29292b';
    ctx.fillRect(0, 0, canvas.clientWidth, canvas.clientHeight);
    ctx.translate(view.offsetX, view.offsetY);
    ctx.scale(view.scale, view.scale);
    for (const board of doc.artboards) {
      if (doc.transparencyGrid.show) {
        const size = Math.max(4, doc.transparencyGrid.size);
        for (let y = board.y; y < board.y + board.height; y += size) {
          for (let x = board.x; x < board.x + board.width; x += size) {
            const checker =
              (Math.floor((x - board.x) / size) + Math.floor((y - board.y) / size)) % 2 === 0;
            ctx.fillStyle = checker ? doc.transparencyGrid.light : doc.transparencyGrid.dark;
            ctx.fillRect(
              x,
              y,
              Math.min(size, board.x + board.width - x),
              Math.min(size, board.y + board.height - y),
            );
          }
        }
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(board.x, board.y, board.width, board.height);
      }
    }
    const tracePolygons = (polygons: Vec[][]) => {
      ctx.beginPath();
      for (const polygon of polygons) {
        polygon.forEach((pt, i) => {
          if (i === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.closePath();
      }
    };
    const drawEvaluated = (evaluated: EvaluatedNode, alphaScale: number) => {
      const node = evaluated.node;
      if (node.kind === 'image') {
        // Placed image pixels (Canvas2D path); the WebGPU path uses the
        // panel DOM overlay for the same nodes.
        const src = node.src;
        if (src) {
          let img = this.imageCache.get(node.id);
          if (!img || img.dataset.src !== src) {
            img = new Image();
            img.dataset.src = src;
            img.src = src;
            this.imageCache.set(node.id, img);
          }
          if (img.complete && img.naturalWidth > 0) {
            const crop = node.crop ?? { top: 0, right: 0, bottom: 0, left: 0 };
            ctx.save();
            ctx.globalAlpha = node.appearance.opacity * alphaScale;
            ctx.drawImage(
              img,
              crop.left * img.naturalWidth,
              crop.top * img.naturalHeight,
              img.naturalWidth * (1 - crop.left - crop.right),
              img.naturalHeight * (1 - crop.top - crop.bottom),
              node.x,
              node.y,
              node.width,
              node.height,
            );
            ctx.restore();
          }
        } else {
          ctx.save();
          ctx.strokeStyle = '#e8590c';
          ctx.strokeRect(node.x, node.y, node.width, node.height);
          ctx.restore();
        }
        return;
      }
      const subpaths = nodeSubpaths(node);
      for (const item of [...node.appearance.items].reverse()) {
        if (!item.visible || item.paint.type === 'none') continue;
        const paint = this.canvasPaint(ctx, doc, node, item, blackDisplay);
        if (!paint) continue;
        ctx.save();
        if (evaluated.clipPolygons) {
          tracePolygons(evaluated.clipPolygons);
          ctx.clip('evenodd');
        }
        ctx.globalAlpha = node.appearance.opacity * item.opacity * alphaScale;
        ctx.globalCompositeOperation = COMPOSITE[item.blendMode];
        if (item.kind === 'fill') {
          ctx.beginPath();
          for (const sp of subpaths) {
            if (!sp.closed) continue;
            flattenSubpath(sp).forEach((pt, i) => {
              if (i === 0) ctx.moveTo(pt.x, pt.y);
              else ctx.lineTo(pt.x, pt.y);
            });
            ctx.closePath();
          }
          ctx.fillStyle = paint;
          ctx.fill(node.kind === 'path' && node.fillRule === 'evenodd' ? 'evenodd' : 'nonzero');
        }
        for (const sp of subpaths) {
          const pts = flattenSubpath(sp);
          if (item.kind === 'stroke' && item.stroke) {
            const style = item.stroke;
            if (
              style.align === 'center' &&
              style.arrowStart === 'none' &&
              style.arrowEnd === 'none' &&
              !style.widthPoints?.length
            ) {
              ctx.beginPath();
              pts.forEach((pt, i) => {
                if (i === 0) ctx.moveTo(pt.x, pt.y);
                else ctx.lineTo(pt.x, pt.y);
              });
              if (sp.closed) ctx.closePath();
              ctx.strokeStyle = paint;
              ctx.lineWidth = style.weight;
              ctx.lineCap = style.cap === 'projecting' ? 'square' : style.cap;
              ctx.lineJoin = style.join;
              ctx.miterLimit = style.miterLimit;
              ctx.setLineDash(style.dash);
              ctx.lineDashOffset = style.dashOffset;
              ctx.stroke();
              ctx.setLineDash([]);
            } else {
              ctx.fillStyle = paint;
              for (const polygon of strokePolygons(pts, sp.closed, style)) {
                ctx.beginPath();
                polygon.forEach((pt, i) => {
                  if (i === 0) ctx.moveTo(pt.x, pt.y);
                  else ctx.lineTo(pt.x, pt.y);
                });
                ctx.closePath();
                ctx.fill();
              }
            }
          }
        }
        ctx.restore();
      }
      if (node.kind === 'text' && !node.glyphSubpaths) {
        ctx.save();
        if (evaluated.clipPolygons) {
          tracePolygons(evaluated.clipPolygons);
          ctx.clip('evenodd');
        }
        ctx.globalAlpha = alphaScale;
        const fill = node.appearance.items.find((i) => i.kind === 'fill' && i.visible);
        ctx.fillStyle = displayColorForVectorBlack(
          (fill && paintBaseColor(fill.paint, doc.swatches)) || '#000',
          blackDisplay,
        );
        ctx.font = `${node.fontSize}px sans-serif`;
        ctx.fillText(node.text, node.x, node.y);
        ctx.restore();
      }
    };
    for (const evaluated of evaluateDocument(doc)) {
      if (!evaluated.maskShapes || evaluated.maskShapes.length === 0) {
        drawEvaluated(evaluated, 1);
        continue;
      }
      // Opacity mask: one pass per mask shape, clipped to it, alpha by
      // luminance; invert draws the complement; unclipped masks leave
      // artwork outside the mask shapes fully visible.
      if (evaluated.maskInvert) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(-100000, -100000, 200000, 200000);
        for (const shape of evaluated.maskShapes) {
          shape.points.forEach((pt, i) => {
            if (i === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          });
          ctx.closePath();
        }
        ctx.clip('evenodd');
        drawEvaluated(evaluated, 1);
        ctx.restore();
        for (const shape of evaluated.maskShapes) {
          ctx.save();
          tracePolygons([shape.points]);
          ctx.clip('evenodd');
          drawEvaluated(evaluated, Math.max(0, 1 - shape.luminance * shape.opacity));
          ctx.restore();
        }
      } else {
        if (!evaluated.maskClip) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(-100000, -100000, 200000, 200000);
          for (const shape of evaluated.maskShapes) {
            shape.points.forEach((pt, i) => {
              if (i === 0) ctx.moveTo(pt.x, pt.y);
              else ctx.lineTo(pt.x, pt.y);
            });
            ctx.closePath();
          }
          ctx.clip('evenodd');
          drawEvaluated(evaluated, 1);
          ctx.restore();
        }
        for (const shape of evaluated.maskShapes) {
          ctx.save();
          tracePolygons([shape.points]);
          ctx.clip('evenodd');
          drawEvaluated(evaluated, shape.luminance * shape.opacity);
          ctx.restore();
        }
      }
    }
  }
}
