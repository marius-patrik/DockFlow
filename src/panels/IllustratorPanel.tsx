import { useMutation, useQuery } from '@tanstack/react-query';
import { cn } from 'cn';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppearanceStack,
  GraphicStylesPanel,
  SwatchesPanel,
} from '@/components/illustrator/AppearancePanel';
import { BrushesPanel } from '@/components/illustrator/BrushesPanel';
import { ColourPanel } from '@/components/illustrator/ColourPanel';
import { DataPanel } from '@/components/illustrator/DataPanel';
import { DrawingPanel } from '@/components/illustrator/DrawingPanel';
import { EffectsPanel, type WarpBrushOptions } from '@/components/illustrator/EffectsPanel';
import { ExportPanel } from '@/components/illustrator/ExportPanel';
import {
  buildEffectMenuItem,
  buildEnvelopeBlendRepeatMenuItems,
} from '@/components/illustrator/effects-menus';
import { FilePanel } from '@/components/illustrator/FilePanel';
import {
  defaultPaintOptions,
  type PaintOptions,
  PaintPanel,
} from '@/components/illustrator/PaintPanel';
import { PathOpsPanel } from '@/components/illustrator/PathOpsPanel';
import { PrepressPanel } from '@/components/illustrator/PrepressPanel';
import { SelectionPanel } from '@/components/illustrator/SelectionPanel';
import { ShapesPanel } from '@/components/illustrator/ShapesPanel';
import { StructurePanel } from '@/components/illustrator/StructurePanel';
import { SymbolsPanel } from '@/components/illustrator/SymbolsPanel';
import { TransparencyPanel } from '@/components/illustrator/TransparencyPanel';
import { TypePanel } from '@/components/illustrator/TypePanel';
import { useVectorOps } from '@/components/illustrator/use-vector-ops';
import { type IsolationState, useVectorSlice5 } from '@/components/illustrator/use-vector-slice5';
import { ViewPanel } from '@/components/illustrator/ViewPanel';
import { buildVectorMenuItems } from '@/components/illustrator/vector-menus';
import { WorkspacePanel } from '@/components/illustrator/WorkspacePanel';
import { IllustratorRenderer, type ViewTransform } from '@/components/illustrator/webgpu-renderer';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import {
  cloneAppearance,
  paintBaseColor,
  proxyPaint,
  setProxyPaint,
} from '@/lib/illustrator/appearance';
import { documentDefaultAppearance } from '@/lib/illustrator/appearance-stack';
import { defaultBlend, makeBlend } from '@/lib/illustrator/containers';
import {
  boundingBoxHit,
  boundsMovingPoints,
  directHitTest,
  hoverAnchor,
  moveDirectionHandle,
  moveSegment,
  selectionBoundsOf,
  selectionOverlay,
  snappedMoveDelta,
  toggleAnchorRefs,
} from '@/lib/illustrator/direct-selection';
import {
  addAnchorAtPoint,
  blobOutline,
  buildPenSubpath,
  constrainDrawingPoint,
  continuePenPath,
  convertAnchorAtPoint,
  curvatureSubpath,
  type DrawingMode,
  type DrawingOptions,
  defaultDrawingOptions,
  deleteAnchorAtPoint,
  editCurvaturePath,
  editPathWithPencil,
  erasePathSections,
  eraserStroke,
  findOpenEndpoint,
  insertWithDrawingMode,
  joinWithBrush,
  knifeCut,
  mergeBlob,
  nearestAnchor,
  normalizeDrawingOptions,
  type PenAnchorInput,
  pencilSubpath,
  type StylusSample,
  smoothSubpaths,
} from '@/lib/illustrator/drawing';
import {
  type FreeTransformHandle,
  freeTransformHandles,
  freeTransformNodes,
  pencilWidthPoints,
  smartGuidesComplete,
  snapDrawingPointComplete,
  strokePreview,
} from '@/lib/illustrator/drawing-finish';
import { defaultEffect } from '@/lib/illustrator/effect-catalog';
import { applyEffectToSelection } from '@/lib/illustrator/effects';
import { expandAppearance } from '@/lib/illustrator/evaluate';
import {
  applyGradientDrag,
  createGradientMesh,
  defaultGradientPaint,
  gradientAnnotator,
  meshPointOp,
  setGradientOnNode,
} from '@/lib/illustrator/gradients';
import {
  autosaveDue,
  closeDecision,
  type DocumentSession,
  defaultAutosave,
  makeRecoverySnapshot,
  normalizeRecovery,
  planSave,
  recoveryOffer,
  type SaveOptions,
} from '@/lib/illustrator/lifecycle';
import { livePaintHit, pickPaintAt } from '@/lib/illustrator/live-paint';
import { makeClippingMask, makeOpacityMask, releaseClippingMask } from '@/lib/illustrator/masks';
import {
  type Appearance,
  createDocument,
  defaultAppearance,
  fillItem,
  flattenSubpath,
  newId,
  nodeBounds,
  nodeSubpaths,
  normalizeDocument,
  type Subpath,
  solidPaint,
  strokeItem,
  translateNode,
  type Vec,
  type VectorDocument,
  type VectorNode,
} from '@/lib/illustrator/model';
import {
  recogniseShape,
  scissorsCut,
  transformNode,
  translateMatrix,
} from '@/lib/illustrator/path-ops';
import { perspectiveGridLines } from '@/lib/illustrator/perspective';
import {
  loadVectorPreferences,
  nudgeDistance,
  vectorBrightnessFilter,
  vectorConstrainAngle,
  vectorGridInFront,
  vectorGridSpacing,
  vectorGridSubdivisions,
  vectorGuideColor,
  vectorGuideDash,
  vectorSmartGuideColor,
  vectorSmartGuidesEnabled,
  VECTOR_PREFERENCES_EVENT,
  vectorCanvasColor,
  vectorCanvasCursor,
} from '@/lib/illustrator/preferences';
import {
  type AnchorRef,
  type ClipboardPayload,
  copyNodes,
  cutNodes,
  deleteAnchors,
  deleteNodes,
  deleteSegment,
  flattenNodes,
  groupSelectionAscend,
  lassoSelect,
  magicWand,
  marqueeSelect,
  moveAnchors,
  pasteClipboard,
  selectAll,
} from '@/lib/illustrator/selection';
import {
  applyTransformSpec,
  type BoundsHandle,
  boundingBoxTransform,
  type TransformSpec,
  zoomToSelection,
} from '@/lib/illustrator/selection-transform';
import {
  applyShapeWidgetDrag,
  cycleShapeCornerType,
  hitShapeWidget,
  type ShapeWidget,
  shapeWidgets,
  starCreationRatio,
} from '@/lib/illustrator/shape-widgets';
import {
  arrowAdjustShape,
  constrainAngle,
  createShapeNode,
  dragShapeBounds,
  type PrimitiveKind,
  type ShapeSpec,
  tildeDuplicateOffsets,
} from '@/lib/illustrator/shapes';
import {
  activeArtboard,
  allArtboardsBounds,
  artboardGuides,
  createArtboard,
  duplicateArtboard,
  effectiveLayerState,
  groupNodes,
  moveArtboard,
  snapArtboard,
  ungroupNode,
  zoomToFit,
} from '@/lib/illustrator/structure';
import { applySymbolismTool, type SymbolismTool } from '@/lib/illustrator/symbols';
import {
  alignNodeToPixelGrid,
  gridLines,
  guideFromRuler,
  rotateViewPoint,
  rulerOrigin,
  rulerTicks,
  zoomAtPoint,
} from '@/lib/illustrator/view-system';
import { applyWarpBrushToSelection, type WarpBrushTool } from '@/lib/illustrator/warp-brush';
import { addSliceFromDrag } from '@/lib/illustrator/web-export';
import { useToolbarContributions } from '@/lib/toolbar';
import { useTRPC, useTRPCClient } from '@/lib/trpc';

type Tool =
  | 'select'
  | 'direct'
  | 'group-select'
  | 'magic-wand'
  | 'lasso'
  | 'pen'
  | 'add-anchor'
  | 'delete-anchor'
  | 'anchor-point'
  | 'pencil'
  | 'smooth'
  | 'path-eraser'
  | 'join'
  | 'curvature'
  | 'blob'
  | 'eraser'
  | 'knife'
  | 'shaper'
  | 'shape-builder'
  | 'live-paint'
  | 'live-paint-select'
  | 'scissors'
  | 'rect'
  | 'ellipse'
  | 'line'
  | 'polygon'
  | 'rounded-rect'
  | 'star'
  | 'arc'
  | 'spiral'
  | 'grid-rect'
  | 'grid-polar'
  | 'flare'
  | 'text'
  | 'type-path'
  | 'type-vertical'
  | 'paintbrush'
  | 'width'
  | 'symbolism'
  | 'blend'
  | 'warp'
  | 'reshape'
  | 'puppet'
  | 'free-transform'
  | 'eyedropper'
  | 'gradient'
  | 'mesh'
  | 'slice'
  | 'artboard';
const TOOLS: { id: Tool; label: string; shortcut: string }[] = [
  { id: 'select', label: 'Selection', shortcut: 'V' },
  { id: 'direct', label: 'Direct Selection', shortcut: 'A' },
  { id: 'group-select', label: 'Group Selection', shortcut: '' },
  { id: 'magic-wand', label: 'Magic Wand', shortcut: 'Y' },
  { id: 'lasso', label: 'Lasso', shortcut: 'Q' },
  { id: 'pen', label: 'Pen', shortcut: 'P' },
  { id: 'add-anchor', label: 'Add Anchor Point', shortcut: '=' },
  { id: 'delete-anchor', label: 'Delete Anchor Point', shortcut: '-' },
  { id: 'anchor-point', label: 'Anchor Point', shortcut: 'Shift+C' },
  { id: 'smooth', label: 'Smooth', shortcut: '' },
  { id: 'path-eraser', label: 'Path Eraser', shortcut: '' },
  { id: 'join', label: 'Join', shortcut: '' },
  { id: 'blob', label: 'Blob Brush', shortcut: 'Shift+B' },
  { id: 'eraser', label: 'Eraser', shortcut: 'Shift+E' },
  { id: 'knife', label: 'Knife', shortcut: '' },
  { id: 'pencil', label: 'Pencil', shortcut: 'N' },
  { id: 'curvature', label: 'Curvature', shortcut: 'Shift+`' },
  { id: 'shaper', label: 'Shaper', shortcut: 'Shift+N' },
  { id: 'shape-builder', label: 'Shape Builder', shortcut: 'Shift+M' },
  { id: 'live-paint', label: 'Live Paint Bucket', shortcut: 'K' },
  { id: 'live-paint-select', label: 'Live Paint Selection', shortcut: 'Shift+L' },
  { id: 'scissors', label: 'Scissors', shortcut: 'C' },
  { id: 'rect', label: 'Rectangle', shortcut: 'M' },
  { id: 'ellipse', label: 'Ellipse', shortcut: 'L' },
  { id: 'line', label: 'Line', shortcut: '\\' },
  { id: 'polygon', label: 'Polygon', shortcut: '' },
  { id: 'rounded-rect', label: 'Rounded Rectangle', shortcut: '' },
  { id: 'star', label: 'Star', shortcut: '' },
  { id: 'arc', label: 'Arc', shortcut: '' },
  { id: 'spiral', label: 'Spiral', shortcut: '' },
  { id: 'grid-rect', label: 'Rectangular Grid', shortcut: '' },
  { id: 'grid-polar', label: 'Polar Grid', shortcut: '' },
  { id: 'flare', label: 'Flare', shortcut: '' },
  { id: 'text', label: 'Type', shortcut: 'T' },
  { id: 'type-path', label: 'Type on a Path', shortcut: 'Shift+T' },
  { id: 'type-vertical', label: 'Vertical Type', shortcut: 'Alt+T' },
  { id: 'paintbrush', label: 'Paintbrush', shortcut: 'B' },
  { id: 'width', label: 'Width', shortcut: 'Shift+W' },
  { id: 'symbolism', label: 'Symbol Sprayer', shortcut: 'Shift+S' },
  { id: 'blend', label: 'Blend', shortcut: 'W' },
  { id: 'warp', label: 'Warp', shortcut: 'Shift+R' },
  { id: 'reshape', label: 'Reshape', shortcut: '' },
  { id: 'puppet', label: 'Puppet Warp', shortcut: '' },
  { id: 'free-transform', label: 'Free Transform', shortcut: 'E' },
  { id: 'eyedropper', label: 'Eyedropper', shortcut: 'I' },
  { id: 'gradient', label: 'Gradient', shortcut: 'G' },
  { id: 'mesh', label: 'Mesh', shortcut: 'U' },
  { id: 'slice', label: 'Slice', shortcut: 'Shift+K' },
  { id: 'artboard', label: 'Artboard', shortcut: 'Shift+O' },
];
const STORAGE_KEY = 'dockflow:illustrator:document';

function loadLocal(): VectorDocument {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return normalizeDocument(JSON.parse(raw));
  } catch {
    /* fresh document */
  }
  return createDocument();
}
function hitNode(doc: VectorDocument, point: Vec): VectorNode | null {
  for (let i = doc.nodes.length - 1; i >= 0; i--) {
    const node = doc.nodes[i];
    if (!node.visible || node.locked) continue;
    const layerState = effectiveLayerState(doc, node.layerId);
    if (!layerState.visible || layerState.locked) continue;
    const b = nodeBounds(node);
    if (point.x >= b.x && point.x <= b.x + b.width && point.y >= b.y && point.y <= b.y + b.height) {
      return node;
    }
  }
  return null;
}

