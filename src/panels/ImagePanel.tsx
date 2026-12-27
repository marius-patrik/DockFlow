import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Brush, Eraser, Eye, EyeOff, Plus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ColorPicker } from '@/components/ColorPicker';
import { PanelEmpty, PanelLoading, SignInRequired } from '@/components/PanelStates';
import { Button } from '@/components/ui/button';
import { useSession } from '@/lib/auth-client';
import { useToolbarContributions } from '@/lib/toolbar';
import { type RouterOutputs, useTRPC } from '@/lib/trpc';

type Doc = RouterOutputs['image']['get'];
type Layer = Doc['layers'][number];
const TILE = 256;

/** WebGPU tile renderer: each layer bitmap is split into 256px tile
 * textures, drawn as quads over a checkerboard with per-layer opacity
 * and GPU blend state. Final architecture (no Canvas2D interim). */
async function renderWebGpu(
  canvas: HTMLCanvasElement,
  doc: Doc,
  preview: { x: number; y: number }[],
  brush: { size: number; color: string; erase: boolean },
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
    struct U { rect: vec4f, opacity: f32, checker: f32 };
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
        let c = (floor(v.uv.x * 32.0) + floor(v.uv.y * 32.0)) % 2.0;
        return vec4f(mix(vec3f(0.85), vec3f(0.65), c), 1.0);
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
  const scale = Math.min(canvas.width / doc.width, canvas.height / doc.height);
  const ox = (canvas.width - doc.width * scale) / 2,
    oy = (canvas.height - doc.height * scale) / 2;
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
      size: 32,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    const data = new Float32Array(8);
    data.set(rect);
    data[4] = opacity;
    data[5] = checker ? 1 : 0;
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
  for (const layer of doc.layers) {
    if (!layer.visible) continue;
    const blob = await (await fetch(`data:image/png;base64,${layer.pngBase64}`)).blob();
    const bitmap = await createImageBitmap(blob);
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

function download(name: string, base64: string, type: string) {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
const fileToBase64 = async (file: File) => {
  const buf = new Uint8Array(await file.arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 32768)
    s += String.fromCharCode(...buf.subarray(i, i + 32768));
  return btoa(s);
};

export function ImagePanel() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const [docId, setDocId] = useState<string | null>(null);
  const [activeLayer, setActiveLayer] = useState<string | null>(null);
  const [tool, setTool] = useState<'brush' | 'eraser'>('brush');
  const [size, setSize] = useState(24);
  const [hardness, setHardness] = useState(0.8);
  const [opacity, setOpacity] = useState(1);
  const [color, setColor] = useState('#000000');
  const [error, setError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const strokeRef = useRef<{ x: number; y: number }[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  const list = useQuery(trpc.image.list.queryOptions(undefined, { enabled: !!session }));
  const docQuery = useQuery(trpc.image.get.queryOptions({ id: docId ?? '' }, { enabled: !!docId }));
  const doc = docQuery.data;
  useEffect(() => {
    if (!docId && list.data?.[0]) setDocId(list.data[0].id);
  }, [list.data, docId]);
  useEffect(() => {
    if (doc && !doc.layers.some((l) => l.id === activeLayer)) {
      setActiveLayer(doc.layers[doc.layers.length - 1]?.id ?? null);
    }
  }, [doc, activeLayer]);

  const invalidate = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: trpc.image.list.queryKey() });
    if (docId)
      void queryClient.invalidateQueries({ queryKey: trpc.image.get.queryKey({ id: docId }) });
  }, [queryClient, trpc, docId]);
  const create = useMutation(
    trpc.image.create.mutationOptions({
      onSuccess: (d) => {
        setDocId(d.id);
        invalidate();
      },
    }),
  );
  const openPsd = useMutation(
    trpc.image.openPsd.mutationOptions({
      onSuccess: (d) => {
        setDocId(d.id);
        invalidate();
      },
    }),
  );
  const importImage = useMutation(
    trpc.image.importImage.mutationOptions({
      onSuccess: (d) => {
        setDocId(d.id);
        invalidate();
      },
    }),
  );
  const savePsd = useMutation(
    trpc.image.savePsd.mutationOptions({
      onSuccess: (d) => download(d.name, d.dataBase64, 'image/vnd.adobe.photoshop'),
    }),
  );
  const exportPng = useMutation(
    trpc.image.exportPng.mutationOptions({
      onSuccess: (d) => download(d.name, d.dataBase64, 'image/png'),
    }),
  );
  const addLayer = useMutation(trpc.image.addLayer.mutationOptions({ onSuccess: invalidate }));
  const updateLayer = useMutation(
    trpc.image.updateLayer.mutationOptions({ onSuccess: invalidate }),
  );
  const deleteLayer = useMutation(
    trpc.image.deleteLayer.mutationOptions({ onSuccess: invalidate }),
  );
  const moveLayer = useMutation(trpc.image.moveLayer.mutationOptions({ onSuccess: invalidate }));
  const brushStroke = useMutation(
    trpc.image.brushStroke.mutationOptions({ onSuccess: invalidate }),
  );

  useEffect(() => {
    if (!doc || !canvasRef.current) return;
    const canvas = canvasRef.current;
    canvas.width = canvas.clientWidth * devicePixelRatio;
    canvas.height = canvas.clientHeight * devicePixelRatio;
    renderWebGpu(canvas, doc, [], { size, color, erase: tool === 'eraser' }).catch((e: Error) =>
      setError(e.message),
    );
  }, [doc, size, color, tool]);

  const newDoc = useCallback(
    () => create.mutate({ name: 'Untitled', width: 1024, height: 768 }),
    [create],
  );
  useToolbarContributions('image', [
    { id: 'image.new', label: 'New image', onSelect: newDoc },
    { id: 'image.open', label: 'Open PSD/image…', onSelect: () => fileRef.current?.click() },
    {
      id: 'image.savePsd',
      label: 'Save PSD',
      disabled: !docId,
      onSelect: () => docId && savePsd.mutate({ id: docId }),
    },
    {
      id: 'image.exportPng',
      label: 'Export PNG',
      disabled: !docId,
      onSelect: () => docId && exportPng.mutate({ id: docId }),
    },
    {
      id: 'image.addLayer',
      label: 'New layer',
      disabled: !docId,
      onSelect: () => docId && addLayer.mutate({ id: docId }),
    },
  ]);

  if (!session) return <SignInRequired />;
  if (list.isLoading) return <PanelLoading label="Loading images…" />;
  const toDocCoords = (e: React.PointerEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const scale = Math.min(rect.width / doc!.width, rect.height / doc!.height);
    const ox = (rect.width - doc!.width * scale) / 2,
      oy = (rect.height - doc!.height * scale) / 2;
    return {
      x: (e.clientX - rect.left - ox) / scale,
      y: (e.clientY - rect.top - oy) / scale,
      scale,
      rect,
      ox,
      oy,
    };
  };
  const drawPreview = () => {
    const overlay = overlayRef.current;
    if (!overlay || !doc) return;
    overlay.width = overlay.clientWidth;
    overlay.height = overlay.clientHeight;
    const ctx = overlay.getContext('2d');
    if (!ctx) return;
    const scale = Math.min(overlay.width / doc.width, overlay.height / doc.height);
    const ox = (overlay.width - doc.width * scale) / 2,
      oy = (overlay.height - doc.height * scale) / 2;
    ctx.strokeStyle = tool === 'eraser' ? 'rgba(255,0,0,0.5)' : color;
    ctx.lineWidth = size * scale;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalAlpha = opacity * 0.8;
    ctx.beginPath();
    strokeRef.current.forEach((p, i) => {
      const x = ox + p.x * scale,
        y = oy + p.y * scale;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  };
  return (
    <div className="flex h-full min-h-0">
      <input
        ref={fileRef}
        type="file"
        accept=".psd,image/*"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const dataBase64 = await fileToBase64(file);
          if (/\.psd$/i.test(file.name)) openPsd.mutate({ name: file.name, dataBase64 });
          else importImage.mutate({ name: file.name, dataBase64 });
        }}
      />
      <div className="flex w-12 flex-col items-center gap-1 border-r p-1">
        <Button
          size="icon"
          variant={tool === 'brush' ? 'default' : 'ghost'}
          aria-label="Brush"
          onClick={() => setTool('brush')}
        >
          <Brush className="size-4" />
        </Button>
        <Button
          size="icon"
          variant={tool === 'eraser' ? 'default' : 'ghost'}
          aria-label="Eraser"
          onClick={() => setTool('eraser')}
        >
          <Eraser className="size-4" />
        </Button>
        <ColorPicker value={color} onChange={setColor} label="Foreground colour" />
      </div>
      <div className="relative min-w-0 flex-1">
        {!doc ? (
          <PanelEmpty
            icon={<Brush className="size-6" />}
            title="No image open"
            description="Create a new image or open a PSD / image file."
          >
            <div className="flex gap-2">
              <Button onClick={newDoc}>New image</Button>
              <Button variant="outline" onClick={() => fileRef.current?.click()}>
                Open…
              </Button>
            </div>
          </PanelEmpty>
        ) : (
          <>
            <canvas ref={canvasRef} className="absolute inset-0 size-full" />
            <canvas
              ref={overlayRef}
              className="absolute inset-0 size-full touch-none"
              onPointerDown={(e) => {
                if (!activeLayer) return;
                (e.target as HTMLElement).setPointerCapture(e.pointerId);
                strokeRef.current = [toDocCoords(e)];
                drawPreview();
              }}
              onPointerMove={(e) => {
                if (!strokeRef.current.length) return;
                strokeRef.current.push(toDocCoords(e));
                drawPreview();
              }}
              onPointerUp={() => {
                const points = strokeRef.current;
                strokeRef.current = [];
                const overlay = overlayRef.current;
                overlay?.getContext('2d')?.clearRect(0, 0, overlay.width, overlay.height);
                if (!docId || !activeLayer || !points.length) return;
                const n = parseInt(color.slice(1), 16);
                brushStroke.mutate({
                  id: docId,
                  layerId: activeLayer,
                  points,
                  size,
                  hardness,
                  color: { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 },
                  opacity,
                  erase: tool === 'eraser',
                });
              }}
            />
          </>
        )}
        {error && (
          <div className="absolute bottom-2 left-2 rounded bg-destructive px-2 py-1 text-xs text-white">
            {error}
          </div>
        )}
      </div>
      <div className="flex w-56 flex-col gap-2 border-l p-2 text-sm">
        <label>
          Size {size}px
          <input
            type="range"
            min={1}
            max={200}
            value={size}
            onChange={(e) => setSize(+e.target.value)}
            className="w-full"
          />
        </label>
        <label>
          Hardness
          <input
            type="range"
            min={0}
            max={100}
            value={hardness * 100}
            onChange={(e) => setHardness(+e.target.value / 100)}
            className="w-full"
          />
        </label>
        <label>
          Opacity
          <input
            type="range"
            min={1}
            max={100}
            value={opacity * 100}
            onChange={(e) => setOpacity(+e.target.value / 100)}
            className="w-full"
          />
        </label>
        <div className="flex items-center justify-between font-medium">
          Layers
          <Button
            size="icon"
            variant="ghost"
            aria-label="New layer"
            disabled={!docId}
            onClick={() => docId && addLayer.mutate({ id: docId })}
          >
            <Plus className="size-4" />
          </Button>
        </div>
        <div className="min-h-0 flex-1 overflow-auto">
          {[...(doc?.layers ?? [])].reverse().map((layer) => (
            <div
              key={layer.id}
              className={`flex items-center gap-1 rounded px-1 py-1 ${layer.id === activeLayer ? 'bg-accent' : ''}`}
            >
              <button
                type="button"
                aria-label="Toggle visibility"
                onClick={() =>
                  docId &&
                  updateLayer.mutate({ id: docId, layerId: layer.id, visible: !layer.visible })
                }
              >
                {layer.visible ? (
                  <Eye className="size-4" />
                ) : (
                  <EyeOff className="size-4 opacity-50" />
                )}
              </button>
              <button
                type="button"
                className="min-w-0 flex-1 truncate text-left"
                onClick={() => setActiveLayer(layer.id)}
              >
                {layer.name}
              </button>
              <select
                aria-label="Blend mode"
                value={layer.blendMode}
                className="bg-transparent text-xs"
                onChange={(e) =>
                  docId &&
                  updateLayer.mutate({
                    id: docId,
                    layerId: layer.id,
                    blendMode: e.target.value as Layer['blendMode'],
                  })
                }
              >
                {['normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten'].map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              <button
                type="button"
                aria-label="Move layer up"
                onClick={() =>
                  docId && moveLayer.mutate({ id: docId, layerId: layer.id, direction: 'up' })
                }
              >
                ↑
              </button>
              <button
                type="button"
                aria-label="Delete layer"
                onClick={() => docId && deleteLayer.mutate({ id: docId, layerId: layer.id })}
              >
                <Trash2 className="size-4" />
              </button>
            </div>
          ))}
        </div>
        {doc && (
          <div className="text-xs text-muted-foreground">
            {doc.name} · {doc.width}×{doc.height}
          </div>
        )}
        {(list.data?.length ?? 0) > 1 && (
          <select
            aria-label="Open document"
            value={docId ?? ''}
            onChange={(e) => setDocId(e.target.value)}
          >
            {list.data!.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        )}
      </div>
    </div>
  );
}
