import { getVectorHost } from './vector-host/get-vector-host';
import {
  useMutation,
  useQuery,
} from '@tanstack/react-query';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import type { WarpBrushOptions } from './illustrator/EffectsPanel';
import {
  defaultPaintOptions,
  type PaintOptions,
} from './illustrator/PaintPanel';
import type { IsolationState } from './illustrator/use-vector-slice5';
import {
  IllustratorRenderer,
  type ViewTransform,
} from './illustrator/webgpu-renderer';
import i18n from '@dockflow/lib/i18n';
import { readScopedMirror } from '@dockflow/lib/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/lib/account-mirror/write-scoped-mirror';
import { fireAndForget } from '@dockflow/lib/lib/caught-error/fire-and-forget';
import { requestConfirm } from '@dockflow/lib/lib/confirm/request-confirm';
import { fetchAllIllustratorPages } from '@dockflow/lib/lib/fetch-all-illustrator-pages';
import type { selectionBoundsOf } from '../functions/illustrator/direct-selection';
import {
  type DrawingMode,
  type DrawingOptions,
  defaultDrawingOptions,
  normalizeDrawingOptions,
  type PenAnchorInput,
  type StylusSample,
} from '../functions/illustrator/drawing';
import type { FreeTransformHandle } from '../functions/illustrator/drawing-finish';
import {
  autosaveDue,
  type DocumentSession,
  defaultAutosave,
  makeRecoverySnapshot,
  normalizeRecovery,
  recoveryOffer,
} from '../functions/illustrator/lifecycle';
import {
  createDocument,
  nodeBounds,
  normalizeDocument,
  type Subpath,
  type Vec,
  type VectorDocument,
  type VectorNode,
} from '../functions/illustrator/model';
import {
  loadVectorPreferences,
  trimVectorHistory,
  VECTOR_PREFERENCES_EVENT,
  VECTOR_WORKSPACE_STORAGE_KEY,
  vectorPerformance,
} from '../functions/illustrator/preferences';
import { resolveVectorBlackDisplay } from '../functions/illustrator/resolve-vector-black-display';
import type {
  AnchorRef,
  ClipboardPayload,
} from '../functions/illustrator/selection';
import type {
  BoundsHandle,
  TransformSpec,
} from '../functions/illustrator/selection-transform';
import type { ShapeWidget } from '../functions/illustrator/shape-widgets';
import type { ShapeSpec } from '../functions/illustrator/shapes';
import { effectiveLayerState } from '../functions/illustrator/structure';
import type { SymbolismTool } from '../functions/illustrator/symbols';
import type { WarpBrushTool } from '../functions/illustrator/warp-brush';
import { parseIllustratorWorkspaceSettings } from '../functions/illustrator/workspace-settings';
import { readSyncedSetting } from '@dockflow/lib/lib/profile-sync/read-synced-setting';
import { ILLUSTRATOR_WORKSPACE_SETTINGS_KEY } from '@dockflow/lib/lib/profile-sync/synced-setting-keys';
import {
  useTRPC,
  useTRPCClient,
} from '@dockflow/lib/lib/trpc';
/** Illustrator panel state: document, tool, selection, view, session and
 * persistence effects. Split from IllustratorPanel.tsx (ratchet god-file
 * split); behaviour is unchanged, stages chain via ReturnType. */
export type Tool =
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
  | 'artboard';
export const TOOLS: { id: Tool; label: string; shortcut: string }[] = [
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
  { id: 'artboard', label: 'Artboard', shortcut: 'Shift+O' },
];
const STORAGE_KEY = 'dockflow:illustrator:document';

function loadLocal(): VectorDocument {
  try {
    const raw = readScopedMirror(STORAGE_KEY);
    if (raw) return normalizeDocument(JSON.parse(raw));
  } catch {
    /* fresh document */
  }
  return createDocument();
}
export function hitNode(doc: VectorDocument, point: Vec): VectorNode | null {
  for (let i = doc.nodes.length - 1; i >= 0; i--) {
    const node = doc.nodes[i];
    if (!node || !node.visible || node.locked) continue;
    const layerState = effectiveLayerState(doc, node.layerId);
    if (!layerState.visible || layerState.locked) continue;
    const b = nodeBounds(node);
    if (point.x >= b.x && point.x <= b.x + b.width && point.y >= b.y && point.y <= b.y + b.height) {
      return node;
    }
  }
  return null;
}

