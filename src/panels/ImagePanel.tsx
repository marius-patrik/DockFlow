import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bandage,
  Blend,
  Brush,
  Circle,
  Droplet,
  Eraser,
  Eye,
  EyeOff,
  Hand,
  Lasso,
  PaintBucket,
  Pipette,
  Plus,
  RectangleHorizontal,
  Stamp,
  Sun,
  Trash2,
  Waves,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ColorPicker } from '@/components/ColorPicker';
import { Tip } from '@/components/Tip';
import { AccessFormatsSection } from '@/components/image/AccessFormatsSection';
import { AdjustmentsVerifySection } from '@/components/image/AdjustmentsVerifySection';
import { AiSection } from '@/components/image/AiSection';
import { AnalysisSection } from '@/components/image/AnalysisSection';
import { AutomationSection } from '@/components/image/AutomationSection';
import { CollaborationSection } from '@/components/image/CollaborationSection';
import { ColourSection } from '@/components/image/ColourSection';
import { DetailSection } from '@/components/image/DetailSection';
import { EdgeStatesSection } from '@/components/image/EdgeStatesSection';
import { EngineSection } from '@/components/image/EngineSection';
import { ExportExtrasSection } from '@/components/image/ExportExtrasSection';
import { FilterGallerySection } from '@/components/image/FilterGallerySection';
import { FiltersVerifySection } from '@/components/image/FiltersVerifySection';
import { HistoryVerifySection } from '@/components/image/HistoryVerifySection';
import { GeneratorsSection } from '@/components/image/GeneratorsSection';
import { HistoryVerifySection } from '@/components/image/HistoryVerifySection';
import { ImportSection } from '@/components/image/ImportSection';
import { InteractiveSection } from '@/components/image/InteractiveSection';
import { LayersSection } from '@/components/image/LayersSection';
import { MetadataSection } from '@/components/image/MetadataSection';
import { OptionsSection } from '@/components/image/OptionsSection';
import { PaintingVerifySection } from '@/components/image/PaintingVerifySection';
import { PrepressSection } from '@/components/image/PrepressSection';
import { PresetsSection } from '@/components/image/PresetsSection';
import { RawPanelsSection } from '@/components/image/RawPanelsSection';
import { RawSection } from '@/components/image/RawSection';
import { RetouchVerifySection } from '@/components/image/RetouchVerifySection';
import { ScriptingSection } from '@/components/image/ScriptingSection';
import { SelectionSection } from '@/components/image/SelectionSection';
import { TimelineSection } from '@/components/image/TimelineSection';
import { ToolInventorySection } from '@/components/image/ToolInventorySection';
import { TransformSection } from '@/components/image/TransformSection';
import { TypeShapeSection } from '@/components/image/TypeShapeSection';
import { TypeShapeVerifySection } from '@/components/image/TypeShapeVerifySection';
import { VerificationSection } from '@/components/image/VerificationSection';
import { WorkspaceSection } from '@/components/image/WorkspaceSection';
import { NumericInput } from '@/components/NumericInput';
import { PanelEmpty, PanelLoading, SignInRequired } from '@/components/PanelStates';
import { Button } from '@/components/ui/button';
import i18n from '@/i18n';
import { useSession } from '@/lib/auth-client';
import { FILTER_CATALOGUE } from '@/lib/image-filter-catalogue';
import {
  imageCanvasCursor,
  imageChecker,
  imageClampPan,
  imageShowTooltips,
  imageUiFontScale,
  imageWheelZooms,
  imageZoomFactor,
  resolveImageCanvasColour,
} from '@/lib/image-workspace';
import { formatPercentPoints } from '@/lib/number-format/format-percent-points';
import { useToolbarContributions } from '@/lib/toolbar';
import { type RouterOutputs, useTRPC } from '@/lib/trpc';

