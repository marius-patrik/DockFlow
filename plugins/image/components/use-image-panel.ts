import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { fetchAllKeysetPages } from '@dockflow/lib/fetch-all-keyset-pages';
import { formatPercentPoints } from '@dockflow/lib/number-format/format-percent-points';
import { useToolbarContributions } from '@dockflow/lib/toolbar';
import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react';
import { imageChecker } from '../functions/image-workspace';
import { getImageHost } from './image-host/get-image-host';

import { useSession } from '@dockflow/lib/auth-client';
import {
  canvasGridDash,
  canvasGridSegments,
  canvasPixelGridSegments,
  resolveCanvasGridSettings,
} from '../functions/image-canvas';

import {
  download,
  hexToRgb,
  renderWebGpu,
} from './image-panel-webgpu';
export function useImagePanel() {
  const trpc = getImageHost().useTrpc();
  const client = getImageHost().useClient();
  const queryClient = useQueryClient();
  const { data: session } = getImageHost().useSession();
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
  const [showGrid, setShowGrid] = useState(false);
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

  const list = useQuery({
    queryKey: trpc.image.list.queryKey(),
    queryFn: () =>
      fetchAllKeysetPages((cursor) =>
        client.image.list.query({ limit: 50, ...(cursor ? { cursor } : {}) }),
      ),
    enabled: !!session,
  });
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
    fireAndForget(
      'invalidate image list queries',
      queryClient.invalidateQueries({ queryKey: trpc.image.list.queryKey() }),
    );
    if (docId) {
      fireAndForget(
        'invalidate image get queries',
        queryClient.invalidateQueries({ queryKey: trpc.image.get.queryKey({ id: docId }) }),
      );
      fireAndForget(
        'invalidate image composite queries',
        queryClient.invalidateQueries({
          queryKey: trpc.image.composite.queryKey({ id: docId }),
        }),
      );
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
          `Out of gamut ${formatPercentPoints(d.outOfGamutPct, getImageHost().language())} · max ink ${formatPercentPoints(d.maxInkPct, getImageHost().language(), 0)} · mean ink ${formatPercentPoints(d.meanInkPct, getImageHost().language(), 0)}`,
        ),
    }),
  );
  const histogramMut = useMutation(
    trpc.image.histogram.mutationOptions({
      onSuccess: (d) =>
        setProofInfo(
          `Mean ${d.mean.toFixed(0)} · median ${d.median} · σ ${d.stddev.toFixed(0)} · clipped shadows ${formatPercentPoints(d.clippedShadowPct, getImageHost().language())} / highlights ${formatPercentPoints(d.clippedHighlightPct, getImageHost().language())}`,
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
        id: 'image.toggleGrid',
        label: 'Toggle grid',
        shortcut: "mod+'",
        disabled: !doc,
        onSelect: () => setShowGrid((shown) => !shown),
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
      } else if (mod && e.key === "'") {
        e.preventDefault();
        setShowGrid((shown) => !shown);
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
    // grid + pixel-grid extras (§2): geometry from the image-canvas
    // engine, appearance from guidesGridSlices preferences; the pixel
    // grid appears above 500% effective zoom, the document grid only
    // while toggled on (Ctrl+' / toolbar / tool column).
    const visible = {
      x: -ox / scale,
      y: -oy / scale,
      width: overlay.width / scale,
      height: overlay.height / scale,
    };
    const gridSettings = resolveCanvasGridSettings(imagePrefs);
    const drawSegments = (
      segments: ReturnType<typeof canvasGridSegments>,
      stroke: string,
      alpha: (major: boolean) => number,
      dash: (major: boolean) => number[],
    ) => {
      for (const major of [false, true]) {
        const lines = segments.filter((segment) => segment.major === major);
        if (!lines.length) continue;
        ctx.save();
        ctx.strokeStyle = stroke;
        ctx.globalAlpha = alpha(major);
        ctx.lineWidth = 1;
        ctx.lineCap = 'round';
        ctx.setLineDash(dash(major));
        ctx.beginPath();
        for (const segment of lines) {
          ctx.moveTo(px(segment.x1), py(segment.y1));
          ctx.lineTo(px(segment.x2), py(segment.y2));
        }
        ctx.stroke();
        ctx.restore();
      }
    };
    if (showGrid) {
      drawSegments(
        canvasGridSegments(doc, gridSettings, visible, scale),
        gridSettings.colour,
        (major) => (major ? 0.55 : 0.3),
        (major) => canvasGridDash(gridSettings.style, major),
      );
    }
    drawSegments(
      canvasPixelGridSegments(doc, visible, scale),
      gridSettings.colour,
      () => 0.35,
      () => [],
    );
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
  // An Effect Event: redraw the overlay when the doc/view/collab
  // state changes, reading the latest tool/colour/stroke values
  // without those identities re-triggering the redraw.
  const redrawPreview = useEffectEvent(() => {
    drawPreview();
  });
  useEffect(() => {
    void [doc, view, collab.data, showGrid, imagePrefs]; // trigger only: event reads latest values
    redrawPreview();
  }, [doc, view, collab.data, showGrid, imagePrefs]);
  return {
    trpc,
    queryClient,
    session,
    docId,
    setDocId,
    activeLayer,
    setActiveLayer,
    tool,
    setTool,
    bgColor,
    setBgColor,
    view,
    setView,
    showGrid,
    setShowGrid,
    editTarget,
    setEditTarget,
    gradientStyle,
    setGradientStyle,
    feather,
    setFeather,
    strength,
    setStrength,
    cloneSource,
    setCloneSource,
    dodgeRange,
    setDodgeRange,
    filterForm,
    setFilterForm,
    newDocForm,
    setNewDocForm,
    resizeForm,
    setResizeForm,
    exportForm,
    setExportForm,
    adj,
    setAdj,
    dragRef,
    size,
    setSize,
    hardness,
    setHardness,
    opacity,
    setOpacity,
    color,
    setColor,
    error,
    setError,
    canvasRef,
    overlayRef,
    strokeRef,
    fileRef,
    list,
    docQuery,
    doc,
    composite,
    collab,
    workspaceState,
    imagePrefs,
    docWidth,
    docHeight,
    invalidate,
    create,
    openPsd,
    importImage,
    savePsd,
    exportPng,
    addLayer,
    updateLayer,
    deleteLayer,
    moveLayer,
    brushStroke,
    onDone,
    duplicateLayer,
    mergeDown,
    flatten,
    fill,
    gradient,
    setSelection,
    invertSelection,
    addMask,
    applyMask,
    deleteMask,
    invertMask,
    crop,
    resizeImage,
    resizeCanvas,
    rotate,
    trim,
    adjust,
    undo,
    redo,
    addAdjustmentLayer,
    addFillLayer,
    setLayerStyle,
    transformLayerMut,
    convertSmart,
    rasterize,
    stampVisible,
    retouchStroke,
    applyFilter,
    updateSmartFilter,
    deleteSmartFilter,
    contentAwareFill,
    patch,
    createComp,
    applyComp,
    exportImage,
    convertMode,
    assignProfile,
    convertProfile,
    setProof,
    colorForm,
    setColorForm,
    proofInfo,
    setProofInfo,
    proofPreview,
    histogramMut,
    saveForWeb,
    exportPdf,
    newDoc,
    toDocCoords,
    drawPreview,
  };
}

export type ImagePanelState = ReturnType<typeof useImagePanel>;