/** Illustrator-parity vector editor, slice 1 (.agents/notes/plans/illustrator-editor.md). */

export function useIllustratorState() {
  // Assigned by the file-ops stage each render; declared here so the
  // autosave effect above its definition can call the latest save.
  const saveRef = useRef<() => Promise<void>>(async () => undefined);
  const trpc = getVectorHost().useTrpc();
  const client = getVectorHost().useClient();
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
        JSON.parse(readScopedMirror('dockflow:illustrator:drawing') ?? 'null'),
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
        ...JSON.parse(readScopedMirror('dockflow:illustrator:paint') ?? 'null'),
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
  const [vectorPrefs, setVectorPrefs] = useState(() => {
    // Synced workspace settings refresh the mirror first, so canvas
    // preferences follow the account even before Workspace opens.
    readSyncedSetting(
      ILLUSTRATOR_WORKSPACE_SETTINGS_KEY,
      VECTOR_WORKSPACE_STORAGE_KEY,
      parseIllustratorWorkspaceSettings,
    );
    return loadVectorPreferences();
  });
  useEffect(() => {
    const reload = () => setVectorPrefs(loadVectorPreferences());
    window.addEventListener(VECTOR_PREFERENCES_EVENT, reload);
    return () => window.removeEventListener(VECTOR_PREFERENCES_EVENT, reload);
  }, []);
  const vectorPrefsRef = useRef(vectorPrefs);
  vectorPrefsRef.current = vectorPrefs;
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
    undoRef.current = trimVectorHistory(
      [...undoRef.current, { label, document }],
      vectorPerformance(vectorPrefsRef.current).historyCap,
    );
    redoRef.current = [];
  };

  const listQuery = useQuery({
    queryKey: trpc.illustrator.list.queryKey(),
    queryFn: () =>
      fetchAllIllustratorPages((cursor) =>
        client.illustrator.list.query({ limit: 50, ...(cursor ? { cursor } : {}) }),
      ),
    retry: false,
  });
  const createMutation = useMutation(trpc.illustrator.create.mutationOptions());
  const updateMutation = useMutation(trpc.illustrator.update.mutationOptions());

  const commit = useCallback((next: VectorDocument, label = 'Edit') => {
    if (sessionRef.current.readOnly) {
      setStatus('Read-only document: Save As to edit a copy');
      return;
    }
    setSessionFlags((flags) => ({ ...flags, dirty: true }));
    setDoc((prev) => {
      undoRef.current = trimVectorHistory(
        [...undoRef.current, { label, document: prev }],
        vectorPerformance(vectorPrefsRef.current).historyCap,
      );
      redoRef.current = [];
      return next;
    });
  }, []);
  useEffect(() => {
    writeScopedMirror(STORAGE_KEY, JSON.stringify(doc));
  }, [doc]);
  useEffect(() => {
    writeScopedMirror('dockflow:illustrator:drawing', JSON.stringify(drawingOptions));
    writeScopedMirror('dockflow:illustrator:paint', JSON.stringify(paintOptions));
  }, [drawingOptions, paintOptions]);
  // Recovery: offer a snapshot newer than the last explicit save (§1).
  useEffect(() => {
    try {
      const raw = readScopedMirror('dockflow:illustrator:recovery');
      const offer = recoveryOffer(
        normalizeRecovery(raw ? JSON.parse(raw) : null),
        Number(readScopedMirror('dockflow:illustrator:last-saved') ?? 0),
      );
      if (offer) {
        fireAndForget(
          'confirm illustrator action',
          requestConfirm({
            title: i18n.t('confirmDialog.restoreSnapshotTitle', { name: offer.name }),
            actionLabel: i18n.t('confirmDialog.restoreSnapshot'),
            cancelLabel: i18n.t('confirmDialog.skipSnapshot'),
          }).then((restore) => {
            if (!restore) return;
            setDoc(offer.document);
            setSessionFlags({ readOnly: false, isCopy: false, dirty: true });
            setStatus('Recovery snapshot restored');
          }),
        );
      }
    } catch {
      /* no recovery snapshot */
    }
  }, []);
  // Autosave + recovery snapshot while dirty (§1).
  useEffect(() => {
    if (!sessionFlags.dirty || sessionFlags.readOnly) return;
    const timer = window.setInterval(() => {
      writeScopedMirror(
        'dockflow:illustrator:recovery',
        JSON.stringify(makeRecoverySnapshot(docRef.current)),
      );
      let settings = defaultAutosave();
      try {
        settings = {
          ...settings,
          ...JSON.parse(readScopedMirror('dockflow:illustrator:autosave') ?? '{}'),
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
  }, [sessionFlags.dirty, sessionFlags.readOnly, savedId, lastSavedAt]);
  // GPU-preview preference picks the renderer backend; the canvas
  // element remounts with it (illustrator-canvas key) because a canvas
  // context type is fixed once created.
  const gpuPreview = vectorPerformance(vectorPrefs).gpuPreview;
  useEffect(() => {
    let cancelled = false;
    if (canvasRef.current) {
      IllustratorRenderer.create(canvasRef.current, { gpuPreview })
        .then((renderer) => {
          if (cancelled) return;
          rendererRef.current = renderer;
          setBackend(renderer.backend);
          renderer.draw(
            docRef.current,
            viewRef.current,
            selectedRef.current,
            resolveVectorBlackDisplay(loadVectorPreferences()),
          );
        })
        .catch((error: unknown) => console.error('Illustrator renderer failed', error));
    }
    return () => {
      cancelled = true;
    };
  }, [gpuPreview]);
  const blackDisplay = resolveVectorBlackDisplay(vectorPrefs);
  useEffect(() => {
    rendererRef.current?.draw(doc, view, selectedId, blackDisplay);
  }, [doc, view, selectedId, blackDisplay]);
  useEffect(() => {
    const onResize = () => rendererRef.current?.draw(doc, view, selectedId, blackDisplay);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [doc, view, selectedId, blackDisplay]);

  return {
    trpc,
    client,
    doc,
    setDoc,
    tool,
    setTool,
    selectedId,
    setSelectedId,
    selectedIds,
    setSelectedIds,
    anchorSelection,
    setAnchorSelection,
    selectedSegment,
    setSelectedSegment,
    view,
    setView,
    backend,
    setBackend,
    status,
    setStatus,
    savedId,
    setSavedId,
    sessionFlags,
    setSessionFlags,
    lastSavedAt,
    setLastSavedAt,
    sessionRef,
    sidebarTab,
    setSidebarTab,
    tabOrder,
    setTabOrder,
    previousIds,
    setPreviousIds,
    clipboard,
    setClipboard,
    lastTransform,
    setLastTransform,
    currentBrushId,
    setCurrentBrushId,
    currentSymbolId,
    setCurrentSymbolId,
    symbolismTool,
    setSymbolismTool,
    symbolism,
    setSymbolism,
    isolation,
    setIsolation,
    warpTool,
    setWarpTool,
    warpBrush,
    setWarpBrush,
    drawingOptions,
    setDrawingOptions,
    drawingMode,
    setDrawingMode,
    simplifyGhost,
    setSimplifyGhost,
    paintOptions,
    setPaintOptions,
    paintSelection,
    setPaintSelection,
    penSession,
    setPenSession,
    curvatureSession,
    setCurvatureSession,
    hoverPoint,
    setHoverPoint,
    strokePreviewState,
    setStrokePreviewState,
    blendFirstRef,
    docRef,
    viewRef,
    selectedRef,
    canvasRef,
    vectorPrefs,
    setVectorPrefs,
    rendererRef,
    dragRef,
    undoRef,
    redoRef,
    pushHistory,
    listQuery,
    createMutation,
    updateMutation,
    commit,
    saveRef,
  };
}