type Doc = RouterOutputs['image']['get'];
type Layer = Doc['layers'][number];
const LAYER_BLEND_MODES = [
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
type LayerBlendMode = (typeof LAYER_BLEND_MODES)[number];
const TILE = 256;

/** WebGPU tile renderer: each layer bitmap is split into 256px tile
 * textures, drawn as quads over a checkerboard with per-layer opacity
 * and GPU blend state. Final architecture (no Canvas2D interim). */
async function renderWebGpu(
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

const hexToRgb = (hex: string) => {
  const n = parseInt(hex.slice(1, 7), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
};

export function ImagePanel() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const [docId, setDocId] = useState<string | null>(null);
  const [activeLayer, setActiveLayer] = useState<string | null>(null);
  type Tool =
    | 'brush'
    | 'eraser'
    | 'eyedropper'
    | 'gradient'
    | 'fill'
    | 'rect'
    | 'ellipse'
    | 'lasso'
    | 'hand'
    | 'clone'
    | 'heal'
    | 'spot-heal'
    | 'blur-tool'
    | 'sharpen-tool'
    | 'smudge'
    | 'dodge'
    | 'burn'
    | 'sponge'
    | 'liquify'
    | 'patch';
  const [tool, setTool] = useState<Tool>('brush');
  const [bgColor, setBgColor] = useState('#ffffff');
  const [view, setView] = useState({ zoom: 1, panX: 0, panY: 0 });
  const [editTarget, setEditTarget] = useState<'layer' | 'mask'>('layer');
  const [gradientStyle, setGradientStyle] = useState<'linear' | 'radial'>('linear');
  const [feather, setFeather] = useState(0);
  const [strength, setStrength] = useState(0.8);
  const [cloneSource, setCloneSource] = useState<{ x: number; y: number } | null>(null);
  const [dodgeRange, setDodgeRange] = useState<'shadows' | 'midtones' | 'highlights'>('midtones');
  const [filterForm, setFilterForm] = useState({
    filter: 'gaussian-blur' as string,
    radius: 4,
    amount: 1,
    asSmartFilter: false,
  });
  const [newDocForm, setNewDocForm] = useState({
    name: 'Untitled',
    width: 1024,
    height: 768,
    background: 'white' as 'white' | 'black' | 'transparent' | 'color',
    resolution: 72,
  });
  const [resizeForm, setResizeForm] = useState({ width: 1024, height: 768 });
  const [exportForm, setExportForm] = useState({
    format: 'png' as 'png' | 'jpeg' | 'webp' | 'tiff' | 'gif' | 'avif',
    quality: 90,
    scale: 1,
  });
  const [adj, setAdj] = useState({ brightness: 0, contrast: 0, saturation: 0, hue: 0 });
  const dragRef = useRef<{
    start: { x: number; y: number };
    points: { x: number; y: number }[];
    panStart?: { x: number; y: number; panX: number; panY: number };
  } | null>(null);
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
  const composite = useQuery(
    trpc.image.composite.queryOptions({ id: docId ?? '' }, { enabled: !!docId, staleTime: 0 }),
  );
  const collab = useQuery(
    trpc.image.collaborationState.queryOptions({ id: docId ?? '' }, { enabled: !!docId }),
  );
  // Preferences (WorkspaceSection catalogue) applied to the canvas:
  // interface.canvasColour surround, tools.zoomWithScrollWheel.
  const workspaceState = useQuery(
    trpc.image.workspaceState.queryOptions(undefined, { enabled: !!session }),
  );
  const imagePrefs = workspaceState.data?.state.preferences;
  useEffect(() => {
    if (!docId && list.data?.[0]) setDocId(list.data[0].id);
  }, [list.data, docId]);
  // Resize fields follow the document size (phase 44: state, not DOM).
  const docWidth = doc?.width;
  const docHeight = doc?.height;
  useEffect(() => {
    if (docWidth && docHeight) setResizeForm({ width: docWidth, height: docHeight });
  }, [docWidth, docHeight]);
  useEffect(() => {
    if (doc && !doc.layers.some((l) => l.id === activeLayer)) {
      setActiveLayer(doc.layers[doc.layers.length - 1]?.id ?? null);
    }
  }, [doc, activeLayer]);

  const invalidate = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: trpc.image.list.queryKey() });
    if (docId) {
      void queryClient.invalidateQueries({ queryKey: trpc.image.get.queryKey({ id: docId }) });
      void queryClient.invalidateQueries({
        queryKey: trpc.image.composite.queryKey({ id: docId }),
      });
    }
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
  const onDone = { onSuccess: invalidate };
  const duplicateLayer = useMutation(trpc.image.duplicateLayer.mutationOptions(onDone));
  const mergeDown = useMutation(trpc.image.mergeDown.mutationOptions(onDone));
  const flatten = useMutation(trpc.image.flatten.mutationOptions(onDone));
  const fill = useMutation(trpc.image.fill.mutationOptions(onDone));
  const gradient = useMutation(trpc.image.gradient.mutationOptions(onDone));
  const setSelection = useMutation(trpc.image.setSelection.mutationOptions(onDone));
  const invertSelection = useMutation(trpc.image.invertSelection.mutationOptions(onDone));
  const addMask = useMutation(trpc.image.addMask.mutationOptions(onDone));
  const applyMask = useMutation(trpc.image.applyMask.mutationOptions(onDone));
  const deleteMask = useMutation(trpc.image.deleteMask.mutationOptions(onDone));
  const invertMask = useMutation(trpc.image.invertMask.mutationOptions(onDone));
  const crop = useMutation(trpc.image.crop.mutationOptions(onDone));
  const resizeImage = useMutation(trpc.image.resizeImage.mutationOptions(onDone));
  const resizeCanvas = useMutation(trpc.image.resizeCanvas.mutationOptions(onDone));
  const rotate = useMutation(trpc.image.rotate.mutationOptions(onDone));
  const trim = useMutation(trpc.image.trim.mutationOptions(onDone));
  const adjust = useMutation(trpc.image.adjust.mutationOptions(onDone));
  const undo = useMutation(trpc.image.undo.mutationOptions(onDone));
  const redo = useMutation(trpc.image.redo.mutationOptions(onDone));
  const addAdjustmentLayer = useMutation(trpc.image.addAdjustmentLayer.mutationOptions(onDone));
  const addFillLayer = useMutation(trpc.image.addFillLayer.mutationOptions(onDone));
  const setLayerStyle = useMutation(trpc.image.setLayerStyle.mutationOptions(onDone));
  const transformLayerMut = useMutation(trpc.image.transformLayer.mutationOptions(onDone));
  const convertSmart = useMutation(trpc.image.convertToSmartObject.mutationOptions(onDone));
  const rasterize = useMutation(trpc.image.rasterizeLayer.mutationOptions(onDone));
  const stampVisible = useMutation(trpc.image.stampVisible.mutationOptions(onDone));
  const retouchStroke = useMutation(trpc.image.retouchStroke.mutationOptions(onDone));
  const applyFilter = useMutation(trpc.image.applyFilter.mutationOptions(onDone));
  const updateSmartFilter = useMutation(trpc.image.updateSmartFilter.mutationOptions(onDone));
  const deleteSmartFilter = useMutation(trpc.image.deleteSmartFilter.mutationOptions(onDone));
  const contentAwareFill = useMutation(trpc.image.contentAwareFill.mutationOptions(onDone));
  const patch = useMutation(trpc.image.patch.mutationOptions(onDone));
  const createComp = useMutation(trpc.image.createComp.mutationOptions(onDone));
  const applyComp = useMutation(trpc.image.applyComp.mutationOptions(onDone));
  const exportImage = useMutation(
    trpc.image.exportImage.mutationOptions({
      onSuccess: (d) => download(d.name, d.dataBase64, 'application/octet-stream'),
    }),
  );
  const convertMode = useMutation(trpc.image.convertMode.mutationOptions(onDone));
  const assignProfile = useMutation(trpc.image.assignProfile.mutationOptions(onDone));
  const convertProfile = useMutation(trpc.image.convertProfile.mutationOptions(onDone));
  const setProof = useMutation(trpc.image.setProof.mutationOptions(onDone));
  const [colorForm, setColorForm] = useState({
    mode: 'cmyk' as 'rgb' | 'grayscale' | 'cmyk' | 'lab' | 'indexed' | 'duotone' | 'bitmap',
    profile: 'adobe-rgb' as 'srgb' | 'adobe-rgb' | 'prophoto' | 'display-p3',
    colors: 256,
  });
  const [proofInfo, setProofInfo] = useState<string | null>(null);
  const proofPreview = useMutation(
    trpc.image.proofPreview.mutationOptions({
      onSuccess: (d) =>
        setProofInfo(
          `Out of gamut ${formatPercentPoints(d.outOfGamutPct, i18n.language)} · max ink ${formatPercentPoints(d.maxInkPct, i18n.language, 0)} · mean ink ${formatPercentPoints(d.meanInkPct, i18n.language, 0)}`,
        ),
    }),
  );
  const histogramMut = useMutation(
    trpc.image.histogram.mutationOptions({
      onSuccess: (d) =>
        setProofInfo(
          `Mean ${d.mean.toFixed(0)} · median ${d.median} · σ ${d.stddev.toFixed(0)} · clipped shadows ${formatPercentPoints(d.clippedShadowPct, i18n.language)} / highlights ${formatPercentPoints(d.clippedHighlightPct, i18n.language)}`,
        ),
    }),
  );
  const saveForWeb = useMutation(
    trpc.image.saveForWeb.mutationOptions({
      onSuccess: (d) => {
        download(d.name, d.dataBase64, 'application/octet-stream');
        setProofInfo(`Saved for web: ${(d.bytes / 1024).toFixed(1)} kB at ${d.width}×${d.height}`);
      },
    }),
  );
  const exportPdf = useMutation(
    trpc.image.exportPdf.mutationOptions({
      onSuccess: (d) => download(d.name, d.dataBase64, 'application/pdf'),
    }),
  );

  useEffect(() => {
    if (!doc || !canvasRef.current) return;
    const canvas = canvasRef.current;
    canvas.width = canvas.clientWidth * devicePixelRatio;
    canvas.height = canvas.clientHeight * devicePixelRatio;
    renderWebGpu(
      canvas,
      doc,
      [],
      { size, color, erase: tool === 'eraser' },
      view,
      composite.data?.dataBase64,
      imageChecker(imagePrefs),
    ).catch((e: Error) => setError(e.message));
  }, [doc, size, color, tool, view, composite.data, imagePrefs]);

  const newDoc = useCallback(
    () =>
      create.mutate({
        ...newDocForm,
        backgroundColor: hexToRgb(color),
      }),
    [create, newDocForm, color],
  );
  useToolbarContributions('image', {
    actions: [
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
        id: 'edit.undo',
        label: 'Undo',
        shortcut: 'mod+z',
        disabled: !docId,
        onSelect: () => docId && undo.mutate({ id: docId }),
      },
      {
        id: 'edit.redo',
        label: 'Redo',
        shortcut: 'mod+shift+z',
        disabled: !docId,
        onSelect: () => docId && redo.mutate({ id: docId }),
      },
      {
        id: 'image.selectAll',
        label: 'Select all',
        disabled: !doc,
        onSelect: () =>
          docId &&
          doc &&
          setSelection.mutate({
            id: docId,
            selection: { kind: 'rect', x: 0, y: 0, width: doc.width, height: doc.height },
          }),
      },
      {
        id: 'image.deselect',
        label: 'Deselect',
        disabled: !docId,
        onSelect: () => docId && setSelection.mutate({ id: docId, selection: null }),
      },
      {
        id: 'image.invertSelection',
        label: 'Invert selection',
        disabled: !docId,
        onSelect: () => docId && invertSelection.mutate({ id: docId }),
      },
      {
        id: 'image.flatten',
        label: 'Flatten image',
        disabled: !docId,
        onSelect: () => docId && flatten.mutate({ id: docId }),
      },
      {
        id: 'image.trim',
        label: 'Trim transparent',
        disabled: !docId,
        onSelect: () => docId && trim.mutate({ id: docId }),
      },
      {
        id: 'image.addLayer',
        label: 'New layer',
        disabled: !docId,
        onSelect: () => docId && addLayer.mutate({ id: docId }),
      },
    ],
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input,textarea,select,[contenteditable]')) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (docId) (e.shiftKey ? redo : undo).mutate({ id: docId });
      } else if (mod && e.key.toLowerCase() === 'a' && doc && docId) {
        e.preventDefault();
        setSelection.mutate({
          id: docId,
          selection: { kind: 'rect', x: 0, y: 0, width: doc.width, height: doc.height },
        });
      } else if (mod && e.key.toLowerCase() === 'd' && docId) {
        e.preventDefault();
        setSelection.mutate({ id: docId, selection: null });
      } else if (!mod) {
        const tools: Record<string, Tool> = {
          b: 'brush',
          e: 'eraser',
          i: 'eyedropper',
          g: 'gradient',
          s: 'clone',
          j: 'spot-heal',
          o: 'dodge',
          m: 'rect',
          l: 'lasso',
          h: 'hand',
        };
        const t = tools[e.key.toLowerCase()];
        if (t) setTool(t);
        else if (e.key.toLowerCase() === 'x') {
          setColor(bgColor);
          setBgColor(color);
        } else if (e.key.toLowerCase() === 'd') {
          setColor('#000000');
          setBgColor('#ffffff');
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [doc, docId, color, bgColor, undo, redo, setSelection]);
  const toDocCoords = (e: React.PointerEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const scale = Math.min(rect.width / doc!.width, rect.height / doc!.height) * view.zoom;
    const ox = (rect.width - doc!.width * scale) / 2 + view.panX,
      oy = (rect.height - doc!.height * scale) / 2 + view.panY;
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
    const scale = Math.min(overlay.width / doc.width, overlay.height / doc.height) * view.zoom;
    const ox = (overlay.width - doc.width * scale) / 2 + view.panX,
      oy = (overlay.height - doc.height * scale) / 2 + view.panY;
    const px = (x: number) => ox + x * scale;
    const py = (y: number) => oy + y * scale;
    // selection marching ants (dashed)
    const sel = doc.selection;
    if (sel) {
      ctx.save();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      if (sel.kind === 'rect')
        ctx.rect(px(sel.x), py(sel.y), sel.width * scale, sel.height * scale);
      else if (sel.kind === 'ellipse')
        ctx.ellipse(
          px(sel.x + sel.width / 2),
          py(sel.y + sel.height / 2),
          (sel.width / 2) * scale,
          (sel.height / 2) * scale,
          0,
          0,
          Math.PI * 2,
        );
      else if (sel.points?.length) {
        sel.points.forEach((pt, i) => {
          if (i === 0) ctx.moveTo(px(pt.x), py(pt.y));
          else ctx.lineTo(px(pt.x), py(pt.y));
        });
        ctx.closePath();
      }
      ctx.stroke();
      ctx.strokeStyle = '#000';
      ctx.lineDashOffset = 4;
      ctx.stroke();
      ctx.restore();
    }
    // unresolved comment pins (slice 13 collaboration)
    for (const pin of collab.data?.state.comments ?? []) {
      if (pin.resolved) continue;
      ctx.save();
      ctx.fillStyle = '#f59e0b';
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px(pin.x * doc.width), py(pin.y * doc.height), 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    const drag = dragRef.current;
    if (
      drag &&
      (tool === 'rect' || tool === 'ellipse' || tool === 'lasso' || tool === 'gradient')
    ) {
      ctx.save();
      ctx.strokeStyle = tool === 'gradient' ? color : '#4da3ff';
      ctx.lineWidth = tool === 'gradient' ? 2 : 1;
      ctx.setLineDash(tool === 'gradient' ? [] : [4, 4]);
      ctx.beginPath();
      const a = drag.start;
      const b = drag.points[drag.points.length - 1] ?? a;
      if (tool === 'rect')
        ctx.rect(
          px(Math.min(a.x, b.x)),
          py(Math.min(a.y, b.y)),
          Math.abs(b.x - a.x) * scale,
          Math.abs(b.y - a.y) * scale,
        );
      else if (tool === 'ellipse')
        ctx.ellipse(
          px((a.x + b.x) / 2),
          py((a.y + b.y) / 2),
          (Math.abs(b.x - a.x) / 2) * scale,
          (Math.abs(b.y - a.y) / 2) * scale,
          0,
          0,
          Math.PI * 2,
        );
      else {
        drag.points.forEach((pt, i) => {
          if (i === 0) ctx.moveTo(px(pt.x), py(pt.y));
          else ctx.lineTo(px(pt.x), py(pt.y));
        });
        if (tool === 'lasso') ctx.closePath();
      }
      ctx.stroke();
      ctx.restore();
      return;
    }
    if (!strokeRef.current.length) return;
    ctx.strokeStyle = tool === 'eraser' ? 'rgba(255,0,0,0.5)' : color;
    ctx.lineWidth = size * scale;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalAlpha = opacity * 0.8;
    ctx.beginPath();
    strokeRef.current.forEach((pt, i) => {
      if (i === 0) ctx.moveTo(px(pt.x), py(pt.y));
      else ctx.lineTo(px(pt.x), py(pt.y));
    });
    ctx.stroke();
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: redraw overlay when doc/view change
  useEffect(() => {
    drawPreview();
  }, [doc, view, collab.data]);
  if (!session) return <SignInRequired />;
  if (list.isLoading) return <PanelLoading label="Loading images…" />;
  return (
    <div
      className="flex h-full min-h-0"
      style={{ fontSize: `${imageUiFontScale(imagePrefs)}rem` }}
    >
    <div className="flex h-full min-h-0" style={{ fontSize: `${imageUiFontScale(imagePrefs)}rem` }}>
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
      <div className="flex w-12 flex-col items-center gap-1 overflow-y-auto border-r p-1">
        {(
          [
            ['brush', Brush, 'Brush (B)'],
            ['eraser', Eraser, 'Eraser (E)'],
            ['eyedropper', Pipette, 'Eyedropper (I), Alt = background'],
            ['gradient', Blend, 'Gradient (G)'],
            ['fill', PaintBucket, 'Fill'],
            ['rect', RectangleHorizontal, 'Rectangular marquee (M)'],
            ['ellipse', Circle, 'Elliptical marquee'],
            ['lasso', Lasso, 'Lasso (L)'],
            ['clone', Stamp, 'Clone stamp (S), Alt-click sets source'],
            ['heal', Bandage, 'Healing brush, Alt-click sets source'],
            ['spot-heal', Bandage, 'Spot healing brush (J)'],
            ['blur-tool', Droplet, 'Blur tool'],
            ['sharpen-tool', Droplet, 'Sharpen tool'],
            ['smudge', Waves, 'Smudge tool'],
            ['dodge', Sun, 'Dodge (O)'],
            ['burn', Sun, 'Burn'],
            ['sponge', Droplet, 'Sponge (desaturate; Alt = saturate)'],
            ['liquify', Waves, 'Liquify forward warp'],
            ['patch', Bandage, 'Patch: drag from selection to source'],
            ['hand', Hand, 'Hand / pan (H)'],
          ] as const
        ).map(([id, Icon, label]) => (
          <Tip key={id} content={imageShowTooltips(imagePrefs) ? label : null} side="right">
            <Button
              size="icon"
              variant={tool === id ? 'default' : 'ghost'}
              aria-label={label}
              onClick={() => setTool(id)}
            >
              <Icon className="size-4" />
            </Button>
          </Tip>
        ))}
        <ColorPicker value={color} onChange={setColor} label="Foreground colour" />
        <ColorPicker value={bgColor} onChange={setBgColor} label="Background colour" />
        <button
          type="button"
          className="text-xs text-muted-foreground"
          aria-label="Swap foreground and background (X)"
          onClick={() => {
            setColor(bgColor);
            setBgColor(color);
          }}
        >
          ⇄
        </button>
        <div className="mt-1 flex flex-wrap justify-center gap-0.5">
          {[
            '#000000',
            '#ffffff',
            '#ff0000',
            '#ff8000',
            '#ffff00',
            '#00c000',
            '#0080ff',
            '#8000ff',
          ].map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`Swatch ${c}`}
              className="size-3.5 rounded-sm border"
              style={{ background: c }}
              onClick={() => setColor(c)}
            />
          ))}
        </div>
      </div>
      <div
        className="relative min-w-0 flex-1"
        style={{ background: resolveImageCanvasColour(imagePrefs) }}
      >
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
              style={{ cursor: imageCanvasCursor(imagePrefs, tool) }}
              onWheel={(e) => {
                if (imageWheelZooms(imagePrefs, e)) {
                  e.preventDefault();
                  setView((v) => ({
                    ...v,
                    zoom: Math.max(0.05, Math.min(32, v.zoom * imageZoomFactor(imagePrefs, e.deltaY))),
                    zoom: Math.max(
                      0.05,
                      Math.min(32, v.zoom * imageZoomFactor(imagePrefs, e.deltaY)),
                    ),
                  }));
                }
              }}
              onPointerDown={async (e) => {
                if (!doc || !docId) return;
                (e.target as HTMLElement).setPointerCapture(e.pointerId);
                const pt = toDocCoords(e);
                if (tool === 'hand') {
                  dragRef.current = {
                    start: pt,
                    points: [pt],
                    panStart: { x: e.clientX, y: e.clientY, panX: view.panX, panY: view.panY },
                  };
                  return;
                }
                if (tool === 'eyedropper') {
                  const sampled = await queryClient.fetchQuery(
                    trpc.image.sampleColor.queryOptions({ id: docId, x: pt.x, y: pt.y, size: 3 }),
                  );
                  if (e.altKey) setBgColor(sampled.hex);
                  else setColor(sampled.hex);
                  return;
                }
                if (tool === 'fill') {
                  if (activeLayer)
                    fill.mutate({
                      id: docId,
                      layerId: activeLayer,
                      color: hexToRgb(color),
                      opacity,
                    });
                  return;
                }
                if (
                  tool === 'rect' ||
                  tool === 'ellipse' ||
                  tool === 'lasso' ||
                  tool === 'gradient'
                ) {
                  dragRef.current = { start: pt, points: [pt] };
                  return;
                }
                if ((tool === 'clone' || tool === 'heal') && e.altKey) {
                  setCloneSource({ x: pt.x, y: pt.y });
                  return;
                }
                if (tool === 'patch') {
                  dragRef.current = { start: pt, points: [pt] };
                  return;
                }
                if (!activeLayer) return;
                strokeRef.current = [pt];
                drawPreview();
              }}
              onPointerMove={(e) => {
                const pt = doc ? toDocCoords(e) : null;
                if (dragRef.current?.panStart) {
                  const p0 = dragRef.current.panStart;
                  setView((v) => ({
                    ...v,
                    ...imageClampPan(
                      imagePrefs,
                      { panX: p0.panX + e.clientX - p0.x, panY: p0.panY + e.clientY - p0.y },
                      Math.max(e.currentTarget.clientWidth, e.currentTarget.clientHeight) / 2,
                    ),
                  }));
                  return;
                }
                if (dragRef.current && pt) {
                  dragRef.current.points.push(pt);
                  drawPreview();
                  return;
                }
                if (!strokeRef.current.length || !pt) return;
                strokeRef.current.push(pt);
                drawPreview();
              }}
              onPointerUp={() => {
                const drag = dragRef.current;
                dragRef.current = null;
                if (drag && docId && doc) {
                  const a = drag.start;
                  const b = drag.points[drag.points.length - 1] ?? a;
                  if (tool === 'gradient' && activeLayer) {
                    gradient.mutate({
                      id: docId,
                      layerId: activeLayer,
                      from: a,
                      to: b,
                      colorA: hexToRgb(color),
                      colorB: hexToRgb(bgColor),
                      style: gradientStyle,
                      opacity,
                    });
                  } else if (tool === 'rect' || tool === 'ellipse') {
                    setSelection.mutate({
                      id: docId,
                      selection: {
                        kind: tool,
                        x: Math.min(a.x, b.x),
                        y: Math.min(a.y, b.y),
                        width: Math.abs(b.x - a.x),
                        height: Math.abs(b.y - a.y),
                        feather,
                      },
                    });
                  } else if (tool === 'patch' && activeLayer) {
                    patch.mutate({
                      id: docId,
                      layerId: activeLayer,
                      offset: { x: b.x - a.x, y: b.y - a.y },
                    });
                  } else if (tool === 'lasso' && drag.points.length > 2) {
                    const xs = drag.points.map((pt) => pt.x);
                    const ys = drag.points.map((pt) => pt.y);
                    setSelection.mutate({
                      id: docId,
                      selection: {
                        kind: 'polygon',
                        x: Math.min(...xs),
                        y: Math.min(...ys),
                        width: Math.max(...xs) - Math.min(...xs),
                        height: Math.max(...ys) - Math.min(...ys),
                        points: drag.points,
                        feather,
                      },
                    });
                  }
                  drawPreview();
                  return;
                }
                const points = strokeRef.current;
                strokeRef.current = [];
                drawPreview();
                if (!docId || !activeLayer || !points.length) return;
                const retouchTools: Record<string, string> = {
                  clone: 'clone',
                  heal: 'heal',
                  'spot-heal': 'spot-heal',
                  'blur-tool': 'blur',
                  'sharpen-tool': 'sharpen',
                  smudge: 'smudge',
                  dodge: 'dodge',
                  burn: 'burn',
                  sponge: 'sponge-desaturate',
                  liquify: 'liquify-forward',
                };
                if (retouchTools[tool]) {
                  retouchStroke.mutate({
                    id: docId,
                    layerId: activeLayer,
                    tool: retouchTools[tool] as never,
                    points,
                    size,
                    hardness,
                    strength,
                    source: cloneSource ?? undefined,
                    range: dodgeRange,
                  });
                  return;
                }
                brushStroke.mutate({
                  id: docId,
                  layerId: activeLayer,
                  points,
                  size,
                  hardness,
                  color: hexToRgb(color),
                  opacity,
                  erase: tool === 'eraser',
                  target: editTarget,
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
      <div className="flex w-60 flex-col gap-2 overflow-y-auto border-l p-2 text-sm">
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
        <details>
          <summary className="cursor-pointer font-medium">New document</summary>
          <div className="mt-1 flex flex-col gap-1">
            <select
              aria-label="Preset"
              className="bg-transparent"
              onChange={(e) => {
                const presets: Record<string, [number, number, number]> = {
                  photo: [3000, 2000, 300],
                  web: [1920, 1080, 72],
                  mobile: [1170, 2532, 72],
                  a4: [2480, 3508, 300],
                  square: [2048, 2048, 72],
                };
                const preset = presets[e.target.value];
                if (preset)
                  setNewDocForm((f) => ({
                    ...f,
                    width: preset[0],
                    height: preset[1],
                    resolution: preset[2],
                  }));
              }}
            >
              <option value="">Custom</option>
              <option value="photo">Photo 3000×2000</option>
              <option value="web">Web 1920×1080</option>
              <option value="mobile">Mobile 1170×2532</option>
              <option value="a4">A4 300ppi</option>
              <option value="square">Square 2048</option>
            </select>
            <div className="flex gap-1">
              <NumericInput
                id="image-new-doc-width"
                aria-label="Width"
                className="h-7 w-full px-1 text-xs"
                value={newDocForm.width}
                min={1}
                step={1}
                onChange={(width) => setNewDocForm((f) => ({ ...f, width }))}
              />
              <NumericInput
                id="image-new-doc-height"
                aria-label="Height"
                className="h-7 w-full px-1 text-xs"
                value={newDocForm.height}
                min={1}
                step={1}
                onChange={(height) => setNewDocForm((f) => ({ ...f, height }))}
              />
              <NumericInput
                id="image-new-doc-resolution"
                aria-label="Resolution ppi"
                className="h-7 w-full px-1 text-xs"
                value={newDocForm.resolution}
                min={1}
                step={1}
                onChange={(resolution) => setNewDocForm((f) => ({ ...f, resolution }))}
              />
            </div>
            <select
              aria-label="Background"
              className="bg-transparent"
              value={newDocForm.background}
              onChange={(e) =>
                setNewDocForm((f) => ({ ...f, background: e.target.value as typeof f.background }))
              }
            >
              <option value="white">White</option>
              <option value="black">Black</option>
              <option value="transparent">Transparent</option>
              <option value="color">Foreground colour</option>
            </select>
            <Button size="sm" onClick={newDoc}>
              Create
            </Button>
          </div>
        </details>
        <div className="flex items-center gap-1">
          <span className="text-xs text-muted-foreground">Zoom {Math.round(view.zoom * 100)}%</span>
          <Button size="sm" variant="ghost" onClick={() => setView({ zoom: 1, panX: 0, panY: 0 })}>
            Fit
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setView((v) => ({ ...v, zoom: v.zoom * 1.25 }))}
          >
            +
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setView((v) => ({ ...v, zoom: Math.max(0.05, v.zoom / 1.25) }))}
          >
            −
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={!docId}
            onClick={() => docId && undo.mutate({ id: docId })}
          >
            Undo
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={!docId}
            onClick={() => docId && redo.mutate({ id: docId })}
          >
            Redo
          </Button>
        </div>
        <label>
          Gradient
          <select
            aria-label="Gradient style"
            className="ml-1 bg-transparent"
            value={gradientStyle}
            onChange={(e) => setGradientStyle(e.target.value as 'linear' | 'radial')}
          >
            <option value="linear">Linear</option>
            <option value="radial">Radial</option>
          </select>
        </label>
        <label>
          Selection feather {feather}px
          <input
            type="range"
            min={0}
            max={100}
            value={feather}
            onChange={(e) => setFeather(+e.target.value)}
            className="w-full"
          />
        </label>
        {doc && (
          <details>
            <summary className="cursor-pointer font-medium">Image / canvas</summary>
            <div className="mt-1 flex flex-col gap-1">
              <div className="flex flex-wrap gap-1">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => docId && rotate.mutate({ id: docId, op: 'ccw' })}
                >
                  ⟲ 90°
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => docId && rotate.mutate({ id: docId, op: 'cw' })}
                >
                  ⟳ 90°
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => docId && rotate.mutate({ id: docId, op: '180' })}
                >
                  180°
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => docId && rotate.mutate({ id: docId, op: 'flipH' })}
                >
                  Flip H
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => docId && rotate.mutate({ id: docId, op: 'flipV' })}
                >
                  Flip V
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => docId && trim.mutate({ id: docId })}
                >
                  Trim
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!doc.selection}
                  onClick={() =>
                    docId &&
                    doc.selection &&
                    crop.mutate({
                      id: docId,
                      x: doc.selection.x,
                      y: doc.selection.y,
                      width: doc.selection.width,
                      height: doc.selection.height,
                    })
                  }
                >
                  Crop to selection
                </Button>
              </div>
              <div className="flex gap-1">
                <NumericInput
                  id="image-resize-w"
                  aria-label="Image width"
                  className="h-7 w-full px-1 text-xs"
                  value={resizeForm.width}
                  min={1}
                  step={1}
                  onChange={(width) => setResizeForm((f) => ({ ...f, width }))}
                />
                <NumericInput
                  id="image-resize-h"
                  aria-label="Image height"
                  className="h-7 w-full px-1 text-xs"
                  value={resizeForm.height}
                  min={1}
                  step={1}
                  onChange={(height) => setResizeForm((f) => ({ ...f, height }))}
                />
              </div>
              <div className="flex gap-1">
                <Button
                  size="sm"
                  variant="outline"
                  className="flex-1"
                  onClick={() => {
                    if (docId)
                      resizeImage.mutate({
                        id: docId,
                        width: resizeForm.width,
                        height: resizeForm.height,
                      });
                  }}
                >
                  Resize image
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="flex-1"
                  onClick={() => {
                    if (docId)
                      resizeCanvas.mutate({
                        id: docId,
                        width: resizeForm.width,
                        height: resizeForm.height,
                        anchor: 'center',
                      });
                  }}
                >
                  Resize canvas
                </Button>
              </div>
            </div>
          </details>
        )}
        {doc && activeLayer && (
          <details>
            <summary className="cursor-pointer font-medium">Adjustments</summary>
            <div className="mt-1 flex flex-col gap-1">
              {(['brightness', 'contrast', 'saturation'] as const).map((key) => (
                <label key={key} className="capitalize">
                  {key}
                  <input
                    type="range"
                    min={-100}
                    max={100}
                    value={adj[key] * 100}
                    onChange={(e) => setAdj((a) => ({ ...a, [key]: +e.target.value / 100 }))}
                    className="w-full"
                  />
                </label>
              ))}
              <label>
                Hue
                <input
                  type="range"
                  min={-180}
                  max={180}
                  value={adj.hue}
                  onChange={(e) => setAdj((a) => ({ ...a, hue: +e.target.value }))}
                  className="w-full"
                />
              </label>
              <div className="flex gap-1">
                <Button
                  size="sm"
                  className="flex-1"
                  onClick={() =>
                    docId && adjust.mutate({ id: docId, layerId: activeLayer, ...adj })
                  }
                >
                  Apply
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    docId && adjust.mutate({ id: docId, layerId: activeLayer, invert: true })
                  }
                >
                  Invert
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    docId && adjust.mutate({ id: docId, layerId: activeLayer, grayscale: true })
                  }
                >
                  B&W
                </Button>
              </div>
            </div>
          </details>
        )}
        {doc && activeLayer && (
          <details open>
            <summary className="cursor-pointer font-medium">Retouch &amp; Filters</summary>
            <div className="mt-1 flex flex-col gap-1">
              <label>
                Strength {Math.round(strength * 100)}%
                <input
                  type="range"
                  min={1}
                  max={100}
                  value={strength * 100}
                  onChange={(e) => setStrength(+e.target.value / 100)}
                  className="w-full"
                />
              </label>
              <label>
                Dodge/burn range
                <select
                  aria-label="Dodge burn range"
                  className="w-full bg-transparent"
                  value={dodgeRange}
                  onChange={(e) => setDodgeRange(e.target.value as typeof dodgeRange)}
                >
                  <option value="shadows">Shadows</option>
                  <option value="midtones">Midtones</option>
                  <option value="highlights">Highlights</option>
                </select>
              </label>
              <p className="text-xs text-muted-foreground">
                {cloneSource
                  ? `Clone source ${Math.round(cloneSource.x)}, ${Math.round(cloneSource.y)}`
                  : 'Alt-click with Clone/Heal to set source'}
              </p>
              <div className="flex gap-1">
                <Button
                  size="sm"
                  variant="outline"
                  className="flex-1"
                  disabled={!doc.selection}
                  onClick={() =>
                    docId && contentAwareFill.mutate({ id: docId, layerId: activeLayer })
                  }
                >
                  Content-Aware Fill
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="flex-1"
                  disabled={!doc.selection}
                  onClick={() =>
                    docId &&
                    contentAwareFill.mutate({
                      id: docId,
                      layerId: activeLayer,
                      output: 'new-layer',
                    })
                  }
                >
                  Fill to new layer
                </Button>
              </div>
              <select
                aria-label="Filter"
                className="bg-transparent"
                value={filterForm.filter}
                onChange={(e) => setFilterForm((f) => ({ ...f, filter: e.target.value }))}
              >
                {FILTER_CATALOGUE.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.group} — {f.label}
                  </option>
                ))}
              </select>
              <label>
                Radius {filterForm.radius}px
                <input
                  type="range"
                  min={1}
                  max={100}
                  value={filterForm.radius}
                  onChange={(e) => setFilterForm((f) => ({ ...f, radius: +e.target.value }))}
                  className="w-full"
                />
              </label>
              <label>
                Amount {filterForm.amount}
                <input
                  type="range"
                  min={0}
                  max={300}
                  value={filterForm.amount * 100}
                  onChange={(e) => setFilterForm((f) => ({ ...f, amount: +e.target.value / 100 }))}
                  className="w-full"
                />
              </label>
              <label className="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={filterForm.asSmartFilter}
                  onChange={(e) =>
                    setFilterForm((f) => ({ ...f, asSmartFilter: e.target.checked }))
                  }
                />
                Smart filter (non-destructive)
              </label>
              <Button
                size="sm"
                onClick={() =>
                  docId &&
                  applyFilter.mutate({
                    id: docId,
                    layerId: activeLayer,
                    filter: filterForm.filter as never,
                    params: {
                      radius: filterForm.radius,
                      amount: filterForm.amount,
                      cellSize: filterForm.radius * 2,
                      distance: filterForm.radius * 2,
                      threshold: 25,
                    },
                    asSmartFilter: filterForm.asSmartFilter,
                  })
                }
              >
                Apply filter
              </Button>
              {(doc.layers.find((l) => l.id === activeLayer)?.smartFilters ?? []).map((f) => (
                <div key={f.id} className="flex items-center gap-1 text-xs">
                  <input
                    type="checkbox"
                    aria-label={`Enable ${f.filter}`}
                    checked={f.enabled}
                    onChange={(e) =>
                      docId &&
                      updateSmartFilter.mutate({
                        id: docId,
                        layerId: activeLayer,
                        filterId: f.id,
                        enabled: e.target.checked,
                      })
                    }
                  />
                  <span className="flex-1 capitalize">{f.filter.replace(/-/g, ' ')}</span>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Delete ${f.filter}`}
                    onClick={() =>
                      docId &&
                      deleteSmartFilter.mutate({ id: docId, layerId: activeLayer, filterId: f.id })
                    }
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          </details>
        )}
        {doc && (
          <details>
            <summary className="cursor-pointer font-medium">Export</summary>
            <div className="mt-1 flex flex-col gap-1">
              <select
                aria-label="Export format"
                className="bg-transparent"
                value={exportForm.format}
                onChange={(e) =>
                  setExportForm((f) => ({ ...f, format: e.target.value as typeof f.format }))
                }
              >
                {['png', 'jpeg', 'webp', 'tiff', 'gif', 'avif'].map((f) => (
                  <option key={f} value={f}>
                    {f.toUpperCase()}
                  </option>
                ))}
              </select>
              <label>
                Quality {exportForm.quality}
                <input
                  type="range"
                  min={1}
                  max={100}
                  value={exportForm.quality}
                  onChange={(e) => setExportForm((f) => ({ ...f, quality: +e.target.value }))}
                  className="w-full"
                />
              </label>
              <label>
                Scale {exportForm.scale}×
                <input
                  type="range"
                  min={25}
                  max={400}
                  value={exportForm.scale * 100}
                  onChange={(e) => setExportForm((f) => ({ ...f, scale: +e.target.value / 100 }))}
                  className="w-full"
                />
              </label>
              <Button
                size="sm"
                onClick={() => docId && exportImage.mutate({ id: docId, ...exportForm })}
              >
                Export
              </Button>
            </div>
          </details>
        )}
        {doc && (
          <details>
            <summary className="cursor-pointer font-medium">Colour &amp; Print</summary>
            <div className="mt-1 flex flex-col gap-1">
              <div className="text-xs opacity-70">
                Mode {(doc.colorMode ?? 'rgb').toUpperCase()} · {doc.bitDepth ?? 8}-bit · profile{' '}
                {doc.profile ?? 'srgb'}
                {doc.proof ? ` · proof ${doc.proof.simulate}` : ''}
              </div>
              <select
                aria-label="Colour mode"
                className="bg-transparent"
                value={colorForm.mode}
                onChange={(e) =>
                  setColorForm((f) => ({ ...f, mode: e.target.value as typeof f.mode }))
                }
              >
                {['rgb', 'grayscale', 'cmyk', 'lab', 'indexed', 'duotone', 'bitmap'].map((m) => (
                  <option key={m} value={m}>
                    {m.toUpperCase()}
                  </option>
                ))}
              </select>
              <label>
                Indexed colours {colorForm.colors}
                <input
                  type="range"
                  min={2}
                  max={256}
                  value={colorForm.colors}
                  onChange={(e) => setColorForm((f) => ({ ...f, colors: +e.target.value }))}
                  className="w-full"
                />
              </label>
              <Button
                size="sm"
                onClick={() =>
                  docId &&
                  convertMode.mutate({
                    id: docId,
                    mode: colorForm.mode,
                    colors: colorForm.colors,
                    dither: 'diffusion',
                  })
                }
              >
                Convert mode
              </Button>
              <select
                aria-label="Working profile"
                className="bg-transparent"
                value={colorForm.profile}
                onChange={(e) =>
                  setColorForm((f) => ({ ...f, profile: e.target.value as typeof f.profile }))
                }
              >
                {['srgb', 'adobe-rgb', 'prophoto', 'display-p3'].map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
              <div className="flex flex-wrap gap-1">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    docId && assignProfile.mutate({ id: docId, profile: colorForm.profile })
                  }
                >
                  Assign profile
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    docId && convertProfile.mutate({ id: docId, profile: colorForm.profile })
                  }
                >
                  Convert to profile
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    docId &&
                    setProof.mutate({
                      id: docId,
                      proof: doc.proof
                        ? null
                        : {
                            simulate: 'cmyk',
                            intent: 'relative',
                            simulatePaper: true,
                            simulateBlackInk: true,
                            gamutWarning: true,
                          },
                    })
                  }
                >
                  {doc.proof ? 'Proof off' : 'Proof CMYK'}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => docId && proofPreview.mutate({ id: docId })}
                >
                  Gamut / ink check
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => docId && histogramMut.mutate({ id: docId })}
                >
                  Histogram
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    docId &&
                    saveForWeb.mutate({
                      id: docId,
                      format: 'jpeg',
                      quality: 80,
                      convertToSrgb: true,
                    })
                  }
                >
                  Save for Web
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => docId && exportPdf.mutate({ id: docId, marks: true })}
                >
                  Print PDF
                </Button>
              </div>
              {proofInfo && <div className="text-xs opacity-80">{proofInfo}</div>}
            </div>
          </details>
        )}
        {doc && (
          <>
            <TypeShapeSection
              doc={doc}
              activeLayer={activeLayer}
              color={color}
              onDone={invalidate}
            />
            <RawSection doc={doc} activeLayer={activeLayer} onDone={invalidate} />
            <AiSection doc={doc} activeLayer={activeLayer} onDone={invalidate} />
            <AnalysisSection doc={doc} activeLayer={activeLayer} onDone={invalidate} />
            <TimelineSection doc={doc} activeLayer={activeLayer} onDone={invalidate} />
            <AutomationSection doc={doc} onDone={invalidate} />
            <WorkspaceSection doc={doc} onDone={invalidate} />
            <CollaborationSection doc={doc} activeLayer={activeLayer} onDone={invalidate} />
            <AccessFormatsSection doc={doc} activeLayer={activeLayer} onDone={invalidate} />
            <EngineSection doc={doc} />
            <OptionsSection doc={doc} />
            <PresetsSection doc={doc} onDone={invalidate} />
            <ToolInventorySection doc={doc} />
            <VerificationSection doc={doc} />
            <FilterGallerySection doc={doc} activeLayer={activeLayer} onDone={invalidate} />
            <RawPanelsSection doc={doc} activeLayer={activeLayer} onDone={invalidate} />
            <ScriptingSection doc={doc} onDone={invalidate} />
            <ImportSection doc={doc} onDone={invalidate} />
            <EdgeStatesSection doc={doc} onDone={invalidate} />
            <PrepressSection doc={doc} />
            <DetailSection doc={doc} />
            <InteractiveSection doc={doc} />
            <MetadataSection doc={doc} />
            <ColourSection doc={doc} />
            <SelectionSection doc={doc} />
            <LayersSection doc={doc} />
            <TransformSection doc={doc} />
            <TypeShapeVerifySection doc={doc} />
            <PaintingVerifySection doc={doc} />
            <AdjustmentsVerifySection doc={doc} />
            <RetouchVerifySection doc={doc} />
            <HistoryVerifySection doc={doc} />
            <FiltersVerifySection doc={doc} />
            <GeneratorsSection doc={doc} />
            <ExportExtrasSection doc={doc} />
          </>
        )}
        {doc && (
          <details>
            <summary className="cursor-pointer font-medium">Non-destructive</summary>
            <div className="mt-1 flex flex-col gap-1">
              <div className="flex flex-wrap gap-1">
                {(
                  [
                    ['brightness-contrast', { brightness: adj.brightness, contrast: adj.contrast }],
                    ['hue-saturation', { hue: adj.hue, saturation: adj.saturation }],
                    ['levels', { inputBlack: 20, inputWhite: 235 }],
                    [
                      'curves',
                      {
                        curvePoints: [
                          { x: 0, y: 0 },
                          { x: 128, y: 160 },
                          { x: 255, y: 255 },
                        ],
                      },
                    ],
                    ['invert', {}],
                    ['black-white', {}],
                    ['posterize', { levels: 4 }],
                    ['threshold', { threshold: 128 }],
                    [
                      'gradient-map',
                      { colorA: { r: 0, g: 0, b: 0 }, colorB: { r: 255, g: 255, b: 255 } },
                    ],
                    ['color-lookup', { lutGrade: 'warm' }],
                    ['selective-color', { selectiveRange: 'reds', selectiveCmyk: [0.2, 0, 0, 0] }],
                    ['shadows-highlights', { shadowAmount: 0.35, highlightAmount: 0.35 }],
                    ['hdr-toning', { density: 0.5 }],
                    ['desaturate', {}],
                    ['match-color', { matchMean: [140, 130, 120] }],
                    [
                      'replace-color',
                      {
                        replaceFrom: { r: 255, g: 0, b: 0 },
                        replaceTo: { r: 0, g: 0, b: 255 },
                        fuzziness: 40,
                      },
                    ],
                    ['equalize', { equalizeCdf: [0, 0.25, 0.5, 0.75, 1] }],
                    ['variations', { variation: 'lighter', density: 0.25 }],
                  ] as const
                ).map(([type, params]) => (
                  <Button
                    key={type}
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      docId && addAdjustmentLayer.mutate({ id: docId, type, params: { ...params } })
                    }
                  >
                    {type.replace(/-/g, ' ')}
                  </Button>
                ))}
              </div>
              <div className="flex flex-wrap gap-1">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    docId &&
                    addFillLayer.mutate({
                      id: docId,
                      fill: { type: 'solid', color: hexToRgb(color) },
                    })
                  }
                >
                  Solid fill
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    docId &&
                    addFillLayer.mutate({
                      id: docId,
                      fill: {
                        type: 'gradient',
                        color: hexToRgb(color),
                        colorB: hexToRgb(bgColor),
                        angle: 45,
                      },
                    })
                  }
                >
                  Gradient fill
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => docId && stampVisible.mutate({ id: docId })}
                >
                  Stamp visible
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    docId &&
                    createComp.mutate({ id: docId, name: `Comp ${(doc.comps?.length ?? 0) + 1}` })
                  }
                >
                  New comp
                </Button>
              </div>
              {(doc.comps ?? []).map((comp) => (
                <Button
                  key={comp.id}
                  size="sm"
                  variant="ghost"
                  className="justify-start"
                  onClick={() => docId && applyComp.mutate({ id: docId, compId: comp.id })}
                >
                  Apply {comp.name}
                </Button>
              ))}
              {activeLayer && (
                <>
                  <div className="flex flex-wrap gap-1">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const layer = doc.layers.find((l) => l.id === activeLayer);
                        if (docId && layer)
                          updateLayer.mutate({
                            id: docId,
                            layerId: activeLayer,
                            clipped: !layer.clipped,
                          });
                      }}
                    >
                      Toggle clipping
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        docId && convertSmart.mutate({ id: docId, layerId: activeLayer })
                      }
                    >
                      Smart object
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => docId && rasterize.mutate({ id: docId, layerId: activeLayer })}
                    >
                      Rasterize
                    </Button>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        docId &&
                        setLayerStyle.mutate({
                          id: docId,
                          layerId: activeLayer,
                          styles: {
                            dropShadow: {
                              enabled: true,
                              color: { r: 0, g: 0, b: 0 },
                              opacity: 0.6,
                              angle: 135,
                              distance: 8,
                              size: 12,
                            },
                            stroke: {
                              enabled: true,
                              color: hexToRgb(color),
                              opacity: 1,
                              size: 3,
                              position: 'outside',
                            },
                          },
                        })
                      }
                    >
                      Shadow + stroke
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        docId &&
                        setLayerStyle.mutate({
                          id: docId,
                          layerId: activeLayer,
                          styles: {
                            outerGlow: {
                              enabled: true,
                              color: hexToRgb(color),
                              opacity: 0.8,
                              size: 16,
                            },
                            bevel: {
                              enabled: true,
                              depth: 1,
                              size: 8,
                              angle: 135,
                              highlightOpacity: 0.7,
                              shadowOpacity: 0.7,
                            },
                          },
                        })
                      }
                    >
                      Glow + bevel
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        docId &&
                        setLayerStyle.mutate({ id: docId, layerId: activeLayer, styles: null })
                      }
                    >
                      Clear style
                    </Button>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {(
                      [
                        ['←', { dx: -10 }],
                        ['→', { dx: 10 }],
                        ['↑', { dy: -10 }],
                        ['↓', { dy: 10 }],
                        ['Scale +', { scaleX: 1.1, scaleY: 1.1 }],
                        ['Scale −', { scaleX: 0.9, scaleY: 0.9 }],
                        ['Rotate 15°', { rotate: 15 }],
                        ['Flip H', { flipH: true }],
                        ['Flip V', { flipV: true }],
                      ] as const
                    ).map(([label, t]) => (
                      <Button
                        key={label}
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          docId &&
                          transformLayerMut.mutate({ id: docId, layerId: activeLayer, ...t })
                        }
                      >
                        {label}
                      </Button>
                    ))}
                  </div>
                  <label>
                    Fill opacity
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(
                        (doc.layers.find((l) => l.id === activeLayer)?.fillOpacity ?? 1) * 100,
                      )}
                      onChange={(e) =>
                        docId &&
                        updateLayer.mutate({
                          id: docId,
                          layerId: activeLayer,
                          fillOpacity: +e.target.value / 100,
                        })
                      }
                      className="w-full"
                    />
                  </label>
                </>
              )}
            </div>
          </details>
        )}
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
                {layer.clipped ? '↳ ' : ''}
                {layer.name}
                {layer.kind === 'adjustment'
                  ? ' ◐'
                  : layer.kind === 'fill'
                    ? ' ▣'
                    : layer.kind === 'smart'
                      ? ' ⧉'
                      : layer.kind === 'text'
                        ? ' T'
                        : layer.kind === 'shape'
                          ? ' ◆'
                          : layer.kind === 'frame'
                            ? ' ▭'
                            : ''}
                {layer.styles ? ' fx' : ''}
                {layer.maskPngBase64 ? ' ▦' : ''}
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
                    blendMode:
                      LAYER_BLEND_MODES.find(
                        (mode): mode is LayerBlendMode => mode === e.target.value,
                      ) ?? 'normal',
                  })
                }
              >
                {LAYER_BLEND_MODES.map((m) => (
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
        {doc && activeLayer && (
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap gap-1">
              <Button
                size="sm"
                variant="outline"
                onClick={() => docId && duplicateLayer.mutate({ id: docId, layerId: activeLayer })}
              >
                Duplicate
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => docId && mergeDown.mutate({ id: docId, layerId: activeLayer })}
              >
                Merge ↓
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => docId && flatten.mutate({ id: docId })}
              >
                Flatten
              </Button>
            </div>
            <div className="flex flex-wrap gap-1">
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  docId && addMask.mutate({ id: docId, layerId: activeLayer, mode: 'reveal' })
                }
              >
                Mask reveal
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  docId && addMask.mutate({ id: docId, layerId: activeLayer, mode: 'hide' })
                }
              >
                Mask hide
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={!doc.selection}
                onClick={() =>
                  docId && addMask.mutate({ id: docId, layerId: activeLayer, mode: 'selection' })
                }
              >
                Mask from selection
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => docId && applyMask.mutate({ id: docId, layerId: activeLayer })}
              >
                Apply mask
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => docId && invertMask.mutate({ id: docId, layerId: activeLayer })}
              >
                Invert mask
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => docId && deleteMask.mutate({ id: docId, layerId: activeLayer })}
              >
                Delete mask
              </Button>
            </div>
            <label>
              Paint target
              <select
                aria-label="Paint target"
                className="ml-1 bg-transparent"
                value={editTarget}
                onChange={(e) => setEditTarget(e.target.value as 'layer' | 'mask')}
              >
                <option value="layer">Layer</option>
                <option value="mask">Mask</option>
              </select>
            </label>
            <label>
              Layer opacity
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(
                  (doc.layers.find((l) => l.id === activeLayer)?.opacity ?? 1) * 100,
                )}
                onChange={(e) =>
                  docId &&
                  updateLayer.mutate({
                    id: docId,
                    layerId: activeLayer,
                    opacity: +e.target.value / 100,
                  })
                }
                className="w-full"
              />
            </label>
          </div>
        )}
        {doc && (
          <div className="text-xs text-muted-foreground">
            {doc.name} · {doc.width}×{doc.height} · {doc.resolution ?? 72}ppi ·{' '}
            {Math.round(view.zoom * 100)}%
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