/** Illustrator-parity vector editor, slice 1 (docs/plans/illustrator-editor.md). */
export function IllustratorPanel() {
  const trpc = useTRPC();
  const client = useTRPCClient();
  const [doc, setDoc] = useState<VectorDocument>(loadLocal);
  const [tool, setTool] = useState<Tool>('select');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [anchorSelection, setAnchorSelection] = useState<AnchorRef[]>([]);
  const [selectedSegment, setSelectedSegment] = useState<AnchorRef | null>(null);
  const [view, setView] = useState<ViewTransform>({ scale: 0.8, offsetX: 40, offsetY: 30 });
  const [backend, setBackend] = useState<string>('…');
  const [status, setStatus] = useState('');
  const [savedId, setSavedId] = useState<number | null>(null);
  const [sessionFlags, setSessionFlags] = useState({
    readOnly: false,
    isCopy: false,
    dirty: false,
  });
  const [lastSavedAt, setLastSavedAt] = useState(() => Date.now());
  const sessionRef = useRef(sessionFlags);
  sessionRef.current = sessionFlags;
  const [sidebarTab, setSidebarTab] = useState<
    | 'layers'
    | 'appearance'
    | 'swatches'
    | 'styles'
    | 'type'
    | 'brushes'
    | 'symbols'
    | 'transparency'
    | 'effects'
    | 'prepress'
    | 'data'
    | 'export'
    | 'workspace'
    | 'view'
    | 'select'
    | 'shapes'
    | 'drawing'
    | 'paint'
    | 'path'
    | 'file'
  >('appearance');
  const [tabOrder, setTabOrder] = useState<string[]>([]);
  const [previousIds, setPreviousIds] = useState<string[]>([]);
  const [clipboard, setClipboard] = useState<ClipboardPayload | null>(null);
  const [lastTransform, setLastTransform] = useState<TransformSpec | null>(null);
  const [currentBrushId, setCurrentBrushId] = useState<string | null>('brush-calligraphic-6pt');
  const [currentSymbolId, setCurrentSymbolId] = useState<string | null>('symbol-star');
  const [symbolismTool, setSymbolismTool] = useState<SymbolismTool>('sprayer');
  const [symbolism, setSymbolism] = useState({ diameter: 160, intensity: 60, density: 60 });
  const [isolation, setIsolation] = useState<IsolationState | null>(null);
  const [warpTool, setWarpTool] = useState<WarpBrushTool>('warp');
  const [warpBrush, setWarpBrush] = useState<WarpBrushOptions>({ radius: 80, strength: 0.5 });
  const [drawingOptions, setDrawingOptions] = useState<DrawingOptions>(() => {
    try {
      return normalizeDrawingOptions(
        JSON.parse(localStorage.getItem('dockflow:illustrator:drawing') ?? 'null'),
      );
    } catch {
      return defaultDrawingOptions();
    }
  });
  const [drawingMode, setDrawingMode] = useState<DrawingMode>('normal');
  const [simplifyGhost, setSimplifyGhost] = useState<Subpath[] | null>(null);
  const [paintOptions, setPaintOptions] = useState<PaintOptions>(() => {
    try {
      return {
        ...defaultPaintOptions(),
        ...JSON.parse(localStorage.getItem('dockflow:illustrator:paint') ?? 'null'),
      };
    } catch {
      return defaultPaintOptions();
    }
  });
  const [paintSelection, setPaintSelection] = useState<{
    groupId: string;
    faceId: string | null;
    edgeId: string | null;
  } | null>(null);
  const [penSession, setPenSession] = useState<{
    anchors: PenAnchorInput[];
    continueFrom?: { nodeId: string; subpathIndex: number; atStart: boolean };
  } | null>(null);
  const [curvatureSession, setCurvatureSession] = useState<{
    points: Vec[];
    corners: number[];
  } | null>(null);
  const [hoverPoint, setHoverPoint] = useState<Vec | null>(null);
  const [strokePreviewState, setStrokePreviewState] = useState<{
    kind: 'pencil' | 'paintbrush' | 'blob' | 'eraser';
    points: Vec[];
    samples: StylusSample[];
  } | null>(null);
  const blendFirstRef = useRef<string | null>(null);
  const docRef = useRef(doc);
  docRef.current = doc;
  const viewRef = useRef(view);
  viewRef.current = view;
  const selectedRef = useRef(selectedId);
  selectedRef.current = selectedId;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Preferences (WorkspacePanel catalogue) applied live to the canvas:
  // keyboardIncrement nudge, canvasColor surround, preciseCursors,
  // antiAliasedArtwork rendering.
  const [vectorPrefs, setVectorPrefs] = useState(loadVectorPreferences);
  useEffect(() => {
    const reload = () => setVectorPrefs(loadVectorPreferences());
    window.addEventListener(VECTOR_PREFERENCES_EVENT, reload);
    return () => window.removeEventListener(VECTOR_PREFERENCES_EVENT, reload);
  }, []);
  const rendererRef = useRef<IllustratorRenderer | null>(null);
  const dragRef = useRef<{
    start: Vec;
    shapeSpec?: ShapeSpec | undefined;
    tilde?: boolean | undefined;
    space?: boolean | undefined;
    lastPoint?: Vec | undefined;
    samples?: StylusSample[] | undefined;
    anchorNodeId?: string | undefined;
    curvatureEdit?: { nodeId: string; anchorIndex: number } | undefined;
    startDoc?: VectorDocument | undefined;
    puppetPin?: number | undefined;
    nodeId?: string | undefined;
    creating?: string | undefined;
    pen?: Vec[] | undefined;
    pressures?: number[] | undefined;
    widthPoint?: { nodeId: string; position: number } | undefined;
    freeTransform?: { handle: FreeTransformHandle; ids: string[] } | undefined;
    shapeWidget?:
      | { nodeId: string; widget: ShapeWidget; startNode: Extract<VectorNode, { kind: 'shape' }> }
      | undefined;
    direct?:
      | {
          kind: 'anchor' | 'handle-in' | 'handle-out' | 'segment';
          ref: AnchorRef;
          refs: AnchorRef[];
        }
      | undefined;
    boundsDrag?:
      | {
          handle: BoundsHandle | 'rotate';
          ids: string[];
          bounds: NonNullable<ReturnType<typeof selectionBoundsOf>>;
        }
      | undefined;
    objectIds?: string[] | undefined;
    recordUndo?: boolean | undefined;
    undoLabel?: string | undefined;
  } | null>(null);
  const undoRef = useRef<{ label: string; document: VectorDocument }[]>([]);
  const redoRef = useRef<{ label: string; document: VectorDocument }[]>([]);
  const pushHistory = (label: string, document: VectorDocument) => {
    undoRef.current.push({ label, document });
    if (undoRef.current.length > 100) undoRef.current.shift();
    redoRef.current = [];
  };

  const listQuery = useQuery({ ...trpc.illustrator.list.queryOptions(), retry: false });
  const createMutation = useMutation(trpc.illustrator.create.mutationOptions());
  const updateMutation = useMutation(trpc.illustrator.update.mutationOptions());

  const commit = useCallback((next: VectorDocument, label = 'Edit') => {
    if (sessionRef.current.readOnly) {
      setStatus('Read-only document: Save As to edit a copy');
      return;
    }
    setSessionFlags((flags) => ({ ...flags, dirty: true }));
    setDoc((prev) => {
      undoRef.current.push({ label, document: prev });
      if (undoRef.current.length > 100) undoRef.current.shift();
      redoRef.current = [];
      return next;
    });
  }, []);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(doc));
  }, [doc]);
  useEffect(() => {
    localStorage.setItem('dockflow:illustrator:drawing', JSON.stringify(drawingOptions));
    localStorage.setItem('dockflow:illustrator:paint', JSON.stringify(paintOptions));
  }, [drawingOptions, paintOptions]);
  // Recovery: offer a snapshot newer than the last explicit save (§1).
  useEffect(() => {
    try {
      const raw = localStorage.getItem('dockflow:illustrator:recovery');
      const offer = recoveryOffer(
        normalizeRecovery(raw ? JSON.parse(raw) : null),
        Number(localStorage.getItem('dockflow:illustrator:last-saved') ?? 0),
      );
      if (offer && window.confirm(`Restore unsaved recovery snapshot of “${offer.name}”?`)) {
        setDoc(offer.document);
        setSessionFlags({ readOnly: false, isCopy: false, dirty: true });
        setStatus('Recovery snapshot restored');
      }
    } catch {
      /* no recovery snapshot */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Autosave + recovery snapshot while dirty (§1).
  useEffect(() => {
    if (!sessionFlags.dirty || sessionFlags.readOnly) return;
    const timer = window.setInterval(() => {
      localStorage.setItem(
        'dockflow:illustrator:recovery',
        JSON.stringify(makeRecoverySnapshot(docRef.current)),
      );
      let settings = defaultAutosave();
      try {
        settings = {
          ...settings,
          ...JSON.parse(localStorage.getItem('dockflow:illustrator:autosave') ?? '{}'),
        };
      } catch {
        /* defaults */
      }
      const session: DocumentSession = {
        documentId: savedId,
        name: docRef.current.name,
        format: 'ai',
        readOnly: sessionRef.current.readOnly,
        isCopy: sessionRef.current.isCopy,
        dirty: sessionRef.current.dirty,
      };
      if (autosaveDue(settings, session, lastSavedAt)) void saveRef.current();
    }, 15_000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionFlags.dirty, sessionFlags.readOnly, savedId, lastSavedAt]);
  useEffect(() => {
    let cancelled = false;
    if (canvasRef.current) {
      IllustratorRenderer.create(canvasRef.current).then((renderer) => {
        if (cancelled) return;
        rendererRef.current = renderer;
        setBackend(renderer.backend);
        renderer.draw(docRef.current, viewRef.current, selectedRef.current);
      });
    }
    return () => {
      cancelled = true;
    };
  }, []);
  useEffect(() => {
    rendererRef.current?.draw(doc, view, selectedId);
  }, [doc, view, selectedId]);
  useEffect(() => {
    const onResize = () => rendererRef.current?.draw(doc, view, selectedId);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [doc, view, selectedId]);

  const selected = doc.nodes.find((n) => n.id === selectedId) ?? null;
  const selection = doc.nodes.filter((n) => selectedIds.includes(n.id));
  const selectOnly = (id: string | null) => {
    setPreviousIds(selectedIds);
    setSelectedId(id);
    setSelectedIds(id ? [id] : []);
    setAnchorSelection([]);
    setSelectedSegment(null);
  };
  const selectMany = (ids: string[]) => {
    setPreviousIds(selectedIds);
    setSelectedIds(ids);
    setSelectedId(ids[ids.length - 1] ?? null);
    setAnchorSelection([]);
    setSelectedSegment(null);
  };
  const applyAppearance = (appearance: Appearance) => {
    if (!selected) return;
    const fill = paintBaseColor(proxyPaint(appearance, 'fill'), doc.swatches);
    commit({
      ...doc,
      recentColors: fill
        ? [fill, ...doc.recentColors.filter((c) => c !== fill)].slice(0, 12)
        : doc.recentColors,
      nodes: doc.nodes.map((n) => (n.id === selected.id ? { ...n, appearance } : n)),
    });
  };
  const applyNode = (node: VectorNode) =>
    commit({ ...doc, nodes: doc.nodes.map((n) => (n.id === node.id ? node : n)) });
  const toCanvas = (event: React.PointerEvent): Vec => {
    const rect = (event.currentTarget as HTMLCanvasElement).getBoundingClientRect();
    let point = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    if (doc.viewPrefs.viewRotation !== 0) {
      point = rotateViewPoint(
        point,
        { x: rect.width / 2, y: rect.height / 2 },
        -doc.viewPrefs.viewRotation,
      );
    }
    return {
      x: (point.x - view.offsetX) / view.scale,
      y: (point.y - view.offsetY) / view.scale,
    };
  };
  const point0 = toCanvas;
  const addNode = (rawNode: VectorNode) => {
    const node = doc.viewPrefs.alignNewObjectsToPixelGrid ? alignNodeToPixelGrid(rawNode) : rawNode;
    const placed = insertWithDrawingMode(
      doc,
      node,
      drawingMode,
      drawingMode === 'normal' ? null : selectedId,
    );
    commit(placed.document);
    if (drawingMode !== 'inside') selectOnly(node.id);
  };
  const currentAppearance = (filled: boolean) =>
    selected
      ? structuredClone(selected.appearance)
      : filled
        ? documentDefaultAppearance(doc)
        : { items: [strokeItem(solidPaint('#1c1c1e'))], opacity: 1 };

  // --- Shape Builder / Live Paint / Shaper (parity §3, slice 15) ---
  const livePaintGroup = selected?.kind === 'group' && selected.livePaint ? selected : null;
  const shaperGroup = selected?.kind === 'group' && selected.shaper ? selected : null;
  const paintServerError = () =>
    setStatus('Shape Builder / Live Paint needs sign-in (server Clipper2)');
  const runShapeBuilder = async (gesture: Vec[], alt: boolean, shift: boolean) => {
    const operands = selection.length ? selection : doc.nodes;
    if (alt && shift) {
      const picked = pickPaintAt(doc, gesture[0]);
      const color = picked ? paintBaseColor(picked, doc.swatches) : null;
      if (color) {
        setPaintOptions({ ...paintOptions, fillColor: color });
        setStatus(`Picked fill ${color}`);
      } else setStatus('No fill to pick there');
      return;
    }
    try {
      const result = await client.illustrator.shapeBuilder.mutate({
        document: doc as never,
        ids: operands.map((n) => n.id),
        gesture,
        mode: alt ? 'delete' : 'merge',
        fill: solidPaint(paintOptions.fillColor),
        gap: paintOptions.builderGap,
      });
      if (!result.mergedFaces) {
        setStatus('Shape Builder: drag across faces of selected shapes');
        return;
      }
      commit(result.document as VectorDocument);
      selectMany(result.nodeIds);
      setStatus(
        alt ? 'Shape Builder: face deleted' : `Shape Builder: merged ${result.mergedFaces} faces`,
      );
    } catch {
      paintServerError();
    }
  };
  const makeLivePaintFromSelection = async () => {
    const operands = selection.length ? selection : doc.nodes;
    try {
      const result = await client.illustrator.livePaintMake.mutate({
        document: doc as never,
        ids: operands.map((n) => n.id),
        gapSize: paintOptions.gapSize,
        gap: paintOptions.gap,
      });
      if (result.groupId) {
        commit(result.document as VectorDocument);
        selectOnly(result.groupId);
        setStatus('Live Paint group created: click faces to fill, edges to stroke');
      } else setStatus('Live Paint: select overlapping artwork first');
    } catch {
      paintServerError();
    }
  };
  const livePaintClick = async (point: Vec) => {
    try {
      let document = doc;
      let groupId = livePaintGroup?.id ?? null;
      if (!groupId) {
        const hit = hitNode(doc, point);
        const operands =
          selection.length >= 2
            ? selection
            : doc.nodes.filter((n) => {
                if (!hit) return false;
                const a = nodeBounds(n);
                const b = nodeBounds(hit);
                return (
                  a.x < b.x + b.width &&
                  a.x + a.width > b.x &&
                  a.y < b.y + b.height &&
                  a.y + a.height > b.y
                );
              });
        if (operands.length < 1) {
          setStatus('Live Paint: click overlapping artwork');
          return;
        }
        const made = await client.illustrator.livePaintMake.mutate({
          document: doc as never,
          ids: operands.map((n) => n.id),
          gapSize: paintOptions.gapSize,
          gap: paintOptions.gap,
        });
        if (!made.groupId) return;
        document = made.document as VectorDocument;
        groupId = made.groupId;
      }
      const hit = livePaintHit(document, groupId, point, 6 / view.scale);
      const result = hit.edgeId
        ? await client.illustrator.livePaintPaintEdge.mutate({
            document: document as never,
            groupId,
            edgeId: hit.edgeId,
            stroke: solidPaint(paintOptions.fillColor),
          })
        : await client.illustrator.livePaintPaintFace.mutate({
            document: document as never,
            groupId,
            point,
            fill: solidPaint(paintOptions.fillColor),
          });
      commit(result.document as VectorDocument);
      selectOnly(groupId);
      setStatus(hit.edgeId ? 'Live Paint edge stroked' : 'Live Paint face filled');
    } catch {
      paintServerError();
    }
  };
  const livePaintSelectClick = (point: Vec) => {
    const group =
      livePaintGroup ??
      doc.nodes.find(
        (n) =>
          n.kind === 'group' &&
          n.livePaint &&
          livePaintHit(doc, n.id, point, 6 / view.scale).faceId,
      );
    if (!group || group.kind !== 'group') {
      setStatus('Live Paint Selection: click a Live Paint group face or edge');
      return;
    }
    const hit = livePaintHit(doc, group.id, point, 6 / view.scale);
    setPaintSelection({ groupId: group.id, ...hit });
    selectOnly(group.id);
    setStatus(
      hit.edgeId
        ? 'Live Paint edge selected'
        : hit.faceId
          ? 'Live Paint face selected'
          : 'Nothing there',
    );
  };
  const recolourPaintSelection = async () => {
    if (!paintSelection) return;
    try {
      const result = paintSelection.edgeId
        ? await client.illustrator.livePaintPaintEdge.mutate({
            document: doc as never,
            groupId: paintSelection.groupId,
            edgeId: paintSelection.edgeId,
            stroke: solidPaint(paintOptions.fillColor),
          })
        : await client.illustrator.livePaintPaintFace.mutate({
            document: doc as never,
            groupId: paintSelection.groupId,
            faceId: paintSelection.faceId ?? undefined,
            fill: solidPaint(paintOptions.fillColor),
          });
      commit(result.document as VectorDocument);
      setStatus('Recoloured');
    } catch {
      paintServerError();
    }
  };
  const shaperScribbleGesture = async (points: Vec[]): Promise<boolean> => {
    // Scribble over a Shaper group, or over plain shapes (grouped first).
    const group =
      shaperGroup ??
      doc.nodes.find(
        (n) =>
          n.kind === 'group' &&
          n.shaper &&
          points.some((p) => {
            const b = nodeBounds(n);
            return p.x >= b.x && p.x <= b.x + b.width && p.y >= b.y && p.y <= b.y + b.height;
          }),
      );
    try {
      let document = doc;
      let groupId = group?.id ?? null;
      if (!groupId) {
        const touched = doc.nodes.filter((n) => {
          const b = nodeBounds(n);
          return points.some(
            (p) => p.x >= b.x && p.x <= b.x + b.width && p.y >= b.y && p.y <= b.y + b.height,
          );
        });
        if (!touched.length) return false;
        const made = await client.illustrator.shaperGroup.mutate({
          document: doc as never,
          ids: touched.map((n) => n.id),
        });
        if (!made.groupId) return false;
        document = made.document as VectorDocument;
        groupId = made.groupId;
      }
      const result = await client.illustrator.shaperScribble.mutate({
        document: document as never,
        groupId,
        points,
      });
      if (result.action === 'none') return false;
      commit(result.document as VectorDocument);
      selectOnly(groupId);
      setStatus(result.action === 'combine' ? 'Shaper: shapes combined' : 'Shaper: region deleted');
      return true;
    } catch {
      paintServerError();
      return true;
    }
  };
  const snappedPoint = (point: Vec): Vec =>
    snapDrawingPointComplete(doc, point, {
      tolerance: 6 / view.scale,
      snapToPoint: drawingOptions.snapToPoint,
      snapToGrid: doc.viewPrefs.snapToGrid,
      gridSpacing: doc.viewPrefs.gridSpacing,
      snapToPixel: doc.viewPrefs.snapToPixel,
      snapToGlyph: drawingOptions.snapToGlyph,
      snapToIntersection: drawingOptions.snapToIntersection,
      snapToTangent: drawingOptions.snapToTangent,
    }).point;
  const selectionBounds = () => {
    const nodes = selection.length ? selection : selected ? [selected] : [];
    if (!nodes.length) return null;
    const boxes = nodes.map((n) =>
      nodeBounds(n, doc.viewPrefs.usePreviewBounds ? 'preview' : 'geometric'),
    );
    const x = Math.min(...boxes.map((b) => b.x));
    const y = Math.min(...boxes.map((b) => b.y));
    return {
      x,
      y,
      width: Math.max(...boxes.map((b) => b.x + b.width)) - x,
      height: Math.max(...boxes.map((b) => b.y + b.height)) - y,
    };
  };
  const ToolKind: Partial<Record<Tool, PrimitiveKind>> = {
    rect: 'rectangle',
    'rounded-rect': 'rounded-rectangle',
    ellipse: 'ellipse',
    line: 'line',
    polygon: 'polygon',
    star: 'star',
    arc: 'arc',
    spiral: 'spiral',
    'grid-rect': 'rectangular-grid',
    'grid-polar': 'polar-grid',
    flare: 'flare',
  };
  const shapeNode = (
    creating: string,
    start: Vec,
    end: Vec,
    event: React.PointerEvent,
    spec?: ShapeSpec,
  ): VectorNode => {
    const kind = ToolKind[creating as Tool] ?? 'rectangle';
    const constrainedEnd = kind === 'line' && event.shiftKey ? constrainAngle(start, end) : end;
    const bounds =
      kind === 'star' && spec?.frozenBounds
        ? spec.frozenBounds
        : dragShapeBounds(start, constrainedEnd, {
            fromCentre: event.altKey,
            constrain: event.shiftKey && kind !== 'line',
          });
    const starRatio =
      kind === 'star'
        ? (spec?.starInnerRatio ?? starCreationRatio(spec?.sides ?? 5, { alt: event.altKey }))
        : undefined;
    return createShapeNode(
      {
        kind,
        sides: kind === 'star' ? 5 : 6,
        cornerRadius: kind === 'rounded-rectangle' ? 16 : undefined,
        ...spec,
        ...bounds,
        ...(starRatio !== undefined ? { starInnerRatio: starRatio } : {}),
        ...(kind === 'line'
          ? {
              x: start.x,
              y: start.y,
              width: constrainedEnd.x - start.x,
              height: constrainedEnd.y - start.y,
            }
          : {}),
      },
      selected?.appearance ? structuredClone(selected.appearance) : defaultAppearance(),
      newId,
    );
  };

  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const point = toCanvas(event);
    (event.currentTarget as HTMLCanvasElement).setPointerCapture(event.pointerId);
    if (tool === 'free-transform') {
      const bounds = selectionBounds();
      const tol = 10 / view.scale;
      const handle = bounds
        ? freeTransformHandles(bounds).find(
            (h) => Math.hypot(h.point.x - point.x, h.point.y - point.y) <= tol,
          )
        : undefined;
      const rotateCorner =
        bounds && !handle
          ? freeTransformHandles(bounds)
              .filter((h) => h.handle.length === 2)
              .find((h) => Math.hypot(h.point.x - point.x, h.point.y - point.y) <= tol * 2.2)
          : undefined;
      if (bounds && (handle || rotateCorner)) {
        dragRef.current = {
          start: point,
          startDoc: doc,
          freeTransform: {
            handle: handle
              ? handle.handle
              : (`rotate-${rotateCorner?.handle}` as FreeTransformHandle),
            ids: (selection.length ? selection : selected ? [selected] : []).map((n) => n.id),
          },
        };
        setStatus(
          handle
            ? 'Free Transform: Shift proportional · Alt from centre · Ctrl shear/distort'
            : 'Free Transform: rotate (Shift = 15° steps)',
        );
      } else {
        const hit = hitNode(doc, point);
        if (hit) {
          selectOnly(hit.id);
          setStatus('Free Transform: drag a handle (outside a corner rotates)');
        } else setStatus('Free Transform: select artwork first');
      }
    } else if (tool === 'slice') {
      dragRef.current = { start: snappedPoint(point), creating: 'slice-new' };
      setStatus('Slice: drag a region (Shift square, Alt from centre)');
    } else if (tool === 'artboard') {
      const hitBoard = [...doc.artboards]
        .reverse()
        .find(
          (b) =>
            point.x >= b.x &&
            point.x <= b.x + b.width &&
            point.y >= b.y &&
            point.y <= b.y + b.height,
        );
      if (hitBoard && event.altKey) {
        commit(
          duplicateArtboard(doc, hitBoard.id, {
            copyArtwork: true,
            offset: { x: hitBoard.width + 40, y: 0 },
          }),
        );
        setStatus(`Duplicated ${hitBoard.name} with artwork`);
      } else if (hitBoard) {
        commit({ ...doc, activeArtboardId: hitBoard.id });
        dragRef.current = { start: point, creating: `artboard-move:${hitBoard.id}`, startDoc: doc };
      } else {
        dragRef.current = { start: snappedPoint(point), creating: 'artboard-new' };
      }
    } else if (tool === 'blend') {
      const hit = hitNode(doc, point);
      if (!hit) {
        setStatus('Blend tool: click the first object');
      } else if (!blendFirstRef.current) {
        blendFirstRef.current = hit.id;
        selectOnly(hit.id);
        setStatus('Blend tool: click the second object');
      } else if (hit.id !== blendFirstRef.current) {
        const next = makeBlend(doc, [blendFirstRef.current, hit.id], defaultBlend());
        commit(next);
        const blend = next.nodes.find((n) => n.kind === 'group' && n.blend);
        if (blend) selectOnly(blend.id);
        blendFirstRef.current = null;
        setSidebarTab('effects');
        setStatus('Blend made');
      }
    } else if (tool === 'warp' || tool === 'reshape') {
      dragRef.current = { start: point, startDoc: doc };
    } else if (tool === 'puppet') {
      const hit = hitNode(doc, point);
      if (hit) {
        const bounds = nodeBounds(hit);
        const pin = {
          x: bounds.width ? (point.x - bounds.x) / bounds.width : 0.5,
          y: bounds.height ? (point.y - bounds.y) / bounds.height : 0.5,
        };
        const existing = (hit.appearance.effects ?? []).find((e) => e.kind === 'puppet-warp');
        let next: VectorDocument;
        let pinIndex: number;
        if (existing && existing.kind === 'puppet-warp') {
          pinIndex = existing.pins.length;
          next = {
            ...doc,
            nodes: doc.nodes.map((n) =>
              n.id === hit.id
                ? {
                    ...n,
                    appearance: {
                      ...n.appearance,
                      effects: (n.appearance.effects ?? []).map((e) =>
                        e.id === existing.id && e.kind === 'puppet-warp'
                          ? { ...e, pins: [...e.pins, { from: pin, to: pin }] }
                          : e,
                      ),
                    },
                  }
                : n,
            ),
          };
        } else {
          pinIndex = 0;
          const effect = defaultEffect('puppet-warp');
          if (effect.kind === 'puppet-warp') effect.pins = [{ from: pin, to: pin }];
          next = applyEffectToSelection(doc, [hit.id], effect);
        }
        selectOnly(hit.id);
        setSidebarTab('effects');
        dragRef.current = { start: point, nodeId: hit.id, startDoc: doc, puppetPin: pinIndex };
        setDoc(next);
        setStatus('Puppet pin placed — drag to warp');
      } else {
        setStatus('Puppet Warp: click artwork to place a pin');
      }
    } else if (tool === 'gradient' || tool === 'mesh') {
      const hit = hitNode(doc, point) ?? selected;
      if (!hit) {
        setStatus(
          tool === 'gradient' ? 'Gradient: click artwork, then drag' : 'Mesh: click artwork',
        );
      } else {
        selectOnly(hit.id);
        const item = hit.appearance.items.find((i) => i.kind === 'fill') ?? hit.appearance.items[0];
        const paint = item?.paint.type === 'gradient' ? item.paint : null;
        if (tool === 'gradient') {
          const base = paint ?? defaultGradientPaint();
          const withPaint = paint ? doc : setGradientOnNode(doc, hit.id, item?.id ?? null, base);
          dragRef.current = {
            start: point,
            creating: 'gradient',
            nodeId: hit.id,
            startDoc: withPaint,
          };
          setDoc(withPaint);
          setStatus('Gradient: drag to set the vector (annotator shows stops/midpoints)');
        } else if (paint?.gradientType === 'mesh' && paint.mesh) {
          const bounds = nodeBounds(hit);
          const u = bounds.width ? (point.x - bounds.x) / bounds.width : 0.5;
          const v = bounds.height ? (point.y - bounds.y) / bounds.height : 0.5;
          const nearest = paint.mesh.points
            .map((mp) => ({ mp, d: Math.hypot(mp.x - u, mp.y - v) }))
            .sort((a, b) => a.d - b.d)[0];
          if (nearest && nearest.d < 0.08) {
            dragRef.current = {
              start: point,
              creating: `mesh-point:${nearest.mp.id}`,
              nodeId: hit.id,
              startDoc: doc,
            };
            setStatus('Mesh: drag point (colour in Appearance → Gradient)');
          } else {
            const next = meshPointOp(meshPointOp(paint, { kind: 'add-row' }), { kind: 'add-col' });
            commit(setGradientOnNode(doc, hit.id, item?.id ?? null, next), 'Add mesh lines');
            setStatus('Mesh: row + column added; drag points, colour them in Appearance');
          }
        } else {
          const base = paint ?? defaultGradientPaint();
          commit(
            setGradientOnNode(doc, hit.id, item?.id ?? null, createGradientMesh(base, 2, 2)),
            'Create gradient mesh',
          );
          setStatus('Gradient mesh created (2×2); click to add lines, drag points');
        }
      }
    } else if (tool === 'eyedropper') {
      const hit = hitNode(doc, point);
      if (hit && selected && hit.id !== selected.id) {
        if (event.altKey) {
          applyNode({ ...selected, appearance: cloneAppearance(hit.appearance) });
          setStatus(`Appearance copied from ${hit.name}`);
        } else {
          const colour = paintBaseColor(proxyPaint(hit.appearance, 'fill'), doc.swatches);
          if (colour)
            applyAppearance(setProxyPaint(selected.appearance, 'fill', solidPaint(colour)));
          setStatus(colour ? `Sampled ${colour}` : 'Nothing to sample');
        }
      } else if (hit) {
        selectOnly(hit.id);
        setStatus(`Eyedropper: ${hit.name} (Alt-click artwork to apply its appearance)`);
      }
    } else if (tool === 'scissors') {
      const snapped = snappedPoint(point);
      const hit = hitNode(doc, snapped);
      const pieces = hit ? scissorsCut(hit, snapped) : null;
      if (hit && pieces) {
        commit({
          ...doc,
          nodes: [...doc.nodes.filter((n) => n.id !== hit.id), ...pieces],
        });
        selectOnly(pieces[0].id);
        setStatus('Cut with scissors');
      }
    } else if (tool === 'add-anchor' || tool === 'delete-anchor' || tool === 'anchor-point') {
      const snapped = snappedPoint(point);
      const tol = 12 / view.scale;
      const candidate = [...doc.nodes]
        .reverse()
        .find(
          (n) =>
            (n.kind === 'path' || n.kind === 'shape') &&
            n.visible &&
            !n.locked &&
            nearestAnchor(nodeSubpaths(n), snapped, tol * 2),
        );
      const target = candidate ?? hitNode(doc, snapped);
      if (target && (target.kind === 'path' || target.kind === 'shape')) {
        if (tool === 'anchor-point') {
          dragRef.current = { start: snapped, anchorNodeId: target.id };
        } else {
          const next =
            tool === 'add-anchor'
              ? addAnchorAtPoint(target, snapped, tol * 2)
              : deleteAnchorAtPoint(target, snapped, tol);
          if (next) {
            commit({ ...doc, nodes: doc.nodes.map((n) => (n.id === target.id ? next : n)) });
            selectOnly(target.id);
            setStatus(tool === 'add-anchor' ? 'Anchor added' : 'Anchor deleted');
          } else setStatus('No anchor or segment there');
        }
      } else setStatus('Click a path');
    } else if (
      tool === 'smooth' ||
      tool === 'path-eraser' ||
      tool === 'join' ||
      tool === 'blob' ||
      tool === 'eraser' ||
      tool === 'knife'
    ) {
      dragRef.current = {
        start: point,
        pen: [point],
        samples: [
          {
            pressure: event.pressure || 0.5,
            tiltX: event.tiltX,
            tiltY: event.tiltY,
            rotation: event.twist,
          },
        ],
      };
    } else if (tool === 'paintbrush') {
      dragRef.current = { start: point, pen: [point], pressures: [event.pressure || 0.5] };
    } else if (tool === 'symbolism') {
      const result = applySymbolismTool(doc, symbolismTool, point, {
        ...symbolism,
        symbolId: currentSymbolId ?? undefined,
        color: '#e03131',
      });
      commit(result.document);
      if (result.setId) selectOnly(result.setId);
      setStatus(`Symbolism: ${symbolismTool}`);
    } else if (tool === 'width') {
      widthToolDown(point, event);
    } else if (tool === 'live-paint') {
      void livePaintClick(point);
    } else if (tool === 'live-paint-select') {
      livePaintSelectClick(point);
    } else if (tool === 'pencil' || tool === 'shaper' || tool === 'shape-builder') {
      dragRef.current = {
        start: point,
        pen: [point],
        pressures: [event.pressure || 0.5],
        samples: [
          {
            pressure: event.pressure || 0.5,
            tiltX: event.tiltX,
            tiltY: event.tiltY,
            rotation: event.twist,
          },
        ],
      };
    } else if (tool === 'curvature') {
      const snapped = snappedPoint(point);
      if (!curvatureSession) {
        // Edit an existing path: drag a point, Alt-click removes it.
        const candidate = [...doc.nodes]
          .reverse()
          .find(
            (n) =>
              n.kind === 'path' &&
              n.visible &&
              !n.locked &&
              nearestAnchor(n.subpaths, snapped, 10 / view.scale),
          );
        if (candidate?.kind === 'path') {
          const hit = nearestAnchor(candidate.subpaths, snapped, 10 / view.scale);
          if (hit && event.altKey) {
            const next = editCurvaturePath(candidate, hit.subpathIndex, {
              action: 'remove',
              anchorIndex: hit.anchorIndex,
            });
            if (next) {
              commit({ ...doc, nodes: doc.nodes.map((n) => (n.id === candidate.id ? next : n)) });
              setStatus('Curvature point removed');
            }
            return;
          }
          if (hit && event.detail === 2) {
            const next = editCurvaturePath(candidate, hit.subpathIndex, {
              action: 'corner',
              anchorIndex: hit.anchorIndex,
            });
            if (next)
              commit({ ...doc, nodes: doc.nodes.map((n) => (n.id === candidate.id ? next : n)) });
            return;
          }
          if (hit) {
            dragRef.current = {
              start: snapped,
              curvatureEdit: { nodeId: candidate.id, anchorIndex: hit.anchorIndex },
            };
            selectOnly(candidate.id);
            return;
          }
        }
        setCurvatureSession({ points: [snapped], corners: [] });
      } else if (event.detail === 2) {
        const idx = curvatureSession.points.findIndex(
          (pt) => Math.hypot(pt.x - snapped.x, pt.y - snapped.y) <= 10 / view.scale,
        );
        if (idx >= 0)
          setCurvatureSession({
            ...curvatureSession,
            corners: curvatureSession.corners.includes(idx)
              ? curvatureSession.corners.filter((i) => i !== idx)
              : [...curvatureSession.corners, idx],
          });
        else finishCurvature();
      } else {
        setCurvatureSession({
          ...curvatureSession,
          points: [...curvatureSession.points, snapped],
        });
      }
    } else if (tool === 'magic-wand') {
      const hit = hitNode(doc, point);
      if (hit) {
        const ids = magicWand(doc, hit.id);
        selectMany(ids);
        setStatus(`Magic Wand: ${ids.length} selected`);
      }
    } else if (
      (tool === 'select' || tool === 'direct') &&
      selected?.kind === 'shape' &&
      hitShapeWidget(selected, point, 10 / view.scale)
    ) {
      const widget = hitShapeWidget(selected, point, 10 / view.scale) as ShapeWidget;
      dragRef.current = {
        start: point,
        startDoc: doc,
        shapeWidget: { nodeId: selected.id, widget, startNode: structuredClone(selected) },
      };
      setStatus(`Live Shape: ${widget.label}`);
    } else if (tool === 'direct') {
      const directHit = directHitTest(doc, point, 8 / view.scale);
      if (directHit) {
        const nodeIds = [directHit.ref.nodeId];
        setSelectedId(directHit.ref.nodeId);
        setSelectedIds(nodeIds);
        if (directHit.kind === 'anchor') {
          const already = anchorSelection.some(
            (r) =>
              r.nodeId === directHit.ref.nodeId &&
              r.subpath === directHit.ref.subpath &&
              r.anchor === directHit.ref.anchor,
          );
          const refs = event.shiftKey
            ? toggleAnchorRefs(anchorSelection, [directHit.ref])
            : already
              ? anchorSelection
              : [directHit.ref];
          setAnchorSelection(refs);
          setSelectedSegment(null);
          dragRef.current = {
            start: point,
            startDoc: doc,
            direct: { kind: 'anchor', ref: directHit.ref, refs },
            undoLabel: 'Move anchors',
          };
          setStatus(`Direct Selection: ${refs.length} anchor${refs.length === 1 ? '' : 's'}`);
        } else if (directHit.kind === 'segment') {
          setSelectedSegment(directHit.ref);
          setAnchorSelection([]);
          dragRef.current = {
            start: point,
            startDoc: doc,
            direct: { kind: 'segment', ref: directHit.ref, refs: [directHit.ref] },
            undoLabel: 'Move segment',
          };
          setStatus('Direct Selection: segment (drag to move, Delete removes it)');
        } else {
          setAnchorSelection([directHit.ref]);
          setSelectedSegment(null);
          dragRef.current = {
            start: point,
            startDoc: doc,
            direct: { kind: directHit.kind, ref: directHit.ref, refs: [directHit.ref] },
            undoLabel: 'Move direction handle',
          };
          setStatus('Direct Selection: direction handle (Alt breaks smooth mirroring)');
        }
      } else {
        const hit = hitNode(doc, point);
        if (hit) {
          selectOnly(hit.id);
          dragRef.current = {
            start: point,
            startDoc: doc,
            nodeId: hit.id,
            objectIds: [hit.id],
            undoLabel: 'Move object',
          };
          setStatus(`Direct Selection: ${hit.name}`);
        } else {
          if (!event.shiftKey) {
            setAnchorSelection([]);
            setSelectedSegment(null);
            selectOnly(null);
          }
          dragRef.current = { start: point, creating: 'direct-marquee' };
        }
      }
    } else if (tool === 'group-select') {
      const candidates = flattenNodes(doc)
        .filter((f) => f.selectable)
        .map((f) => ({ f, b: nodeBounds(f.node) }))
        .filter(
          ({ b }) =>
            point.x >= b.x &&
            point.x <= b.x + b.width &&
            point.y >= b.y &&
            point.y <= b.y + b.height,
        )
        .sort((a, b) => a.b.width * a.b.height - b.b.width * b.b.height);
      const deepest = candidates[0]?.f.node;
      if (deepest) {
        const id = groupSelectionAscend(doc, deepest.id, selectedId);
        selectOnly(id);
        setStatus('Group Selection: click again to ascend');
      }
    } else if (tool === 'lasso') {
      dragRef.current = { start: point, pen: [point] };
    } else if (tool === 'select') {
      const bounds = selectionBoundsOf(doc, selectedIds);
      const boundsHit = bounds ? boundingBoxHit(bounds, point, 8 / view.scale) : null;
      if (bounds && boundsHit && !event.shiftKey) {
        dragRef.current = {
          start: point,
          startDoc: doc,
          boundsDrag: { handle: boundsHit, ids: [...selectedIds], bounds },
          undoLabel:
            boundsHit === 'rotate'
              ? 'Rotate selection'
              : event.ctrlKey || event.metaKey
                ? 'Shear selection'
                : 'Resize selection',
        };
        setStatus(
          boundsHit === 'rotate'
            ? 'Rotate (Shift = 15° steps)'
            : 'Resize (Shift proportional, Alt from centre, Ctrl side = shear)',
        );
        return;
      }
      const hit = hitNode(doc, point);
      if (event.detail === 2 && hit?.kind === 'symbol') {
        editSymbol(hit.symbolId);
        return;
      }
      if (event.detail === 2 && hit?.kind === 'group') {
        editGroup(hit.id, 'contents');
        return;
      }
      if (event.shiftKey && hit) {
        setSelectedIds((ids) =>
          ids.includes(hit.id) ? ids.filter((id) => id !== hit.id) : [...ids, hit.id],
        );
        setSelectedId(hit.id);
        dragRef.current = {
          start: point,
          startDoc: doc,
          nodeId: hit.id,
          objectIds: selectedIds.includes(hit.id) ? selectedIds : [hit.id],
          undoLabel: 'Move selection',
        };
      } else if (hit && event.altKey) {
        const ids = selectedIds.includes(hit.id) ? selectedIds : [hit.id];
        const pasted = pasteClipboard(doc, copyNodes(doc, ids), 'in-place');
        commit(pasted.document);
        selectMany(pasted.nodeIds);
        dragRef.current = {
          start: point,
          startDoc: pasted.document,
          nodeId: pasted.nodeIds[0],
          objectIds: pasted.nodeIds,
          recordUndo: false,
          undoLabel: 'Alt-drag copy',
        };
        setStatus('Alt-drag copy');
      } else if (hit) {
        const ids = selectedIds.includes(hit.id) ? selectedIds : [hit.id];
        if (!selectedIds.includes(hit.id)) selectOnly(hit.id);
        dragRef.current = {
          start: point,
          startDoc: doc,
          nodeId: hit.id,
          objectIds: ids,
          undoLabel: ids.length > 1 ? 'Move selection' : 'Move object',
        };
      } else {
        dragRef.current = { start: point, creating: 'marquee' };
      }
    } else if (tool === 'pen') {
      const snapped = snappedPoint(point);
      if (event.detail === 2 && penSession && penSession.anchors.length > 1) {
        finishPen(false);
        return;
      }
      if (
        penSession &&
        penSession.anchors.length > 2 &&
        Math.hypot(
          snapped.x - penSession.anchors[0].point.x,
          snapped.y - penSession.anchors[0].point.y,
        ) <=
          8 / view.scale
      ) {
        finishPen(true);
        return;
      }
      if (event.altKey && !penSession) {
        const candidate = [...doc.nodes]
          .reverse()
          .find(
            (n) =>
              (n.kind === 'path' || n.kind === 'shape') &&
              nearestAnchor(nodeSubpaths(n), snapped, 10 / view.scale),
          );
        if (candidate) {
          const next = convertAnchorAtPoint(candidate, snapped, undefined, 10 / view.scale);
          if (next) {
            commit({ ...doc, nodes: doc.nodes.map((n) => (n.id === candidate.id ? next : n)) });
            setStatus('Anchor converted');
          }
          return;
        }
      }
      if (!penSession) {
        const endpoint = findOpenEndpoint(doc, snapped, 8 / view.scale);
        if (endpoint) {
          setPenSession({
            anchors: [],
            continueFrom: {
              nodeId: endpoint.nodeId,
              subpathIndex: endpoint.subpathIndex,
              atStart: endpoint.atStart,
            },
          });
          setStatus('Continuing path — click to add anchors, Enter to finish');
          return;
        }
        setPenSession({ anchors: [] });
      }
      dragRef.current = { start: snapped, creating: 'pen-anchor' };
    } else if (tool === 'type-path') {
      const hit = hitNode(doc, point);
      const text = hit ? window.prompt('Type on path text') : null;
      if (hit && text) void addTextOnPath(text, hit);
      else if (!hit) setStatus('Type on a Path: click a path or shape');
    } else if (tool === 'type-vertical') {
      const text = window.prompt('Vertical type text');
      if (text) void addText(text, snappedPoint(point), { mode: 'vertical' });
    } else if (tool === 'text') {
      dragRef.current = { start: snappedPoint(point), creating: 'text-area' };
    } else {
      dragRef.current = {
        start: snappedPoint(point),
        creating: tool,
        shapeSpec: {
          kind: ToolKind[tool] ?? 'rectangle',
          sides: tool === 'star' ? 5 : 6,
          cornerRadius: 16,
        },
        lastPoint: point,
      };
    }
  };
  const finishPen = (closed: boolean) => {
    const session = penSession;
    setPenSession(null);
    dragRef.current = null;
    if (!session || session.anchors.length === 0) return;
    if (session.continueFrom) {
      const node = doc.nodes.find((n) => n.id === session.continueFrom?.nodeId);
      if (node) {
        const next = continuePenPath(
          node,
          session.continueFrom.subpathIndex,
          session.continueFrom.atStart,
          session.anchors,
          8 / view.scale,
        );
        commit({ ...doc, nodes: doc.nodes.map((n) => (n.id === node.id ? next : n)) });
        selectOnly(node.id);
        setStatus('Path continued');
      }
      return;
    }
    if (session.anchors.length < 2) return;
    addNode({
      kind: 'path',
      id: newId(),
      name: 'Path',
      subpaths: [buildPenSubpath(session.anchors, closed)],
      appearance: currentAppearance(false),
      visible: true,
      locked: false,
    });
    setStatus(closed ? 'Closed path' : 'Path');
  };

  const finishCurvature = () => {
    const session = curvatureSession;
    setCurvatureSession(null);
    if (!session || session.points.length < 2) return;
    addNode({
      kind: 'path',
      id: newId(),
      name: 'Curvature path',
      subpaths: [curvatureSubpath(session.points, session.corners, false)],
      appearance: currentAppearance(false),
      visible: true,
      locked: false,
    });
    setStatus('Curvature path');
  };
  const finishFreehand = (points: Vec[], kind: 'pencil' | 'shaper', pressures: number[] = []) => {
    if (kind === 'pencil') {
      if (drawingOptions.pencilEditSelected && selected?.kind === 'path') {
        const edited = editPathWithPencil(selected, points, drawingOptions.pencilEditRange);
        if (edited) {
          commit({ ...doc, nodes: doc.nodes.map((n) => (n.id === selected.id ? edited : n)) });
          setStatus('Pencil edited selected path');
          return;
        }
      }
      const { subpath, closed } = pencilSubpath(points, drawingOptions, 12 / view.scale);
      const appearance = currentAppearance(closed || drawingOptions.pencilFillNew);
      // Stylus pressure width: variable-width profile on the stroke.
      if (drawingOptions.pencilPressureWidth && pressures.length > 1) {
        appearance.items = appearance.items.map((item) =>
          item.kind === 'stroke' && item.stroke
            ? {
                ...item,
                stroke: {
                  ...item.stroke,
                  widthPoints: pencilWidthPoints(
                    points,
                    pressures,
                    item.stroke.weight,
                    Math.max(drawingOptions.pressureVariation, 60),
                  ),
                  pressureSamples: pressures,
                },
              }
            : item,
        );
      }
      const node: VectorNode = {
        kind: 'path',
        id: newId(),
        name: 'Pencil path',
        subpaths: [subpath],
        appearance,
        visible: true,
        locked: false,
      };
      addNode(node);
      if (!drawingOptions.pencilKeepSelected) selectOnly(null);
      setStatus(closed ? 'Pencil closed path' : 'Pencil path');
      return;
    }
    const close =
      points.length > 3 &&
      Math.hypot(
        points[0].x - points[points.length - 1].x,
        points[0].y - points[points.length - 1].y,
      ) <
        12 / view.scale;
    if (close) {
      const recognised = recogniseShape(points);
      const xs = points.map((pt) => pt.x);
      const ys = points.map((pt) => pt.y);
      const recognisedNode: VectorNode = {
        kind: 'shape',
        id: newId(),
        name: recognised.shape,
        shape: recognised.shape,
        x: Math.min(...xs),
        y: Math.min(...ys),
        width: Math.max(...xs) - Math.min(...xs),
        height: Math.max(...ys) - Math.min(...ys),
        sides: recognised.sides || 6,
        appearance: currentAppearance(true),
        visible: true,
        locked: false,
      };
      const existingGroup = doc.nodes.find(
        (n) =>
          n.kind === 'group' &&
          n.shaper &&
          recognisedNode.kind === 'shape' &&
          (() => {
            const b = nodeBounds(n);
            return (
              recognisedNode.x < b.x + b.width &&
              recognisedNode.x + recognisedNode.width > b.x &&
              recognisedNode.y < b.y + b.height &&
              recognisedNode.y + recognisedNode.height > b.y
            );
          })(),
      );
      if (existingGroup?.kind === 'group') {
        commit({
          ...doc,
          nodes: doc.nodes.map((n) =>
            n.id === existingGroup.id
              ? { ...existingGroup, children: [...existingGroup.children, recognisedNode] }
              : n,
          ),
        });
        selectOnly(existingGroup.id);
      } else {
        void client.illustrator.shaperGroup
          .mutate({
            document: { ...doc, nodes: [...doc.nodes, recognisedNode] } as never,
            ids: [recognisedNode.id],
          })
          .then((result) => {
            if (result.groupId) {
              commit(result.document as VectorDocument);
              selectOnly(result.groupId);
            } else addNode(recognisedNode);
          })
          .catch(() => addNode(recognisedNode));
      }
      setStatus(`Shaper recognised ${recognised.shape}`);
      return;
    }
    // Open scribble across shapes: combine/delete via the Shaper group.
    void shaperScribbleGesture(points).then((handled) => {
      if (!handled) setStatus('Shaper: draw a closed shape, or scribble across shapes');
    });
  };
  const finishDrawingStroke = (
    toolId: Tool,
    points: Vec[],
    samples: StylusSample[],
    alt: boolean,
  ) => {
    const radius = drawingOptions.brushSize / 2;
    if (toolId === 'join') {
      const result = joinWithBrush(doc, points, radius);
      if (result.joinedIds.length) {
        commit(result.document);
        selectOnly(result.joinedIds[0]);
        setStatus('Joined');
      } else setStatus('Join: brush over two endpoints');
      return;
    }
    if (toolId === 'eraser') {
      commit(eraserStroke(doc, points, drawingOptions, samples));
      setStatus('Erased');
      return;
    }
    if (toolId === 'blob') {
      const blob: VectorNode = {
        kind: 'path',
        id: newId(),
        name: 'Blob brush',
        subpaths: [blobOutline(points, drawingOptions, samples)],
        appearance: currentAppearance(true),
        visible: true,
        locked: false,
      };
      if (drawingMode !== 'normal') {
        addNode(blob);
      } else {
        const merged = mergeBlob(doc, blob);
        commit(merged.document);
        selectOnly(merged.mergedInto ?? blob.id);
        setStatus(merged.mergedInto ? 'Blob merged' : 'Blob brush');
      }
      return;
    }
    const target =
      (selected && (selected.kind === 'path' || selected.kind === 'shape') ? selected : null) ??
      hitNode(doc, points[0]) ??
      hitNode(doc, points[Math.floor(points.length / 2)]);
    if (!target) {
      setStatus('Drag over artwork');
      return;
    }
    if (toolId === 'smooth' && target.kind === 'path') {
      const next: VectorNode = {
        ...target,
        subpaths: smoothSubpaths(target.subpaths, points, radius, drawingOptions),
      };
      commit({ ...doc, nodes: doc.nodes.map((n) => (n.id === target.id ? next : n)) });
      selectOnly(target.id);
      setStatus('Smoothed');
    } else if (toolId === 'path-eraser') {
      const pieces = erasePathSections(target, points, radius);
      const at = doc.nodes.findIndex((n) => n.id === target.id);
      const nodes = [...doc.nodes];
      nodes.splice(at, 1, ...pieces);
      commit({ ...doc, nodes });
      if (pieces[0]) selectOnly(pieces[0].id);
      setStatus('Path erased');
    } else if (toolId === 'knife') {
      const pieces = knifeCut(target, points, alt);
      if (pieces.length > 1) {
        const at = doc.nodes.findIndex((n) => n.id === target.id);
        const nodes = [...doc.nodes];
        nodes.splice(at, 1, ...pieces);
        commit({ ...doc, nodes });
        selectOnly(pieces[0].id);
        setStatus(`Knife cut into ${pieces.length}`);
      } else setStatus('Knife: drag through an object');
    }
  };
  const {
    finishPaintbrush,
    widthToolDown,
    widthToolDrag,
    exitIsolation,
    editSymbol,
    editGroup,
    placeSymbol,
  } = useVectorSlice5({
    doc,
    docRef,
    commit,
    setDoc,
    selection,
    selectOnly,
    setStatus,
    addNode,
    hitNode,
    viewScale: view.scale,
    currentBrushId,
    isolation,
    setIsolation,
    dragRef,
  });
  const {
    applyToSelection,
    transformSelection,
    promptNumber,
    pathfinderOp,
    offsetSelection,
    outlineStrokeSelection,
    lastTransformRef,
  } = useVectorOps({
    doc,
    commit,
    selection,
    selected,
    setSelectedIds,
    setSelectedId,
    setStatus,
    client,
  });
  const relayoutText = async (nextDoc: VectorDocument, nodeId: string) => {
    try {
      const node = nextDoc.nodes.find((n) => n.id === nodeId);
      const result =
        node?.kind === 'text' && node.threadNextId
          ? await client.illustrator.layoutThread.mutate({ document: nextDoc as never, nodeId })
          : await client.illustrator.layoutText.mutate({ document: nextDoc as never, nodeId });
      setDoc(normalizeDocument(result.document));
      setStatus('Type laid out (HarfBuzz)');
    } catch {
      setStatus('Live text (sign in for HarfBuzz layout)');
    }
  };
  const applyText = (nextDoc: VectorDocument, nodeId: string) => {
    commit(nextDoc);
    void relayoutText(nextDoc, nodeId);
  };
  const addText = async (
    text: string,
    point: Vec,
    opts: {
      mode?: 'point' | 'area' | 'vertical' | undefined;
      width?: number | undefined;
      height?: number | undefined;
    } = {},
  ) => {
    const node: VectorNode = {
      kind: 'text',
      id: newId(),
      name: text.slice(0, 24),
      text,
      x: point.x,
      y: point.y,
      fontSize: 48,
      mode: opts.mode ?? 'point',
      width: opts.width,
      height: opts.height,
      appearance: { items: [fillItem(solidPaint('#1c1c1e'))], opacity: 1 },
      visible: true,
      locked: false,
    };
    const nextDoc = { ...docRef.current, nodes: [...docRef.current.nodes, node] };
    commit(nextDoc);
    selectOnly(node.id);
    setSidebarTab('type');
    await relayoutText(nextDoc, node.id);
  };
  const addTextOnPath = async (text: string, hit: VectorNode) => {
    const bounds = nodeBounds(hit);
    const node: VectorNode = {
      kind: 'text',
      id: newId(),
      name: text.slice(0, 24),
      text,
      x: bounds.x,
      y: bounds.y,
      fontSize: 32,
      mode: 'path',
      pathSubpaths: nodeSubpaths(hit),
      pathEffect: 'rainbow',
      appearance: { items: [fillItem(solidPaint('#1c1c1e'))], opacity: 1 },
      visible: true,
      locked: false,
    };
    const nextDoc = { ...docRef.current, nodes: [...docRef.current.nodes, node] };
    commit(nextDoc);
    selectOnly(node.id);
    setSidebarTab('type');
    await relayoutText(nextDoc, node.id);
  };
  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    const rawPoint = toCanvas(event);
    if (
      tool === 'pen' ||
      tool === 'curvature' ||
      tool === 'pencil' ||
      tool === 'blob' ||
      tool === 'eraser' ||
      tool === 'knife' ||
      tool === 'live-paint' ||
      tool === 'live-paint-select' ||
      tool === 'shape-builder' ||
      tool === 'paintbrush' ||
      tool === 'rect' ||
      tool === 'ellipse' ||
      tool === 'line' ||
      tool === 'free-transform' ||
      tool === 'select' ||
      tool === 'gradient' ||
      tool === 'mesh' ||
      tool === 'direct'
    )
      setHoverPoint(rawPoint);
    if (!drag) return;
    const point =
      drag.creating === 'pen-anchor' && event.shiftKey
        ? constrainDrawingPoint(drag.start, rawPoint, true, vectorConstrainAngle(vectorPrefs, drawingOptions.constrainAngle))
        ? constrainDrawingPoint(
            drag.start,
            rawPoint,
            true,
            vectorConstrainAngle(vectorPrefs, drawingOptions.constrainAngle),
          )
        : rawPoint;
    if (drag.creating && drag.space && drag.lastPoint) {
      drag.start = {
        x: drag.start.x + point.x - drag.lastPoint.x,
        y: drag.start.y + point.y - drag.lastPoint.y,
      };
    }
    drag.lastPoint = point;
    if (drag.creating === 'gradient' && drag.startDoc && drag.nodeId) {
      const node = drag.startDoc.nodes.find((n) => n.id === drag.nodeId);
      const item = node?.appearance.items.find((i) => i.paint.type === 'gradient');
      if (node && item?.paint.type === 'gradient') {
        setDoc(
          setGradientOnNode(
            drag.startDoc,
            node.id,
            item.id,
            applyGradientDrag(item.paint, drag.start, point, nodeBounds(node)),
          ),
        );
      }
      return;
    }
    if (drag.creating?.startsWith('mesh-point:') && drag.startDoc && drag.nodeId) {
      const node = drag.startDoc.nodes.find((n) => n.id === drag.nodeId);
      const item = node?.appearance.items.find(
        (i) => i.paint.type === 'gradient' && i.paint.gradientType === 'mesh',
      );
      if (node && item?.paint.type === 'gradient') {
        const bounds = nodeBounds(node);
        setDoc(
          setGradientOnNode(
            drag.startDoc,
            node.id,
            item.id,
            meshPointOp(item.paint, {
              kind: 'update',
              pointId: drag.creating.slice('mesh-point:'.length),
              patch: {
                x: bounds.width ? (point.x - bounds.x) / bounds.width : 0.5,
                y: bounds.height ? (point.y - bounds.y) / bounds.height : 0.5,
              },
            }),
          ),
        );
      }
      return;
    }
    if (drag.shapeWidget) {
      const { nodeId, widget, startNode } = drag.shapeWidget;
      const next = applyShapeWidgetDrag(startNode, widget, point, drag.start, {
        alt: event.altKey,
        shift: event.shiftKey,
      });
      setDoc((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) => (n.id === nodeId ? next : n)),
      }));
      return;
    }
    if (tool === 'star' && drag.creating === 'star' && drag.shapeSpec) {
      if (event.ctrlKey || event.metaKey) {
        if (!drag.shapeSpec.frozenBounds) {
          drag.shapeSpec = {
            ...drag.shapeSpec,
            frozenBounds: dragShapeBounds(drag.start, point, {
              fromCentre: event.altKey,
              constrain: event.shiftKey,
            }),
          };
        }
        const frozen = drag.shapeSpec.frozenBounds ?? dragShapeBounds(drag.start, point, {});
        drag.shapeSpec = {
          ...drag.shapeSpec,
          starInnerRatio: starCreationRatio(drag.shapeSpec.sides ?? 5, {
            ctrl: true,
            centre: { x: frozen.x + frozen.width / 2, y: frozen.y + frozen.height / 2 },
            outerRadius: Math.min(frozen.width, frozen.height) / 2,
            point,
          }),
        };
        setStatus('Star: Ctrl-drag inner radius (outer radius frozen)');
      } else if (drag.shapeSpec.frozenBounds) {
        drag.shapeSpec = { ...drag.shapeSpec, frozenBounds: undefined };
      }
    }
    if (tool === 'free-transform' && drag.freeTransform && drag.startDoc) {
      const result = freeTransformNodes(
        drag.startDoc,
        drag.freeTransform.ids,
        drag.freeTransform.handle,
        snappedPoint(point),
        { shift: event.shiftKey, alt: event.altKey, ctrl: event.ctrlKey || event.metaKey },
      );
      setDoc(result.document);
      return;
    }
    if (tool === 'artboard' && drag.creating?.startsWith('artboard-move:') && drag.startDoc) {
      const boardId = drag.creating.slice('artboard-move:'.length);
      const board = drag.startDoc.artboards.find((b) => b.id === boardId);
      if (board) {
        const snapped = snapArtboard(
          { ...board, x: board.x + point.x - drag.start.x, y: board.y + point.y - drag.start.y },
          drag.startDoc.artboards.filter((b) => b.id !== boardId),
          {
            guides: drag.startDoc.guides,
            grid: drag.startDoc.viewPrefs.snapToGrid
              ? drag.startDoc.viewPrefs.gridSpacing
              : undefined,
          },
        );
        setDoc(
          moveArtboard(
            drag.startDoc,
            boardId,
            snapped.x - board.x,
            snapped.y - board.y,
            !event.shiftKey,
          ),
        );
        setStatus(
          `${board.name}: ${Math.round(snapped.width)}×${Math.round(snapped.height)} at ${Math.round(snapped.x)}, ${Math.round(snapped.y)}${event.shiftKey ? ' (artboard only)' : ''}`,
        );
      }
      return;
    }
    if (
      (tool === 'pencil' ||
        tool === 'shaper' ||
        tool === 'paintbrush' ||
        tool === 'lasso' ||
        tool === 'smooth' ||
        tool === 'path-eraser' ||
        tool === 'join' ||
        tool === 'blob' ||
        tool === 'eraser' ||
        tool === 'knife' ||
        tool === 'shape-builder') &&
      drag.pen
    ) {
      drag.pen.push(point);
      drag.pressures?.push(event.pressure || 0.5);
      if (tool === 'pencil' || tool === 'paintbrush' || tool === 'blob' || tool === 'eraser')
        setStrokePreviewState({
          kind: tool,
          points: [...drag.pen],
          samples: [
            ...(drag.samples ?? []),
            {
              pressure: event.pressure || 0.5,
              tiltX: event.tiltX,
              tiltY: event.tiltY,
              rotation: event.twist,
            },
          ],
        });
      drag.samples?.push({
        pressure: event.pressure || 0.5,
        tiltX: event.tiltX,
        tiltY: event.tiltY,
        rotation: event.twist,
      });
      return;
    }
    if ((tool === 'warp' || tool === 'reshape') && drag.startDoc) {
      const delta = { x: point.x - drag.start.x, y: point.y - drag.start.y };
      const ids = selection.length
        ? selection.map((n) => n.id)
        : docRef.current.nodes.map((n) => n.id);
      setDoc(
        applyWarpBrushToSelection(
          drag.startDoc,
          ids,
          point,
          warpBrush.radius / view.scale,
          tool === 'reshape' ? 'reshape' : warpTool,
          warpBrush.strength,
          delta,
        ),
      );
      return;
    }
    if (tool === 'puppet' && drag.nodeId && drag.puppetPin !== undefined) {
      const nodeId = drag.nodeId;
      const pinIndex = drag.puppetPin;
      setDoc((prev) => {
        const node = prev.nodes.find((n) => n.id === nodeId);
        if (!node) return prev;
        const bounds = nodeBounds(node);
        const to = {
          x: bounds.width ? (point.x - bounds.x) / bounds.width : 0.5,
          y: bounds.height ? (point.y - bounds.y) / bounds.height : 0.5,
        };
        return {
          ...prev,
          nodes: prev.nodes.map((n) =>
            n.id === nodeId
              ? {
                  ...n,
                  appearance: {
                    ...n.appearance,
                    effects: (n.appearance.effects ?? []).map((e) =>
                      e.kind === 'puppet-warp'
                        ? {
                            ...e,
                            pins: e.pins.map((pin, i) => (i === pinIndex ? { ...pin, to } : pin)),
                          }
                        : e,
                    ),
                  },
                }
              : n,
          ),
        };
      });
      return;
    }
    if (tool === 'width' && drag.widthPoint) {
      widthToolDrag(point, event.altKey);
      return;
    }
    if (drag.direct && drag.startDoc) {
      const startDoc = drag.startDoc;
      const delta = { x: point.x - drag.start.x, y: point.y - drag.start.y };
      if (drag.direct.kind === 'handle-in' || drag.direct.kind === 'handle-out') {
        setDoc(
          moveDirectionHandle(
            startDoc,
            drag.direct.ref,
            drag.direct.kind === 'handle-in' ? 'in' : 'out',
            snappedPoint(point),
            { breakHandles: event.altKey },
          ),
        );
      } else {
        const refs = drag.direct.refs;
        const anchorPoints = refs.flatMap((ref) => {
          const node = flattenNodes(startDoc).find((f) => f.node.id === ref.nodeId)?.node;
          const anchor =
            node?.kind === 'path' ? node.subpaths[ref.subpath]?.anchors[ref.anchor] : undefined;
          return anchor ? [anchor.point] : [];
        });
        const snapped = snappedMoveDelta(startDoc, anchorPoints, delta, 6 / view.scale, [
          ...new Set(refs.map((r) => r.nodeId)),
        ]);
        if (snapped.snap) setStatus(`Snapped to ${snapped.snap.kind}`);
        setDoc(
          drag.direct.kind === 'segment'
            ? moveSegment(startDoc, drag.direct.ref, snapped.delta.x, snapped.delta.y)
            : moveAnchors(startDoc, refs, snapped.delta.x, snapped.delta.y),
        );
      }
      return;
    }
    if (drag.boundsDrag && drag.startDoc) {
      const spec = boundingBoxTransform(drag.boundsDrag.bounds, drag.boundsDrag.handle, point, {
        alt: event.altKey,
        shift: event.shiftKey,
        ctrl: event.ctrlKey || event.metaKey,
        startPoint: drag.start,
      });
      if (drag.boundsDrag.handle === 'rotate' && event.shiftKey)
        spec.rotation = Math.round(spec.rotation / 15) * 15;
      setDoc(applyTransformSpec(drag.startDoc, drag.boundsDrag.ids, spec).document);
      return;
    }
    if (drag.objectIds && drag.startDoc) {
      const startDoc = drag.startDoc;
      const ids = drag.objectIds;
      const delta = { x: point.x - drag.start.x, y: point.y - drag.start.y };
      const bounds = selectionBoundsOf(startDoc, ids);
      const snapped = bounds
        ? snappedMoveDelta(startDoc, boundsMovingPoints(bounds), delta, 6 / view.scale, ids)
        : { delta, snap: null };
      if (snapped.snap) setStatus(`Snapped to ${snapped.snap.kind}`);
      setDoc({
        ...startDoc,
        nodes: startDoc.nodes.map((n) =>
          ids.includes(n.id) ? translateNode(n, snapped.delta.x, snapped.delta.y) : n,
        ),
      });
      return;
    }
    if (drag.nodeId) {
      const dx = point.x - drag.start.x;
      const dy = point.y - drag.start.y;
      drag.start = point;
      setDoc((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) =>
          selectedIds.includes(n.id) || n.id === drag.nodeId ? translateNode(n, dx, dy) : n,
        ),
      }));
    }
  };
  const onPointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    setStrokePreviewState(null);
    if (
      drag?.startDoc &&
      (drag.creating === 'gradient' || drag.creating?.startsWith('mesh-point:'))
    ) {
      pushHistory(
        drag.creating === 'gradient' ? 'Gradient vector' : 'Move mesh point',
        drag.startDoc,
      );
      setSessionFlags((flags) => ({ ...flags, dirty: true }));
      dragRef.current = null;
      return;
    }
    if (drag?.creating === 'direct-marquee') {
      const end = toCanvas(event);
      const rect = {
        x: Math.min(drag.start.x, end.x),
        y: Math.min(drag.start.y, end.y),
        width: Math.abs(end.x - drag.start.x),
        height: Math.abs(end.y - drag.start.y),
      };
      if (rect.width > 2 || rect.height > 2) {
        const result = marqueeSelect(doc, rect, 'anchors');
        const refs = event.shiftKey
          ? [
              ...anchorSelection,
              ...result.anchors.filter(
                (r) =>
                  !anchorSelection.some(
                    (a) =>
                      a.nodeId === r.nodeId && a.subpath === r.subpath && a.anchor === r.anchor,
                  ),
              ),
            ]
          : result.anchors;
        setAnchorSelection(refs);
        setSelectedSegment(null);
        setSelectedIds([...new Set(refs.map((r) => r.nodeId))]);
        setSelectedId(refs[refs.length - 1]?.nodeId ?? null);
        setStatus(`Direct Selection: ${refs.length} anchors`);
      }
      dragRef.current = null;
      return;
    }
    if (drag?.startDoc && (drag.direct || drag.boundsDrag || drag.objectIds)) {
      const end = toCanvas(event);
      const moved = Math.hypot(end.x - drag.start.x, end.y - drag.start.y) > 0.5 / view.scale;
      if (moved && drag.recordUndo !== false) {
        pushHistory(drag.undoLabel ?? 'Edit', drag.startDoc);
        setSessionFlags((flags) => ({ ...flags, dirty: true }));
      } else if (!moved) {
        setDoc(drag.startDoc);
      }
      if (drag.boundsDrag) {
        const spec = boundingBoxTransform(drag.boundsDrag.bounds, drag.boundsDrag.handle, end, {
          alt: event.altKey,
          shift: event.shiftKey,
          ctrl: event.ctrlKey || event.metaKey,
          startPoint: drag.start,
        });
        if (drag.boundsDrag.handle === 'rotate' && event.shiftKey)
          spec.rotation = Math.round(spec.rotation / 15) * 15;
        setLastTransform(spec);
      }
      dragRef.current = null;
      return;
    }
    if (drag?.shapeWidget && drag.startDoc) {
      const end = toCanvas(event);
      const moved = Math.hypot(end.x - drag.start.x, end.y - drag.start.y);
      if (drag.shapeWidget.widget.kind === 'corner' && moved <= 3 / view.scale) {
        const { nodeId, widget, startNode } = drag.shapeWidget;
        const next = cycleShapeCornerType(startNode, widget.index ?? 0);
        setDoc((prev) => ({
          ...prev,
          nodes: prev.nodes.map((n) => (n.id === nodeId ? next : n)),
        }));
        setStatus('Corner type cycled (round → inverted → chamfer)');
      }
      pushHistory('Live Shape widget', drag.startDoc);
      setSessionFlags((flags) => ({ ...flags, dirty: true }));
      dragRef.current = null;
      return;
    }
    if (tool === 'free-transform' && drag?.freeTransform && drag.startDoc) {
      pushHistory('Free Transform', drag.startDoc);
      setSessionFlags((flags) => ({ ...flags, dirty: true }));
      dragRef.current = null;
      return;
    }
    if (drag?.startDoc && (tool === 'warp' || tool === 'reshape' || tool === 'puppet')) {
      pushHistory(tool === 'puppet' ? 'Puppet Warp' : 'Warp brush', drag.startDoc);
      dragRef.current = null;
      return;
    }
    if (drag?.creating === 'pen-anchor') {
      const end = snappedPoint(toCanvas(event));
      const handle = { x: end.x - drag.start.x, y: end.y - drag.start.y };
      setPenSession((session) =>
        session
          ? {
              ...session,
              anchors: [
                ...session.anchors,
                {
                  point: drag.start,
                  handle: Math.hypot(handle.x, handle.y) > 2 / view.scale ? handle : undefined,
                  breakHandles: event.altKey || undefined,
                },
              ],
            }
          : session,
      );
      dragRef.current = null;
      return;
    }
    if (tool === 'anchor-point' && drag?.anchorNodeId) {
      const node = doc.nodes.find((n) => n.id === drag.anchorNodeId);
      const end = toCanvas(event);
      const dragged = Math.hypot(end.x - drag.start.x, end.y - drag.start.y) > 3 / view.scale;
      if (node) {
        const next = convertAnchorAtPoint(
          node,
          drag.start,
          dragged ? end : undefined,
          12 / view.scale,
        );
        if (next) {
          commit({ ...doc, nodes: doc.nodes.map((n) => (n.id === node.id ? next : n)) });
          selectOnly(node.id);
          setStatus(dragged ? 'Handle dragged' : 'Anchor converted');
        }
      }
      dragRef.current = null;
      return;
    }
    if (tool === 'curvature' && drag?.curvatureEdit) {
      const node = doc.nodes.find((n) => n.id === drag.curvatureEdit?.nodeId);
      if (node?.kind === 'path') {
        const next = editCurvaturePath(node, 0, {
          action: 'move',
          anchorIndex: drag.curvatureEdit.anchorIndex,
          to: snappedPoint(toCanvas(event)),
        });
        if (next) commit({ ...doc, nodes: doc.nodes.map((n) => (n.id === node.id ? next : n)) });
      }
      dragRef.current = null;
      return;
    }
    if (
      (tool === 'smooth' ||
        tool === 'path-eraser' ||
        tool === 'join' ||
        tool === 'blob' ||
        tool === 'eraser' ||
        tool === 'knife') &&
      drag?.pen &&
      drag.pen.length > 1
    ) {
      finishDrawingStroke(tool, drag.pen, drag.samples ?? [], event.altKey);
      dragRef.current = null;
      return;
    }
    if (tool === 'lasso' && drag?.pen && drag.pen.length > 2) {
      const result = lassoSelect(doc, drag.pen, 'objects');
      selectMany(result.nodeIds);
      setStatus(`Lasso: ${result.nodeIds.length} selected`);
      dragRef.current = null;
      return;
    }
    if (drag?.creating === 'marquee') {
      const end = toCanvas(event);
      const rect = {
        x: Math.min(drag.start.x, end.x),
        y: Math.min(drag.start.y, end.y),
        width: Math.abs(end.x - drag.start.x),
        height: Math.abs(end.y - drag.start.y),
      };
      if (rect.width > 2 || rect.height > 2) {
        const result = marqueeSelect(doc, rect, 'objects', event.altKey);
        selectMany(
          event.shiftKey ? [...new Set([...selectedIds, ...result.nodeIds])] : result.nodeIds,
        );
        setStatus(`Marquee: ${result.nodeIds.length} selected`);
      } else selectOnly(null);
      dragRef.current = null;
      return;
    }
    if (tool === 'paintbrush' && drag?.pen && drag.pen.length > 2) {
      finishPaintbrush(drag.pen, drag.pressures ?? []);
      dragRef.current = null;
      return;
    }
    if (tool === 'shape-builder' && drag?.pen) {
      void runShapeBuilder(drag.pen, event.altKey, event.shiftKey);
      dragRef.current = null;
      return;
    }
    if ((tool === 'pencil' || tool === 'shaper') && drag?.pen && drag.pen.length > 2) {
      finishFreehand(drag.pen, tool, drag.pressures ?? []);
      dragRef.current = null;
      return;
    }
    if (tool === 'slice' && drag?.creating === 'slice-new') {
      const end = snappedPoint(toCanvas(event));
      const result = addSliceFromDrag(doc, drag.start, end, {
        square: event.shiftKey,
        fromCentre: event.altKey,
      });
      if (result.slice) {
        commit(result.document);
        setSidebarTab('export');
        setStatus(
          `Slice ${result.slice.name} ${Math.round(result.slice.width)}×${Math.round(result.slice.height)} — set URL/alt in Export`,
        );
      } else setStatus('Slice: drag a region');
      dragRef.current = null;
      return;
    }
    if (tool === 'artboard' && drag?.creating === 'artboard-new') {
      const end = snappedPoint(toCanvas(event));
      const width = Math.abs(end.x - drag.start.x);
      const height = Math.abs(end.y - drag.start.y);
      if (width > 4 && height > 4) {
        commit(
          createArtboard(doc, {
            rect: {
              x: Math.min(drag.start.x, end.x),
              y: Math.min(drag.start.y, end.y),
              width,
              height,
            },
          }),
        );
        setStatus(`Artboard ${Math.round(width)}×${Math.round(height)}`);
      } else {
        // Click: preset-sized board centred on the click.
        const board = activeArtboard(doc);
        commit(
          createArtboard(doc, {
            rect: {
              x: point0(event).x - board.width / 2,
              y: point0(event).y - board.height / 2,
              width: board.width,
              height: board.height,
            },
          }),
        );
      }
      dragRef.current = null;
    } else if (tool === 'artboard' && drag?.creating?.startsWith('artboard-move:')) {
      if (drag.startDoc) pushHistory('Move artboard', drag.startDoc);
      dragRef.current = null;
    } else if (drag?.creating === 'text-area') {
      const end = snappedPoint(toCanvas(event));
      const width = Math.abs(end.x - drag.start.x);
      const height = Math.abs(end.y - drag.start.y);
      const text = window.prompt(width > 10 && height > 10 ? 'Area type text' : 'Type text');
      if (text) {
        if (width > 10 && height > 10)
          void addText(
            text,
            { x: Math.min(drag.start.x, end.x), y: Math.min(drag.start.y, end.y) },
            { mode: 'area', width, height },
          );
        else void addText(text, drag.start, { mode: 'point' });
      }
      dragRef.current = null;
    } else if (drag?.creating) {
      const end = snappedPoint(toCanvas(event));
      const node = shapeNode(drag.creating, drag.start, end, event, drag.shapeSpec);
      const bounds = dragShapeBounds(drag.start, end);
      if (bounds.width > 2 || bounds.height > 2) {
        if (drag.tilde) {
          const copies = tildeDuplicateOffsets(
            { x: end.x - drag.start.x, y: end.y - drag.start.y },
            4,
          ).map((offset) => ({
            ...translateNode(structuredClone(node), offset.x, offset.y),
            id: newId(),
          }));
          commit({
            ...doc,
            nodes: [
              ...doc.nodes,
              { ...node, layerId: doc.activeLayerId },
              ...copies.map((c) => ({ ...c, layerId: doc.activeLayerId })),
            ],
          });
          selectOnly(node.id);
        } else addNode(node);
      }
      dragRef.current = null;
    } else if (drag && !drag.pen) {
      dragRef.current = null;
    }
  };

  const markSaved = (id: number | null) => {
    const now = Date.now();
    setLastSavedAt(now);
    localStorage.setItem('dockflow:illustrator:last-saved', String(now));
    localStorage.removeItem('dockflow:illustrator:recovery');
    setSavedId(id);
    setSessionFlags((flags) => ({ ...flags, dirty: false, isCopy: false, readOnly: false }));
  };
  const downloadCopy = async (options: SaveOptions, filename: string) => {
    const saveBlob = (blob: Blob) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.click();
      URL.revokeObjectURL(url);
    };
    const fromBase64 = (base64: string, type: string) =>
      saveBlob(new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], { type }));
    if (options.format === 'pdf') {
      const result = await client.illustrator.exportPdf.mutate({ document: doc as never });
      fromBase64(result.base64, 'application/pdf');
    } else if (options.format === 'eps') {
      const result = await client.illustrator.exportEps.mutate({ document: doc as never });
      saveBlob(new Blob([result.text], { type: 'application/postscript' }));
    } else if (options.format === 'dxf') {
      const result = await client.illustrator.exportDxf.mutate({ document: doc as never });
      saveBlob(new Blob([result.text], { type: 'application/dxf' }));
    } else if (options.format === 'svg') {
      const result = await client.illustrator.exportSvg.mutate({ document: doc as never });
      saveBlob(new Blob([result.svg], { type: 'image/svg+xml' }));
    } else if (options.format === 'svgz') {
      const result = await client.illustrator.exportSvgz.mutate({ document: doc as never });
      fromBase64(result.base64, 'image/svg+xml');
    } else {
      const result = await client.illustrator.exportAi.mutate({
        document: doc as never,
        template: options.format === 'ait',
      });
      fromBase64(result.base64, 'application/pdf');
    }
  };
  const saveWith = async (
    mode: 'save' | 'save-as' | 'save-copy',
    options?: SaveOptions,
    name?: string | undefined,
  ) => {
    const session: DocumentSession = {
      documentId: savedId,
      name: name ?? doc.name,
      format: options?.format ?? 'ai',
      readOnly: sessionFlags.readOnly,
      isCopy: sessionFlags.isCopy,
      dirty: sessionFlags.dirty,
    };
    const plan = planSave(doc, session, mode, options, name);
    if (plan.action === 'refused-read-only') {
      setStatus('Read-only document: use Save As');
      return;
    }
    try {
      if (plan.action === 'download') {
        await downloadCopy(plan.options, plan.filename);
        setStatus(`Saved a copy as ${plan.filename}`);
        return;
      }
      const named = { ...doc, name: name ?? doc.name };
      if (plan.action === 'update' && savedId) {
        await updateMutation.mutateAsync({
          id: savedId,
          name: named.name,
          document: named as never,
        });
        markSaved(savedId);
      } else {
        const row = await createMutation.mutateAsync({
          name: named.name,
          document: named as never,
        });
        markSaved(row.id);
      }
      if (name && name !== doc.name) setDoc(named);
      setStatus(`Saved ${plan.filename} to account`);
      void listQuery.refetch();
    } catch {
      setStatus('Saved locally (sign in for account save)');
    }
  };
  const save = async () => saveWith('save');
  const saveRef = useRef(save);
  saveRef.current = save;
  const openDocument = (
    next: VectorDocument,
    opts: { id: number | null; readOnly?: boolean; isCopy?: boolean },
  ) => {
    const decision = closeDecision({
      documentId: savedId,
      name: doc.name,
      format: 'ai',
      readOnly: sessionFlags.readOnly,
      isCopy: sessionFlags.isCopy,
      dirty: sessionFlags.dirty,
    });
    if (
      decision !== 'close' &&
      !window.confirm(
        decision === 'prompt-read-only'
          ? 'Discard read-only session changes and open the other document?'
          : 'Unsaved changes will be lost. Open the other document anyway?',
      )
    )
      return;
    undoRef.current = [];
    redoRef.current = [];
    setDoc(normalizeDocument(next));
    setSavedId(opts.id);
    setSessionFlags({ readOnly: !!opts.readOnly, isCopy: !!opts.isCopy, dirty: false });
    setSelectedId(null);
    setSelectedIds([]);
    setStatus(
      opts.readOnly
        ? `Opened ${next.name} read-only`
        : opts.isCopy
          ? `Opened a copy of ${next.name}`
          : `Opened ${next.name}`,
    );
  };
  const exportSvgFile = async () => {
    try {
      const { svg } = await client.illustrator.exportSvg.mutate({ document: doc as never });
      const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `${doc.name}.svg`;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setStatus('SVG export needs sign-in');
    }
  };
  const importSvgFile = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.svg,image/svg+xml';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      try {
        const { document } = await client.illustrator.importSvg.mutate({
          svg: await file.text(),
          name: file.name.replace(/\.svg$/i, ''),
        });
        commit(normalizeDocument(document));
        setSavedId(null);
        setStatus(`Imported ${file.name}`);
      } catch {
        setStatus('SVG import needs sign-in');
      }
    };
    input.click();
  };
  const recolor = async (mode: 'invert' | 'grayscale' | 'saturate' | 'desaturate') => {
    try {
      const result = await client.illustrator.recolor.mutate({ document: doc as never, mode });
      commit(normalizeDocument(result.document));
      setStatus(`Recoloured (${mode})`);
    } catch {
      setStatus('Recolour needs sign-in (server)');
    }
  };
  const swatchMaintenance = async (kind: 'add-used' | 'delete-unused') => {
    try {
      const result =
        kind === 'add-used'
          ? await client.illustrator.addUsedColorsToSwatches.mutate({ document: doc as never })
          : await client.illustrator.deleteUnusedSwatches.mutate({ document: doc as never });
      commit(normalizeDocument(result.document));
      setStatus(kind === 'add-used' ? 'Used colours added to swatches' : 'Unused swatches deleted');
    } catch {
      setStatus('Swatch maintenance needs sign-in (server)');
    }
  };
  const swapFillStroke = () => {
    if (!selected) return;
    const fill = proxyPaint(selected.appearance, 'fill');
    const stroke = proxyPaint(selected.appearance, 'stroke');
    applyAppearance(
      setProxyPaint(setProxyPaint(selected.appearance, 'fill', stroke), 'stroke', fill),
    );
  };
  const undo = () => {
    const prev = undoRef.current.pop();
    if (prev) {
      redoRef.current.push({ label: prev.label, document: doc });
      setDoc(prev.document);
      setStatus(`Undo: ${prev.label}`);
    } else setStatus('Nothing to undo');
  };
  const redo = () => {
    const next = redoRef.current.pop();
    if (next) {
      undoRef.current.push({ label: next.label, document: doc });
      setDoc(next.document);
      setStatus(`Redo: ${next.label}`);
    } else setStatus('Nothing to redo');
  };

  const typeServerOp = async (
    op:
      | 'create-outlines'
      | 'find-replace'
      | 'smart-punctuation'
      | 'upper'
      | 'lower'
      | 'title'
      | 'sentence',
  ) => {
    try {
      if (op === 'create-outlines') {
        const result = await client.illustrator.createOutlines.mutate({
          document: doc as never,
          nodeIds: selection.filter((n) => n.kind === 'text').map((n) => n.id),
        });
        commit(normalizeDocument(result.document));
        setStatus('Created outlines');
        return;
      }
      const find = op === 'find-replace' ? window.prompt('Find') : null;
      if (op === 'find-replace' && !find) return;
      const replace = op === 'find-replace' ? (window.prompt('Replace with') ?? '') : undefined;
      const result = await client.illustrator.textOp.mutate({
        document: doc as never,
        op,
        find: find ?? undefined,
        replace,
      });
      const nextDoc = normalizeDocument(result.document);
      commit(nextDoc);
      setStatus(op === 'find-replace' ? `Replaced ${result.count}` : 'Type updated');
      for (const n of nextDoc.nodes) if (n.kind === 'text') await relayoutText(nextDoc, n.id);
    } catch {
      setStatus('Type operation needs sign-in (server)');
    }
  };
  useToolbarContributions('illustrator', {
    menus: {
      panel: {
        label: 'Vector',
        items: [
          ...buildVectorMenuItems({
            doc,
            commit,
            setStatus,
            save,
            importSvgFile,
            exportSvgFile,
            undo,
            redo,
            recolor,
            swatchMaintenance,
            swapFillStroke,
            pathfinderOp,
            offsetSelection,
            outlineStrokeSelection,
            promptNumber,
            applyToSelection,
            transformSelection,
            lastTransformRef,
          }),
          {
            id: 'illustrator.type-menu',
            label: 'Type',
            submenu: [
              {
                id: 'illustrator.type-panel',
                label: 'Character / Paragraph panel',
                onSelect: () => setSidebarTab('type'),
              },
              {
                id: 'illustrator.type-create-outlines',
                label: 'Create outlines',
                shortcut: 'mod+shift+o',
                onSelect: () => void typeServerOp('create-outlines'),
              },
              {
                id: 'illustrator.type-find-replace',
                label: 'Find and replace…',
                onSelect: () => void typeServerOp('find-replace'),
              },
              {
                id: 'illustrator.type-smart-punctuation',
                label: 'Smart punctuation',
                onSelect: () => void typeServerOp('smart-punctuation'),
              },
              ...(
                [
                  ['upper', 'Change case: UPPER'],
                  ['lower', 'Change case: lower'],
                  ['title', 'Change case: Title Case'],
                  ['sentence', 'Change case: Sentence case'],
                ] as const
              ).map(([op, label]) => ({
                id: `illustrator.type-case-${op}`,
                label,
                onSelect: () => void typeServerOp(op),
              })),
            ],
          },
          {
            id: 'illustrator.object-menu',
            label: 'Object',
            submenu: [
              {
                id: 'illustrator.make-clipping-mask',
                label: 'Make Clipping Mask',
                shortcut: 'mod+7',
                onSelect: () => {
                  if (selection.length >= 2)
                    commit(
                      makeClippingMask(
                        doc,
                        selection.map((n) => n.id),
                      ),
                    );
                },
              },
              {
                id: 'illustrator.release-clipping-mask',
                label: 'Release Clipping Mask',
                onSelect: () => {
                  const group = selection.find((n) => n.kind === 'group' && n.clip);
                  if (group) commit(releaseClippingMask(doc, [group.id]));
                },
              },
              {
                id: 'illustrator.make-opacity-mask',
                label: 'Make Opacity Mask',
                onSelect: () => {
                  if (selection.length >= 2)
                    commit(
                      makeOpacityMask(
                        doc,
                        selection.map((n) => n.id),
                      ),
                    );
                },
              },
              {
                id: 'illustrator.expand-appearance',
                label: 'Expand Appearance',
                onSelect: () => {
                  if (selection.length)
                    commit(
                      expandAppearance(
                        doc,
                        selection.map((n) => n.id),
                      ),
                    );
                },
              },
              {
                id: 'illustrator.brushes-panel',
                label: 'Brushes panel',
                shortcut: 'F5',
                onSelect: () => setSidebarTab('brushes'),
              },
              {
                id: 'illustrator.symbols-panel',
                label: 'Symbols panel',
                shortcut: 'Shift+mod+F11',
                onSelect: () => setSidebarTab('symbols'),
              },
              {
                id: 'illustrator.prepress-panel',
                label: 'Prepress / export panel',
                onSelect: () => setSidebarTab('prepress'),
              },
              {
                id: 'illustrator.transparency-panel',
                label: 'Transparency panel',
                shortcut: 'Shift+mod+F10',
                onSelect: () => setSidebarTab('transparency'),
              },
              ...buildEnvelopeBlendRepeatMenuItems({
                doc,
                selection,
                commit,
                setSidebarTab,
                setStatus,
              }),
            ],
          },
          buildEffectMenuItem({ doc, selection, commit, setSidebarTab, setStatus }),
        ],
      },
    },
    actions: TOOLS.map((t) => ({
      id: `illustrator.tool-${t.id}`,
      label: t.label,
      shortcut: t.shortcut,
      checked: tool === t.id,
      onSelect: () => setTool(t.id),
    })),
    status: [
      {
        id: 'illustrator.status',
        label: `${doc.nodes.length} objects · ${backend}${status ? ` · ${status}` : ''}`,
      },
    ],
  });

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: panel-level tool shortcuts
    <div
      className="flex h-full min-h-0"
      onKeyUp={(event) => {
        if (dragRef.current && (event.key === ' ' || event.key === '~' || event.key === '`')) {
          dragRef.current.space = false;
          dragRef.current.tilde = false;
        }
      }}
      onKeyDown={(event) => {
        const target = event.target as HTMLElement;
        if (
          target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT'
        )
          return;
        if (
          (event.key.toLowerCase() === 'p' && event.shiftKey && !event.metaKey && !event.ctrlKey) ||
          ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === 'i')
        ) {
          event.preventDefault();
          commit(
            { ...doc, perspective: { ...doc.perspective, visible: !doc.perspective.visible } },
            'Toggle perspective grid',
          );
          return;
        }
        if (event.key === 'Escape' && doc.viewPrefs.presentationMode) {
          commit(
            { ...doc, viewPrefs: { ...doc.viewPrefs, presentationMode: false } },
            'Exit presentation mode',
          );
          return;
        }
        if (event.key === 'Escape' && isolation) {
          exitIsolation();
          return;
        }
        if ((event.key === 'Escape' || event.key === 'Enter') && penSession) {
          event.preventDefault();
          finishPen(false);
          return;
        }
        if ((event.key === 'Escape' || event.key === 'Enter') && curvatureSession) {
          event.preventDefault();
          finishCurvature();
          return;
        }
        if ((event.metaKey || event.ctrlKey) && event.key === '7') {
          event.preventDefault();
          if (selection.length >= 2)
            commit(
              makeClippingMask(
                doc,
                selection.map((n) => n.id),
              ),
            );
          return;
        }
        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'g') {
          event.preventDefault();
          if (event.shiftKey && selected?.kind === 'group') commit(ungroupNode(doc, selected.id));
          else if (selectedIds.length > 1) commit(groupNodes(doc, selectedIds));
          return;
        }
        if (event.metaKey || event.ctrlKey) {
          const k = event.key.toLowerCase();
          if (k === 'a') {
            event.preventDefault();
            selectMany(event.shiftKey ? [] : selectAll(doc));
          } else if (k === 'c' && selectedIds.length) {
            setClipboard(copyNodes(doc, selectedIds));
            setStatus(`Copied ${selectedIds.length}`);
          } else if (k === 'x' && selectedIds.length) {
            const result = cutNodes(doc, selectedIds);
            setClipboard(result.clipboard);
            commit(result.document);
            selectMany([]);
          } else if ((k === 'v' || k === 'f' || k === 'b') && clipboard) {
            event.preventDefault();
            const result = pasteClipboard(
              doc,
              clipboard,
              k === 'f' ? 'front' : k === 'b' ? 'back' : 'offset',
            );
            commit(result.document);
            selectMany(result.nodeIds);
          } else if (k === 'd' && lastTransform && selectedIds.length) {
            event.preventDefault();
            const result = applyTransformSpec(doc, selectedIds, lastTransform);
            commit(result.document);
            selectMany(result.nodeIds);
            setStatus('Transform again');
          }
          return;
        }
        if (event.key === 'Delete' || event.key === 'Backspace') {
          if (selectedSegment) {
            event.preventDefault();
            commit(
              deleteSegment(
                doc,
                selectedSegment.nodeId,
                selectedSegment.subpath,
                selectedSegment.anchor,
              ),
              'Delete segment',
            );
            setSelectedSegment(null);
            return;
          }
          if (anchorSelection.length) {
            event.preventDefault();
            commit(deleteAnchors(doc, anchorSelection), 'Delete anchors');
            setAnchorSelection([]);
            return;
          }
          if (selectedIds.length) {
            event.preventDefault();
            commit(deleteNodes(doc, selectedIds), 'Delete selection');
            selectMany([]);
            return;
          }
        }
        const key = event.key.toLowerCase();
        if (dragRef.current?.creating && (key === '~' || key === '`')) {
          dragRef.current.tilde = true;
          return;
        }
        if (dragRef.current?.creating && key === ' ') {
          dragRef.current.space = true;
          event.preventDefault();
          return;
        }
        if (dragRef.current?.creating && dragRef.current.shapeSpec && key.startsWith('arrow')) {
          event.preventDefault();
          dragRef.current.shapeSpec = arrowAdjustShape(
            dragRef.current.shapeSpec,
            key.slice(5) as 'up' | 'down' | 'left' | 'right',
          );
          setStatus(
            `Shape: sides ${dragRef.current.shapeSpec.sides ?? '—'}, radius ${dragRef.current.shapeSpec.cornerRadius ?? '—'}`,
          );
          return;
        }
        if (key.startsWith('arrow') && (selection.length || anchorSelection.length)) {
          event.preventDefault();
          const step = nudgeDistance(vectorPrefs, event.shiftKey);
          const dx = key === 'arrowleft' ? -step : key === 'arrowright' ? step : 0;
          const dy = key === 'arrowup' ? -step : key === 'arrowdown' ? step : 0;
          if (anchorSelection.length) {
            commit(moveAnchors(doc, anchorSelection, dx, dy), 'Nudge anchors');
            return;
          }
          const ids = new Set(selection.map((n) => n.id));
          commit(
            {
              ...doc,
              nodes: doc.nodes.map((n) =>
                ids.has(n.id) ? transformNode(n, translateMatrix(dx, dy)) : n,
              ),
            },
            'Nudge selection',
          );
          return;
        }
        if (key === '=') setTool('add-anchor');
        else if (key === '-') setTool('delete-anchor');
        else if (key === 'c' && event.shiftKey) setTool('anchor-point');
        else if (key === 'b' && event.shiftKey) setTool('blob');
        else if (key === 'e' && event.shiftKey) setTool('eraser');
        else if (key === 'e') setTool('free-transform');
        else if (key === '`' && event.shiftKey) setTool('curvature');
        else if (key === 'w' && !event.shiftKey) setTool('blend');
        else if (key === 'r' && event.shiftKey) setTool('warp');
        else if (key === 'b') setTool('paintbrush');
        else if (key === 'w' && event.shiftKey) setTool('width');
        else if (key === 's' && event.shiftKey) setTool('symbolism');
        else if (key === 't') setTool(event.shiftKey ? 'type-path' : 'text');
        else if (key === 'v') setTool('select');
        else if (key === 'a') setTool('direct');
        else if (key === 'q') setTool('lasso');
        else if (key === 'y') setTool('magic-wand');
        else if (key === 'p') setTool('pen');
        else if (key === 'n') setTool(event.shiftKey ? 'shaper' : 'pencil');
        else if (key === 'm' && event.shiftKey) setTool('shape-builder');
        else if (key === 'k' && event.shiftKey) setTool('slice');
        else if (key === 'k') setTool('live-paint');
        else if (key === 'l' && event.shiftKey) setTool('live-paint-select');
        else if (key === 'c') setTool('scissors');
        else if (key === 'g') setTool('gradient');
        else if (key === 'u') setTool('mesh');
        if (!selected) return;
        if (key === 'x') swapFillStroke();
        else if (key === 'd') applyAppearance(defaultAppearance());
        else if (key === '/')
          applyAppearance(setProxyPaint(selected.appearance, 'fill', { type: 'none' }));
        else if (key === 'i') setTool('eyedropper');
        else if (key === 'o' && event.shiftKey) setTool('artboard');
      }}
    >
      <div
        className={`flex ${vectorPrefs.userInterface.touchWorkspace ? 'w-16' : 'w-12'} shrink-0 flex-col items-center gap-1 border-r p-1 ${doc.viewPrefs.presentationMode ? 'hidden' : ''}`}
        role="toolbar"
        aria-label="Tools"
      >
        {TOOLS.map((t) => (
          <Tip key={t.id} content={`${t.label} (${t.shortcut})`}>
            <Button
              variant={tool === t.id ? 'default' : 'ghost'}
              size="sm"
              className="w-10 text-xs"
              onClick={() => setTool(t.id)}
              aria-pressed={tool === t.id}
            >
              {t.label.slice(0, 2)}
            </Button>
          </Tip>
        ))}
        <div className="relative mt-3 h-12 w-10">
          <Tip content="Stroke (Alt-click a swatch applies here)">
            <button
              type="button"
              aria-label="Stroke colour"
              className="absolute right-0 bottom-0 size-7 rounded-sm border-4 bg-transparent"
              style={{
                borderColor: selected
                  ? (paintBaseColor(proxyPaint(selected.appearance, 'stroke'), doc.swatches) ??
                    'transparent')
                  : 'transparent',
              }}
              onClick={() => setSidebarTab('appearance')}
            />
          </Tip>
          <Tip content="Fill">
            <button
              type="button"
              aria-label="Fill colour"
              className="absolute top-0 left-0 size-7 rounded-sm border"
              style={{
                background: selected
                  ? (paintBaseColor(proxyPaint(selected.appearance, 'fill'), doc.swatches) ??
                    'transparent')
                  : 'transparent',
              }}
              onClick={() => setSidebarTab('swatches')}
            />
          </Tip>
        </div>
        <Tip content="Swap fill and stroke (X)">
          <Button size="sm" variant="ghost" className="w-10 text-xs" onClick={swapFillStroke}>
            ⇄
          </Button>
        </Tip>
        <Tip content="Default fill/stroke (D)">
          <Button
            size="sm"
            variant="ghost"
            className="w-10 text-xs"
            onClick={() => selected && applyAppearance(defaultAppearance())}
          >
            D
          </Button>
        </Tip>
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        {isolation && (
          <div className="flex items-center justify-between border-b bg-accent px-3 py-1 text-xs">
            <span>
              Isolation mode — <strong>{isolation.label}</strong> (double-click outside or Esc to
              exit)
            </span>
            <Button size="sm" variant="outline" onClick={exitIsolation}>
              Done
            </Button>
          </div>
        )}
        <div
          className="relative flex min-h-0 min-w-0 flex-1"
          style={{
            background: vectorCanvasColor(vectorPrefs),
            filter: vectorBrightnessFilter(vectorPrefs),
            ...(doc.viewPrefs.viewRotation !== 0
              ? { transform: `rotate(${doc.viewPrefs.viewRotation}deg)` }
              : {}),
          }}
        >
          <canvas
            ref={canvasRef}
            style={{
              cursor: vectorCanvasCursor(
                vectorPrefs,
                drawingOptions.preciseCursor &&
                  (tool === 'pen' || tool === 'curvature' || tool === 'pencil')
                  ? 'crosshair'
                  : undefined,
              ),
              imageRendering:
                doc.viewPrefs.pixelPreview || !vectorPrefs.general.antiAliasedArtwork
                  ? 'pixelated'
                  : undefined,
              opacity: doc.viewPrefs.previewMode === 'outline' ? 0.15 : undefined,
            }}
            className="min-h-0 min-w-0 flex-1 touch-none"
            aria-label="Artwork canvas"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onWheel={(event) => {
              const rect = event.currentTarget.getBoundingClientRect();
              const anchor = { x: event.clientX - rect.left, y: event.clientY - rect.top };
              const factor = doc.viewPrefs.scrubbyZoom
                ? Math.exp(-event.deltaY / 240)
                : event.deltaY < 0
                  ? 1.1
                  : 0.9;
              setView((v) => zoomAtPoint(v, anchor, factor));
            }}
          />
          {/* Placed-image pixels + perspective grid + guides overlay:
              pointer-events none so canvas tools keep every gesture. */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {doc.nodes
              .filter((n) => n.kind === 'image' && n.visible && n.src)
              .map((n) =>
                n.kind === 'image' ? (
                  <img
                    key={n.id}
                    src={n.src}
                    alt=""
                    draggable={false}
                    style={{
                      position: 'absolute',
                      left: n.x * view.scale + view.offsetX,
                      top: n.y * view.scale + view.offsetY,
                      width: n.width * view.scale,
                      height: n.height * view.scale,
                      opacity: n.appearance.opacity,
                      clipPath: n.crop
                        ? `inset(${n.crop.top * 100}% ${n.crop.right * 100}% ${n.crop.bottom * 100}% ${n.crop.left * 100}%)`
                        : undefined,
                    }}
                  />
                ) : null,
              )}
            {
              <svg className="absolute inset-0 h-full w-full" aria-hidden="true">
                {doc.viewPrefs.grid &&
                  !vectorGridInFront(vectorPrefs, doc.viewPrefs.gridInFront) &&
                  gridLines(
                    allArtboardsBounds(doc),
                    vectorGridSpacing(vectorPrefs, doc.viewPrefs.gridSpacing),
                    vectorGridSubdivisions(vectorPrefs, doc.viewPrefs.gridSubdivisions),
                  ).map((line) =>
                    line.orientation === 'vertical' ? (
                      <line
                        key={`gridb-v-${line.position}`}
                        x1={line.position * view.scale + view.offsetX}
                        x2={line.position * view.scale + view.offsetX}
                        y1={0}
                        y2="100%"
                        stroke={doc.viewPrefs.gridColor}
                        strokeOpacity={line.major ? 0.4 : 0.18}
                        strokeWidth={line.major ? 1 : 0.5}
                      />
                    ) : (
                      <line
                        key={`gridb-h-${line.position}`}
                        x1={0}
                        x2="100%"
                        y1={line.position * view.scale + view.offsetY}
                        y2={line.position * view.scale + view.offsetY}
                        stroke={doc.viewPrefs.gridColor}
                        strokeOpacity={line.major ? 0.4 : 0.18}
                        strokeWidth={line.major ? 1 : 0.5}
                      />
                    ),
                  )}
                {doc.artboards.map((board, index) => {
                  const guides = artboardGuides(doc, board);
                  const x = board.x * view.scale + view.offsetX;
                  const y = board.y * view.scale + view.offsetY;
                  const w = board.width * view.scale;
                  const h = board.height * view.scale;
                  const active = board.id === doc.activeArtboardId;
                  return (
                    <g key={board.id}>
                      {board.fadeOutside && active && (
                        <rect x={0} y={0} width="100%" height="100%" fill="rgba(0,0,0,0.35)" />
                      )}
                      <rect
                        x={x}
                        y={y}
                        width={w}
                        height={h}
                        fill="none"
                        stroke={active ? '#4f8ff7' : '#868e96'}
                        strokeWidth={active ? 2 : 1}
                      />
                      <rect
                        x={guides.bleed.x * view.scale + view.offsetX}
                        y={guides.bleed.y * view.scale + view.offsetY}
                        width={guides.bleed.width * view.scale}
                        height={guides.bleed.height * view.scale}
                        fill="none"
                        stroke="#e03131"
                        strokeDasharray="4 3"
                        strokeWidth={0.75}
                      />
                      {board.videoSafeAreas && (
                        <>
                          <rect
                            x={guides.actionSafe.x * view.scale + view.offsetX}
                            y={guides.actionSafe.y * view.scale + view.offsetY}
                            width={guides.actionSafe.width * view.scale}
                            height={guides.actionSafe.height * view.scale}
                            fill="none"
                            stroke="#2f9e44"
                            strokeWidth={0.75}
                          />
                          <rect
                            x={guides.titleSafe.x * view.scale + view.offsetX}
                            y={guides.titleSafe.y * view.scale + view.offsetY}
                            width={guides.titleSafe.width * view.scale}
                            height={guides.titleSafe.height * view.scale}
                            fill="none"
                            stroke="#f08c00"
                            strokeWidth={0.75}
                          />
                        </>
                      )}
                      {board.showCenterMark && (
                        <>
                          <line
                            x1={x + w / 2 - 8}
                            x2={x + w / 2 + 8}
                            y1={y + h / 2}
                            y2={y + h / 2}
                            stroke="#868e96"
                          />
                          <line
                            x1={x + w / 2}
                            x2={x + w / 2}
                            y1={y + h / 2 - 8}
                            y2={y + h / 2 + 8}
                            stroke="#868e96"
                          />
                        </>
                      )}
                      {board.showCrossHairs && (
                        <>
                          <line
                            x1={x + w / 2}
                            x2={x + w / 2}
                            y1={y}
                            y2={y + h}
                            stroke="#adb5bd"
                            strokeDasharray="3 3"
                          />
                          <line
                            x1={x}
                            x2={x + w}
                            y1={y + h / 2}
                            y2={y + h / 2}
                            stroke="#adb5bd"
                            strokeDasharray="3 3"
                          />
                        </>
                      )}
                      {doc.viewPrefs.showArtboardNames && (
                        <text
                          x={x}
                          y={Math.max(12, y - 4)}
                          fontSize={11}
                          fill={active ? '#4f8ff7' : '#868e96'}
                        >
                          {index + 1} · {board.name}
                        </text>
                      )}
                    </g>
                  );
                })}
                {doc.slices.map((slice) => (
                  <g key={slice.id}>
                    <rect
                      x={slice.x * view.scale + view.offsetX}
                      y={slice.y * view.scale + view.offsetY}
                      width={slice.width * view.scale}
                      height={slice.height * view.scale}
                      fill="none"
                      stroke="#0ca678"
                      strokeDasharray="6 3"
                      strokeWidth={1}
                    />
                    <text
                      x={slice.x * view.scale + view.offsetX + 3}
                      y={slice.y * view.scale + view.offsetY + 12}
                      fontSize={10}
                      fill="#0ca678"
                    >
                      {slice.name}
                    </text>
                  </g>
                ))}
                {doc.perspective.visible &&
                  perspectiveGridLines(doc.perspective, doc.artboards[0]).map((line) => (
                    <line
                      key={`${line.plane}-${line.from.x},${line.from.y}-${line.to.x},${line.to.y}`}
                      x1={line.from.x * view.scale + view.offsetX}
                      y1={line.from.y * view.scale + view.offsetY}
                      x2={line.to.x * view.scale + view.offsetX}
                      y2={line.to.y * view.scale + view.offsetY}
                      stroke={doc.perspective.color}
                      strokeOpacity={
                        line.plane === doc.perspective.activePlane
                          ? doc.perspective.opacity
                          : doc.perspective.opacity * 0.45
                      }
                      strokeWidth={line.plane === 'horizon' ? 1.5 : 0.75}
                    />
                  ))}
                {vectorSmartGuidesEnabled(vectorPrefs, drawingOptions.smartGuides) &&
                  hoverPoint &&
                  (tool === 'pen' ||
                    tool === 'curvature' ||
                    tool === 'pencil' ||
                    tool === 'rect' ||
                    tool === 'ellipse' ||
                    tool === 'line' ||
                    tool === 'free-transform') &&
                  smartGuidesComplete(doc, hoverPoint, 6 / view.scale).map((guide) =>
                    guide.from && guide.to ? (
                      <g key={`sg-${guide.kind}-${guide.label}-${guide.from.x}-${guide.from.y}`}>
                        <line
                          x1={guide.from.x * view.scale + view.offsetX}
                          y1={guide.from.y * view.scale + view.offsetY}
                          x2={guide.to.x * view.scale + view.offsetX}
                          y2={guide.to.y * view.scale + view.offsetY}
                          stroke={vectorSmartGuideColor(vectorPrefs)}
                          strokeDasharray="4 3"
                        />
                        {guide.point && (
                          <circle
                            cx={guide.point.x * view.scale + view.offsetX}
                            cy={guide.point.y * view.scale + view.offsetY}
                            r={guide.kind === 'intersection' ? 4 : 3}
                            fill="none"
                            stroke={vectorSmartGuideColor(vectorPrefs)}
                          />
                        )}
                      </g>
                    ) : guide.orientation === 'horizontal' ? (
                      <line
                        key={`sg-${guide.orientation}-${guide.position}-${guide.label}`}
                        x1={0}
                        x2="100%"
                        y1={guide.position * view.scale + view.offsetY}
                        y2={guide.position * view.scale + view.offsetY}
                        stroke={vectorSmartGuideColor(vectorPrefs)}
                        strokeDasharray="4 3"
                      />
                    ) : (
                      <line
                        key={`sg-${guide.orientation}-${guide.position}-${guide.label}`}
                        y1={0}
                        y2="100%"
                        x1={guide.position * view.scale + view.offsetX}
                        x2={guide.position * view.scale + view.offsetX}
                        stroke={vectorSmartGuideColor(vectorPrefs)}
                        strokeDasharray="4 3"
                      />
                    ),
                  )}
                {strokePreviewState &&
                  strokePreview(
                    strokePreviewState.kind,
                    strokePreviewState.points,
                    {
                      ...drawingOptions,
                      baseWidth:
                        selected?.appearance.items.find((i) => i.kind === 'stroke')?.stroke
                          ?.weight ?? 2,
                    },
                    strokePreviewState.samples,
                  ).outlines.map((outline, i) => (
                    <polygon
                      key={`stroke-preview-${outline.anchors[0]?.point.x ?? 0}-${outline.anchors[0]?.point.y ?? 0}-${outline.anchors.length}`}
                      points={outline.anchors
                        .map(
                          (a) =>
                            `${a.point.x * view.scale + view.offsetX},${a.point.y * view.scale + view.offsetY}`,
                        )
                        .join(' ')}
                      fill={
                        strokePreviewState.kind === 'eraser'
                          ? 'rgba(224,49,49,0.25)'
                          : (paintBaseColor(
                              proxyPaint(currentAppearance(true), 'fill'),
                              doc.swatches,
                            ) ?? '#1c1c1e')
                      }
                      stroke={strokePreviewState.kind === 'eraser' ? '#e03131' : 'none'}
                      strokeDasharray={strokePreviewState.kind === 'eraser' ? '4 3' : undefined}
                    />
                  ))}
                {tool === 'free-transform' &&
                  selectionBounds() &&
                  (() => {
                    const bounds = selectionBounds() as NonNullable<
                      ReturnType<typeof selectionBounds>
                    >;
                    return (
                      <g stroke="#4f8ff7" fill="white">
                        <rect
                          x={bounds.x * view.scale + view.offsetX}
                          y={bounds.y * view.scale + view.offsetY}
                          width={bounds.width * view.scale}
                          height={bounds.height * view.scale}
                          fill="none"
                        />
                        {freeTransformHandles(bounds).map((h) => (
                          <rect
                            key={h.handle}
                            x={h.point.x * view.scale + view.offsetX - 4}
                            y={h.point.y * view.scale + view.offsetY - 4}
                            width={8}
                            height={8}
                          />
                        ))}
                      </g>
                    );
                  })()}
                {(tool === 'select' || tool === 'direct') && selected?.kind === 'shape' && (
                  <g pointerEvents="none">
                    {(() => {
                      const bounds = nodeBounds(
                        selected,
                        doc.viewPrefs.usePreviewBounds ? 'preview' : 'geometric',
                      );
                      return (
                        <rect
                          x={bounds.x * view.scale + view.offsetX}
                          y={bounds.y * view.scale + view.offsetY}
                          width={bounds.width * view.scale}
                          height={bounds.height * view.scale}
                          fill="none"
                          stroke="#4f8ff7"
                          strokeDasharray={doc.viewPrefs.usePreviewBounds ? '5 3' : undefined}
                        />
                      );
                    })()}
                    {shapeWidgets(selected).map((widget) => {
                      const cx = widget.point.x * view.scale + view.offsetX;
                      const cy = widget.point.y * view.scale + view.offsetY;
                      return widget.kind === 'transform' ? (
                        <rect
                          key={widget.id}
                          x={cx - 4}
                          y={cy - 4}
                          width={8}
                          height={8}
                          fill="white"
                          stroke="#4f8ff7"
                        />
                      ) : (
                        <circle
                          key={widget.id}
                          cx={cx}
                          cy={cy}
                          r={5}
                          fill="#e8590c"
                          stroke="white"
                          strokeWidth={1.5}
                        />
                      );
                    })}
                  </g>
                )}
                {(tool === 'select' || tool === 'direct') &&
                  (selectedIds.length > 0 || anchorSelection.length > 0) &&
                  (() => {
                    const overlay = selectionOverlay(doc, selectedIds, anchorSelection);
                    const px = (v: Vec) => ({
                      x: v.x * view.scale + view.offsetX,
                      y: v.y * view.scale + view.offsetY,
                    });
                    const hover =
                      tool === 'direct' && hoverPoint
                        ? hoverAnchor(doc, hoverPoint, 8 / view.scale)
                        : null;
                    const hoverPoint2 = hover
                      ? overlay.anchors.find(
                          (a) =>
                            a.ref.nodeId === hover.nodeId &&
                            a.ref.subpath === hover.subpath &&
                            a.ref.anchor === hover.anchor,
                        )?.point
                      : undefined;
                    const singleShape = selectedIds.length === 1 && selected?.kind === 'shape';
                    return (
                      <g pointerEvents="none">
                        {tool === 'select' && overlay.bounds && (
                          <g>
                            <rect
                              x={overlay.bounds.x * view.scale + view.offsetX}
                              y={overlay.bounds.y * view.scale + view.offsetY}
                              width={overlay.bounds.width * view.scale}
                              height={overlay.bounds.height * view.scale}
                              fill="none"
                              stroke="#4f8ff7"
                              strokeDasharray={doc.viewPrefs.usePreviewBounds ? '5 3' : undefined}
                            />
                            {!singleShape &&
                              overlay.handles.map((h) => {
                                const c = px(h.point);
                                return (
                                  <rect
                                    key={`bbox-${h.handle}`}
                                    x={c.x - 4}
                                    y={c.y - 4}
                                    width={8}
                                    height={8}
                                    fill="white"
                                    stroke="#4f8ff7"
                                  />
                                );
                              })}
                          </g>
                        )}
                        {tool === 'direct' && (
                          <g>
                            {overlay.segments
                              .filter((segment) => segment.highlighted)
                              .map((segment, i) => {
                                const a = px(segment.a);
                                const b = px(segment.b);
                                return (
                                  <line
                                    key={`seg-${segment.a.x}-${segment.a.y}-${segment.b.x}-${segment.b.y}`}
                                    x1={a.x}
                                    y1={a.y}
                                    x2={b.x}
                                    y2={b.y}
                                    stroke="#4f8ff7"
                                    strokeWidth={segment.bothEnds ? 2.5 : 1.5}
                                  />
                                );
                              })}
                            {overlay.handleLines.map((line, i) => {
                              const a = px(line.anchor);
                              const b = px(line.handle);
                              return (
                                <g
                                  key={`handle-${line.anchor.x}-${line.anchor.y}-${line.handle.x}-${line.handle.y}`}
                                >
                                  <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#4f8ff7" />
                                  <circle cx={b.x} cy={b.y} r={3.5} fill="white" stroke="#4f8ff7" />
                                </g>
                              );
                            })}
                            {overlay.anchors.map((anchor) => {
                              const c = px(anchor.point);
                              return (
                                <rect
                                  key={`anchor-${anchor.ref.nodeId}-${anchor.ref.subpath}-${anchor.ref.anchor}`}
                                  x={c.x - 3.5}
                                  y={c.y - 3.5}
                                  width={7}
                                  height={7}
                                  fill={anchor.selected ? '#4f8ff7' : 'white'}
                                  stroke="#4f8ff7"
                                />
                              );
                            })}
                            {hoverPoint2 &&
                              (() => {
                                const c = px(hoverPoint2);
                                return (
                                  <rect
                                    x={c.x - 5.5}
                                    y={c.y - 5.5}
                                    width={11}
                                    height={11}
                                    fill="none"
                                    stroke="#e8590c"
                                    strokeWidth={2}
                                  />
                                );
                              })()}
                          </g>
                        )}
                      </g>
                    );
                  })()}
                {(tool === 'gradient' || tool === 'mesh') &&
                  selected &&
                  (() => {
                    const item = selected.appearance.items.find((i) => i.paint.type === 'gradient');
                    if (!item || item.paint.type !== 'gradient') return null;
                    const bounds = nodeBounds(selected);
                    const px = (v: Vec) => ({
                      x: v.x * view.scale + view.offsetX,
                      y: v.y * view.scale + view.offsetY,
                    });
                    if (tool === 'mesh' && item.paint.mesh) {
                      const mesh = item.paint.mesh;
                      const pt = (row: number, col: number) => {
                        const mp = mesh.points[row * (mesh.cols + 1) + col];
                        return px({
                          x: bounds.x + (mp?.x ?? col / mesh.cols) * bounds.width,
                          y: bounds.y + (mp?.y ?? row / mesh.rows) * bounds.height,
                        });
                      };
                      return (
                        <g pointerEvents="none" stroke="#4f8ff7" fill="none">
                          {Array.from({ length: mesh.rows + 1 }, (_, row) => (
                            <polyline
                              key={`mesh-row-${Array.from({ length: mesh.cols + 1 }, (_, c) => pt(row, c).x).join('-')}`}
                              points={Array.from({ length: mesh.cols + 1 }, (_, col) => {
                                const c = pt(row, col);
                                return `${c.x},${c.y}`;
                              }).join(' ')}
                            />
                          ))}
                          {Array.from({ length: mesh.cols + 1 }, (_, col) => (
                            <polyline
                              key={`mesh-col-${Array.from({ length: mesh.rows + 1 }, (_, r) => pt(r, col).y).join('-')}`}
                              points={Array.from({ length: mesh.rows + 1 }, (_, row) => {
                                const c = pt(row, col);
                                return `${c.x},${c.y}`;
                              }).join(' ')}
                            />
                          ))}
                          {mesh.points.map((mp) => {
                            const c = px({
                              x: bounds.x + mp.x * bounds.width,
                              y: bounds.y + mp.y * bounds.height,
                            });
                            return (
                              <circle
                                key={mp.id}
                                cx={c.x}
                                cy={c.y}
                                r={5}
                                fill={mp.color}
                                stroke="white"
                                strokeWidth={1.5}
                              />
                            );
                          })}
                        </g>
                      );
                    }
                    const annotator = gradientAnnotator(item.paint, bounds, doc.swatches);
                    const a = px(annotator.start);
                    const b = px(annotator.end);
                    return (
                      <g pointerEvents="none">
                        <line
                          x1={a.x}
                          y1={a.y}
                          x2={b.x}
                          y2={b.y}
                          stroke="#4f8ff7"
                          strokeWidth={1.5}
                        />
                        <circle cx={a.x} cy={a.y} r={4} fill="white" stroke="#4f8ff7" />
                        <circle cx={b.x} cy={b.y} r={4} fill="white" stroke="#4f8ff7" />
                        {annotator.stops.map((s) => {
                          const c = px(s.point);
                          return (
                            <circle
                              key={s.index}
                              cx={c.x}
                              cy={c.y}
                              r={6}
                              fill={s.color}
                              stroke="white"
                              strokeWidth={1.5}
                            />
                          );
                        })}
                        {annotator.midpoints.map((m) => {
                          const c = px(m.point);
                          return (
                            <rect
                              key={m.index}
                              x={c.x - 4}
                              y={c.y - 4}
                              width={8}
                              height={8}
                              transform={`rotate(45 ${c.x} ${c.y})`}
                              fill="white"
                              stroke="#4f8ff7"
                            />
                          );
                        })}
                        {annotator.focal &&
                          (() => {
                            const c = px(annotator.focal);
                            return <circle cx={c.x} cy={c.y} r={3} fill="#e8590c" stroke="white" />;
                          })()}
                      </g>
                    );
                  })()}
                {dragRef.current?.creating &&
                  (dragRef.current.creating === 'marquee' ||
                    dragRef.current.creating === 'direct-marquee') &&
                  hoverPoint && (
                    <rect
                      x={
                        Math.min(dragRef.current.start.x, hoverPoint.x) * view.scale + view.offsetX
                      }
                      y={
                        Math.min(dragRef.current.start.y, hoverPoint.y) * view.scale + view.offsetY
                      }
                      width={Math.abs(hoverPoint.x - dragRef.current.start.x) * view.scale}
                      height={Math.abs(hoverPoint.y - dragRef.current.start.y) * view.scale}
                      fill="rgba(79,143,247,0.12)"
                      stroke="#4f8ff7"
                      strokeDasharray="4 3"
                      pointerEvents="none"
                    />
                  )}
                {penSession && penSession.anchors.length > 0 && (
                  <g stroke="#4f8ff7" fill="none">
                    <polyline
                      points={penSession.anchors
                        .map(
                          (a) =>
                            `${a.point.x * view.scale + view.offsetX},${a.point.y * view.scale + view.offsetY}`,
                        )
                        .join(' ')}
                    />
                    {drawingOptions.rubberBand && hoverPoint && (
                      <line
                        x1={
                          penSession.anchors[penSession.anchors.length - 1].point.x * view.scale +
                          view.offsetX
                        }
                        y1={
                          penSession.anchors[penSession.anchors.length - 1].point.y * view.scale +
                          view.offsetY
                        }
                        x2={hoverPoint.x * view.scale + view.offsetX}
                        y2={hoverPoint.y * view.scale + view.offsetY}
                        strokeDasharray="4 3"
                      />
                    )}
                    {penSession.anchors.map((a, i) => (
                      <g key={`${a.point.x}-${a.point.y}`}>
                        {a.handle && (
                          <line
                            x1={(a.point.x - a.handle.x) * view.scale + view.offsetX}
                            y1={(a.point.y - a.handle.y) * view.scale + view.offsetY}
                            x2={(a.point.x + a.handle.x) * view.scale + view.offsetX}
                            y2={(a.point.y + a.handle.y) * view.scale + view.offsetY}
                          />
                        )}
                        <rect
                          x={a.point.x * view.scale + view.offsetX - 3}
                          y={a.point.y * view.scale + view.offsetY - 3}
                          width={6}
                          height={6}
                          fill={i === 0 ? '#4f8ff7' : 'white'}
                        />
                      </g>
                    ))}
                  </g>
                )}
                {curvatureSession && curvatureSession.points.length > 0 && (
                  <g stroke="#4f8ff7" fill="none">
                    <polyline
                      points={[...curvatureSession.points, ...(hoverPoint ? [hoverPoint] : [])]
                        .map(
                          (pt) =>
                            `${pt.x * view.scale + view.offsetX},${pt.y * view.scale + view.offsetY}`,
                        )
                        .join(' ')}
                      strokeDasharray={drawingOptions.rubberBand ? undefined : '4 3'}
                    />
                    {curvatureSession.points.map((pt, i) => (
                      <circle
                        key={`${pt.x}-${pt.y}`}
                        cx={pt.x * view.scale + view.offsetX}
                        cy={pt.y * view.scale + view.offsetY}
                        r={curvatureSession.corners.includes(i) ? 4 : 3}
                        fill={curvatureSession.corners.includes(i) ? '#e8590c' : 'white'}
                      />
                    ))}
                  </g>
                )}
                {(tool === 'live-paint' || tool === 'live-paint-select') &&
                  hoverPoint &&
                  (() => {
                    const group =
                      livePaintGroup ?? doc.nodes.find((n) => n.kind === 'group' && n.livePaint);
                    if (!group || group.kind !== 'group' || !group.livePaint) return null;
                    const hit = livePaintHit(doc, group.id, hoverPoint, 6 / view.scale);
                    const face = group.livePaint.faces.find((f) => f.id === hit.faceId);
                    const edge = group.livePaint.edges.find((e) => e.id === hit.edgeId);
                    const toScreen = (pt: Vec) =>
                      `${pt.x * view.scale + view.offsetX},${pt.y * view.scale + view.offsetY}`;
                    return (
                      <g pointerEvents="none">
                        {face?.rings.map((ring, i) => (
                          <polygon
                            key={`lp-face-${ring[0]?.x ?? 0}-${ring[0]?.y ?? 0}-${ring.length}`}
                            points={ring.map(toScreen).join(' ')}
                            fill={paintOptions.fillColor}
                            fillOpacity={0.35}
                            stroke="#e8590c"
                            strokeWidth={1.5}
                          />
                        ))}
                        {edge && (
                          <polyline
                            points={edge.points.map(toScreen).join(' ')}
                            fill="none"
                            stroke="#e8590c"
                            strokeWidth={Math.max(2, edge.weight * view.scale)}
                          />
                        )}
                      </g>
                    );
                  })()}
                {simplifyGhost?.map((sp) => (
                  <polyline
                    key={`simplify-ghost-${sp.anchors[0]?.point.x ?? 0}-${sp.anchors[0]?.point.y ?? 0}-${sp.anchors.length}`}
                    points={flattenSubpath(sp)
                      .map(
                        (pt) =>
                          `${pt.x * view.scale + view.offsetX},${pt.y * view.scale + view.offsetY}`,
                      )
                      .join(' ')}
                    fill="none"
                    stroke="#e8590c"
                    strokeWidth={1.5}
                    strokeDasharray="5 4"
                    pointerEvents="none"
                  />
                ))}
                {doc.guides.map((guide) =>
                  guide.points && guide.points.length >= 2 ? (
                    <polyline
                      key={guide.id}
                      points={guide.points
                        .map(
                          (pt) =>
                            `${pt.x * view.scale + view.offsetX},${pt.y * view.scale + view.offsetY}`,
                        )
                        .join(' ')}
                      fill="none"
                      stroke={vectorGuideColor(vectorPrefs, doc.viewPrefs.guideColor)}
                      strokeWidth={1}
                      strokeDasharray={vectorGuideDash(vectorPrefs, doc.viewPrefs.guideStyle)}
                      pointerEvents="none"
                    />
                  ) : guide.orientation === 'horizontal' ? (
                    <line
                      key={guide.id}
                      x1={0}
                      x2="100%"
                      y1={guide.position * view.scale + view.offsetY}
                      y2={guide.position * view.scale + view.offsetY}
                      stroke={vectorGuideColor(vectorPrefs, doc.viewPrefs.guideColor)}
                      strokeWidth={1}
                      strokeDasharray={vectorGuideDash(vectorPrefs, doc.viewPrefs.guideStyle)}
                    />
                  ) : (
                    <line
                      key={guide.id}
                      y1={0}
                      y2="100%"
                      x1={guide.position * view.scale + view.offsetX}
                      x2={guide.position * view.scale + view.offsetX}
                      stroke={vectorGuideColor(vectorPrefs, doc.viewPrefs.guideColor)}
                      strokeWidth={1}
                      strokeDasharray={vectorGuideDash(vectorPrefs, doc.viewPrefs.guideStyle)}
                    />
                  ),
                )}
                {doc.viewPrefs.grid &&
                  vectorGridInFront(vectorPrefs, doc.viewPrefs.gridInFront) &&
                  gridLines(
                    allArtboardsBounds(doc),
                    vectorGridSpacing(vectorPrefs, doc.viewPrefs.gridSpacing),
                    vectorGridSubdivisions(vectorPrefs, doc.viewPrefs.gridSubdivisions),
                  ).map((line) =>
                    line.orientation === 'vertical' ? (
                      <line
                        key={`grid-v-${line.position}`}
                        x1={line.position * view.scale + view.offsetX}
                        x2={line.position * view.scale + view.offsetX}
                        y1={0}
                        y2="100%"
                        stroke={doc.viewPrefs.gridColor}
                        strokeOpacity={line.major ? 0.55 : 0.25}
                        strokeWidth={line.major ? 1 : 0.5}
                      />
                    ) : (
                      <line
                        key={`grid-h-${line.position}`}
                        x1={0}
                        x2="100%"
                        y1={line.position * view.scale + view.offsetY}
                        y2={line.position * view.scale + view.offsetY}
                        stroke={doc.viewPrefs.gridColor}
                        strokeOpacity={line.major ? 0.55 : 0.25}
                        strokeWidth={line.major ? 1 : 0.5}
                      />
                    ),
                  )}
                {doc.viewPrefs.previewMode === 'outline' &&
                  doc.nodes
                    .filter((n) => n.visible)
                    .flatMap((n) =>
                      nodeSubpaths(n).map((sp) => (
                        <polyline
                          key={`outline-${n.id}-${sp.anchors[0]?.point.x ?? 0}-${sp.anchors[0]?.point.y ?? 0}-${sp.anchors.length}`}
                          points={sp.anchors
                            .map(
                              (a) =>
                                `${a.point.x * view.scale + view.offsetX},${a.point.y * view.scale + view.offsetY}`,
                            )
                            .join(' ')}
                          fill="none"
                          stroke="currentColor"
                          strokeWidth={1}
                        />
                      )),
                    )}
                {doc.viewPrefs.trimView &&
                  (() => {
                    const board =
                      doc.artboards.find((b) => b.id === doc.activeArtboardId) ?? doc.artboards[0];
                    if (!board) return null;
                    const x = board.x * view.scale + view.offsetX;
                    const y = board.y * view.scale + view.offsetY;
                    const w = board.width * view.scale;
                    const h = board.height * view.scale;
                    const fill = 'var(--background)';
                    return (
                      <g opacity={0.92}>
                        <rect x={0} y={0} width="100%" height={Math.max(0, y)} fill={fill} />
                        <rect x={0} y={y + h} width="100%" height="100%" fill={fill} />
                        <rect x={0} y={y} width={Math.max(0, x)} height={h} fill={fill} />
                        <rect x={x + w} y={y} width="100%" height={h} fill={fill} />
                      </g>
                    );
                  })()}
              </svg>
            }
            {doc.viewPrefs.rulers && (
              <>
                <svg
                  className="pointer-events-auto absolute top-0 right-0 left-5 h-5 cursor-row-resize bg-muted/60"
                  aria-label="Horizontal ruler — drag down to add a guide"
                  onPointerDown={(event) => {
                    if (doc.viewPrefs.guidesLocked) return;
                    const container = event.currentTarget.parentElement?.getBoundingClientRect();
                    const onUp = (up: PointerEvent) => {
                      window.removeEventListener('pointerup', onUp);
                      if (!container) return;
                      const guide = guideFromRuler('horizontal', up.clientY - container.top, view);
                      commit({ ...doc, guides: [...doc.guides, guide] }, 'Add guide from ruler');
                    };
                    window.addEventListener('pointerup', onUp);
                  }}
                >
                  {rulerTicks(
                    allArtboardsBounds(doc).x - 200,
                    allArtboardsBounds(doc).x + allArtboardsBounds(doc).width + 200,
                    doc.viewPrefs.rulerUnit,
                    rulerOrigin(doc).x,
                    view.scale,
                  ).map((tick) => (
                    <g key={`rx-${tick.position}`}>
                      <line
                        x1={tick.position * view.scale + view.offsetX - 20}
                        x2={tick.position * view.scale + view.offsetX - 20}
                        y1={tick.major ? 8 : 14}
                        y2={20}
                        stroke="currentColor"
                        strokeOpacity={0.5}
                      />
                      {tick.major && (
                        <text
                          x={tick.position * view.scale + view.offsetX - 18}
                          y={8}
                          fontSize={8}
                          fill="currentColor"
                          opacity={0.7}
                        >
                          {tick.label}
                        </text>
                      )}
                    </g>
                  ))}
                </svg>
                <svg
                  className="pointer-events-auto absolute top-5 bottom-0 left-0 w-5 cursor-col-resize bg-muted/60"
                  aria-label="Vertical ruler — drag right to add a guide"
                  onPointerDown={(event) => {
                    if (doc.viewPrefs.guidesLocked) return;
                    const container = event.currentTarget.parentElement?.getBoundingClientRect();
                    const onUp = (up: PointerEvent) => {
                      window.removeEventListener('pointerup', onUp);
                      if (!container) return;
                      const guide = guideFromRuler('vertical', up.clientX - container.left, view);
                      commit({ ...doc, guides: [...doc.guides, guide] }, 'Add guide from ruler');
                    };
                    window.addEventListener('pointerup', onUp);
                  }}
                >
                  {rulerTicks(
                    allArtboardsBounds(doc).y - 200,
                    allArtboardsBounds(doc).y + allArtboardsBounds(doc).height + 200,
                    doc.viewPrefs.rulerUnit,
                    rulerOrigin(doc).y,
                    view.scale,
                  ).map((tick) => (
                    <g key={`ry-${tick.position}`}>
                      <line
                        y1={tick.position * view.scale + view.offsetY - 20}
                        y2={tick.position * view.scale + view.offsetY - 20}
                        x1={tick.major ? 8 : 14}
                        x2={20}
                        stroke="currentColor"
                        strokeOpacity={0.5}
                      />
                      {tick.major && (
                        <text
                          y={tick.position * view.scale + view.offsetY - 22}
                          x={2}
                          fontSize={8}
                          fill="currentColor"
                          opacity={0.7}
                        >
                          {tick.label}
                        </text>
                      )}
                    </g>
                  ))}
                </svg>
              </>
            )}
          </div>
        </div>
      </div>
      <div
        className={`flex w-72 shrink-0 flex-col border-l ${doc.viewPrefs.presentationMode ? 'hidden' : ''}`}
      >
        <div className="flex flex-wrap border-b">
          {(
            [
              ['file', 'File'],
              ['layers', 'Layers'],
              ['appearance', 'Appearance'],
              ['swatches', 'Swatches'],
              ['styles', 'Styles'],
              ['type', 'Type'],
              ['brushes', 'Brushes'],
              ['symbols', 'Symbols'],
              ['transparency', 'Transparency'],
              ['effects', 'Effects'],
              ['prepress', 'Prepress'],
              ['data', 'Trace & Data'],
              ['export', 'Export'],
              ['workspace', 'Workspace'],
              ['view', 'View'],
              ['select', 'Select'],
              ['shapes', 'Shapes'],
              ['drawing', 'Drawing'],
              ['paint', 'Paint'],
              ['path', 'Path'],
            ] as const
          )
            .slice()
            .sort((a, b) => {
              const ai = tabOrder.indexOf(a[0]);
              const bi = tabOrder.indexOf(b[0]);
              return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
            })
            .map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={sidebarTab === id}
                className={cn(
                  'flex-1 px-1 py-1.5 text-[11px] font-medium whitespace-nowrap',
                  sidebarTab === id ? 'bg-accent' : 'text-muted-foreground',
                )}
                onClick={() => setSidebarTab(id)}
              >
                {label}
              </button>
            ))}
        </div>
        {sidebarTab !== 'layers' ? (
          <div className="min-h-0 flex-1 overflow-auto">
            {sidebarTab === 'file' && (
              <FilePanel
                doc={doc}
                session={{
                  documentId: savedId,
                  name: doc.name,
                  format: 'ai',
                  readOnly: sessionFlags.readOnly,
                  isCopy: sessionFlags.isCopy,
                  dirty: sessionFlags.dirty,
                }}
                savedDocs={(listQuery.data ?? []).map((row) => ({
                  id: row.id,
                  name: row.name,
                  document: normalizeDocument(row.document),
                  updatedAt: row.updatedAt,
                }))}
                onOpen={openDocument}
                onDoc={commit}
                onSave={(mode, options, name) => void saveWith(mode, options, name)}
                onStatus={setStatus}
              />
            )}
            {sidebarTab === 'appearance' &&
              (selected ? (
                <AppearanceStack
                  doc={doc}
                  node={selected}
                  onAppearance={applyAppearance}
                  onDoc={commit}
                  onEditEffect={() => setSidebarTab('effects')}
                />
              ) : (
                <p className="p-3 text-sm text-muted-foreground">
                  Select artwork to edit its appearance stack.
                </p>
              ))}
            {sidebarTab === 'swatches' && (
              <>
                <SwatchesPanel
                  doc={doc}
                  node={selected}
                  onDoc={commit}
                  onAppearance={applyAppearance}
                  onStatus={setStatus}
                />
                <ColourPanel
                  doc={doc}
                  node={selected}
                  onDoc={commit}
                  onAppearance={applyAppearance}
                  onStatus={setStatus}
                />
              </>
            )}
            {sidebarTab === 'type' && (
              <TypePanel
                doc={doc}
                node={selected?.kind === 'text' ? selected : null}
                selection={selection}
                onDoc={commit}
                onApplyText={applyText}
                onStatus={setStatus}
              />
            )}
            {sidebarTab === 'brushes' && (
              <BrushesPanel
                doc={doc}
                selection={selection}
                onDoc={commit}
                onStatus={setStatus}
                currentBrushId={currentBrushId}
                onCurrentBrush={setCurrentBrushId}
              />
            )}
            {sidebarTab === 'symbols' && (
              <SymbolsPanel
                doc={doc}
                selection={selection}
                onDoc={commit}
                onStatus={setStatus}
                onPlace={placeSymbol}
                onEditSymbol={editSymbol}
                symbolismTool={symbolismTool}
                onSymbolismTool={(tool) => {
                  setSymbolismTool(tool);
                  setTool('symbolism');
                }}
                symbolism={symbolism}
                onSymbolism={setSymbolism}
                currentSymbolId={currentSymbolId}
                onCurrentSymbol={setCurrentSymbolId}
              />
            )}
            {sidebarTab === 'transparency' && (
              <TransparencyPanel
                doc={doc}
                selection={selection}
                onDoc={commit}
                onStatus={setStatus}
                onEditGroup={editGroup}
              />
            )}
            {sidebarTab === 'effects' && (
              <EffectsPanel
                doc={doc}
                selection={selection}
                onDoc={commit}
                onStatus={setStatus}
                warpTool={warpTool}
                onWarpTool={setWarpTool}
                warpBrush={warpBrush}
                onWarpBrush={setWarpBrush}
                onActivateTool={(nextTool) => setTool(nextTool)}
              />
            )}
            {sidebarTab === 'prepress' && (
              <PrepressPanel
                doc={doc}
                onDoc={commit}
                onStatus={setStatus}
                selectedId={selectedId}
              />
            )}
            {sidebarTab === 'data' && (
              <DataPanel doc={doc} selection={selection} onDoc={commit} onStatus={setStatus} />
            )}
            {sidebarTab === 'export' && (
              <ExportPanel doc={doc} selection={selection} onDoc={commit} onStatus={setStatus} />
            )}
            {sidebarTab === 'workspace' && (
              <WorkspacePanel
                doc={doc}
                selection={selection}
                onStatus={setStatus}
                onPreset={(preset) => {
                  setTabOrder(preset.sidebarTabs);
                  const first = preset.sidebarTabs[0];
                  if (first) setSidebarTab(first as typeof sidebarTab);
                }}
              />
            )}
            {sidebarTab === 'view' && (
              <ViewPanel
                doc={doc}
                selectedIds={selectedIds}
                cursor={hoverPoint}
                view={view}
                viewport={{
                  width: canvasRef.current?.clientWidth ?? 900,
                  height: canvasRef.current?.clientHeight ?? 600,
                }}
                onDoc={commit}
                onView={setView}
                onStatus={setStatus}
              />
            )}
            {sidebarTab === 'select' && (
              <SelectionPanel
                doc={doc}
                selection={selection}
                selectedIds={selectedIds}
                anchorCount={anchorSelection.length}
                previousIds={previousIds}
                clipboard={clipboard}
                lastTransform={lastTransform}
                onDoc={commit}
                onSelect={selectMany}
                onClipboard={setClipboard}
                onLastTransform={setLastTransform}
                onZoomSelection={() => {
                  const canvas = canvasRef.current;
                  const view2 = zoomToSelection(doc, selectedIds, {
                    width: canvas?.clientWidth ?? 900,
                    height: canvas?.clientHeight ?? 600,
                  });
                  if (view2) setView(view2);
                }}
                onStatus={setStatus}
              />
            )}
            {sidebarTab === 'shapes' && (
              <ShapesPanel doc={doc} selected={selected} commit={commit} select={selectOnly} />
            )}
            {sidebarTab === 'drawing' && (
              <DrawingPanel
                options={drawingOptions}
                onOptions={setDrawingOptions}
                mode={drawingMode}
                onMode={(mode) => {
                  setDrawingMode(mode);
                  setStatus(
                    mode === 'inside'
                      ? 'Draw Inside: new artwork clips to the selected object'
                      : mode === 'behind'
                        ? 'Draw Behind'
                        : 'Draw Normal',
                  );
                }}
                hasContainer={Boolean(selected)}
                onFinishPath={() => {
                  if (penSession) finishPen(false);
                  if (curvatureSession) finishCurvature();
                }}
              />
            )}
            {sidebarTab === 'paint' && (
              <PaintPanel
                options={paintOptions}
                onOptions={setPaintOptions}
                hasSelection={selection.length > 0}
                livePaintGroupId={livePaintGroup?.id ?? null}
                shaperChildren={
                  shaperGroup?.children.map((child) => ({ id: child.id, name: child.name })) ?? []
                }
                paintSelection={paintSelection}
                onMakeLivePaint={() => void makeLivePaintFromSelection()}
                onExpandLivePaint={() => {
                  if (!livePaintGroup) return;
                  void client.illustrator.livePaintExpand
                    .mutate({
                      document: doc as never,
                      groupId: livePaintGroup.id,
                      mergeSameFill: paintOptions.mergeSameFill,
                    })
                    .then((result) => {
                      commit(result.document as VectorDocument);
                      selectMany(result.nodeIds);
                      setStatus('Live Paint expanded');
                    })
                    .catch(paintServerError);
                }}
                onReleaseLivePaint={() => {
                  if (!livePaintGroup) return;
                  void client.illustrator.livePaintRelease
                    .mutate({ document: doc as never, groupId: livePaintGroup.id })
                    .then((result) => {
                      commit(result.document as VectorDocument);
                      selectMany(result.nodeIds);
                      setStatus('Live Paint released');
                    })
                    .catch(paintServerError);
                }}
                onGapChange={(gapSize, gap) => {
                  if (!livePaintGroup) return;
                  void client.illustrator.livePaintGap
                    .mutate({ document: doc as never, groupId: livePaintGroup.id, gapSize, gap })
                    .then((result) => {
                      commit(result.document as VectorDocument);
                      setStatus(`Live Paint gap: ${gapSize}`);
                    })
                    .catch(paintServerError);
                }}
                onRecolourSelection={() => void recolourPaintSelection()}
                onEditShaperChild={(childId, edit) => {
                  if (!shaperGroup) return;
                  void client.illustrator.shaperEdit
                    .mutate({
                      document: doc as never,
                      groupId: shaperGroup.id,
                      childId,
                      dx: edit.dx,
                      dy: edit.dy,
                      scale: edit.scale,
                      ...(edit.recolour ? { fill: solidPaint(paintOptions.fillColor) } : {}),
                    })
                    .then((result) => {
                      commit(result.document as VectorDocument);
                      setStatus('Shaper shape edited');
                    })
                    .catch(paintServerError);
                }}
              />
            )}
            {sidebarTab === 'path' && (
              <PathOpsPanel
                doc={doc}
                selection={selection}
                selected={selected}
                commit={commit}
                selectMany={selectMany}
                onStatus={setStatus}
                onPathfinder={(op, options) => void pathfinderOp(op, options)}
                onGhost={setSimplifyGhost}
              />
            )}
            {sidebarTab === 'styles' && (
              <GraphicStylesPanel
                doc={doc}
                node={selected}
                onDoc={commit}
                onNode={applyNode}
                onStatus={setStatus}
              />
            )}
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-auto">
            <StructurePanel
              doc={doc}
              selection={selection}
              selectedIds={selectedIds}
              onDoc={commit}
              onSelect={(id, shift) => {
                if (!id) return selectOnly(null);
                if (shift) {
                  setSelectedIds((ids) =>
                    ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id],
                  );
                  setSelectedId(id);
                } else selectOnly(id);
              }}
              onStatus={setStatus}
              onZoom={(mode) => {
                const canvas = canvasRef.current;
                const viewport = {
                  width: canvas?.clientWidth ?? 900,
                  height: canvas?.clientHeight ?? 600,
                };
                if (mode === 'actual') setView((v) => ({ ...v, scale: 1 }));
                else if (mode === 'fit-all') setView(zoomToFit(allArtboardsBounds(doc), viewport));
                else setView(zoomToFit(activeArtboard(doc), viewport));
              }}
            />
          </div>
        )}
        <div className="border-t p-2 text-xs text-muted-foreground">
          {selected ? `${selected.name} · ${selected.kind}` : 'Nothing selected'} · {backend}
          {sessionFlags.dirty ? ' • unsaved' : ''}
          {sessionFlags.readOnly ? ' • read-only' : ''}
          {status && <div>{status}</div>}
        </div>
      </div>
    </div>
  );
}
