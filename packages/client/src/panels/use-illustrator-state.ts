import { autosaveDue } from '@dockflow/plugin-vector/functions/illustrator/autosave-due';
import { defaultAutosave } from '@dockflow/plugin-vector/functions/illustrator/default-autosave';
import {
  type DrawingMode,
  type DrawingOptions,
  defaultDrawingOptions,
  normalizeDrawingOptions,
  type PenAnchorInput,
  type StylusSample,
} from '@dockflow/plugin-vector/functions/illustrator/drawing';
import type { FreeTransformHandle } from '@dockflow/plugin-vector/functions/illustrator/drawing-finish';
import type { DocumentSession } from '@dockflow/plugin-vector/functions/illustrator/lifecycle';
import { loadVectorPreferences } from '@dockflow/plugin-vector/functions/illustrator/load-vector-preferences';
import { makeRecoverySnapshot } from '@dockflow/plugin-vector/functions/illustrator/make-recovery-snapshot';
import {
  createDocument,
  normalizeDocument,
  type Subpath,
  type Vec,
  type VectorDocument,
  type VectorNode,
} from '@dockflow/plugin-vector/functions/illustrator/model';
import { normalizeRecovery } from '@dockflow/plugin-vector/functions/illustrator/normalize-recovery';
import { VECTOR_PREFERENCES_EVENT } from '@dockflow/plugin-vector/functions/illustrator/preferences';
import { recoveryOffer } from '@dockflow/plugin-vector/functions/illustrator/recovery-offer';
import type {
  AnchorRef,
  ClipboardPayload,
} from '@dockflow/plugin-vector/functions/illustrator/selection';
import type { selectionBoundsOf } from '@dockflow/plugin-vector/functions/illustrator/selection-bounds-of';
import type {
  BoundsHandle,
  TransformSpec,
} from '@dockflow/plugin-vector/functions/illustrator/selection-transform';
import type { ShapeWidget } from '@dockflow/plugin-vector/functions/illustrator/shape-widgets';
import type { ShapeSpec } from '@dockflow/plugin-vector/functions/illustrator/shapes';
import type { SymbolismTool } from '@dockflow/plugin-vector/functions/illustrator/symbols';
import type { WarpBrushTool } from '@dockflow/plugin-vector/functions/illustrator/warp-brush';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { defaultPaintOptions } from '@dockflow/plugin-vector/components/illustrator/default-paint-options';
import type { WarpBrushOptions } from '@dockflow/plugin-vector/components/illustrator/EffectsPanel';
import type { PaintOptions } from '@dockflow/plugin-vector/components/illustrator/PaintPanel';
import type { IsolationState } from '@dockflow/plugin-vector/components/illustrator/use-vector-slice5';
import { IllustratorRenderer, type ViewTransform } from '@dockflow/plugin-vector/components/illustrator/webgpu-renderer';
import i18n from '@/i18n';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { requestConfirm } from '@/lib/confirm/request-confirm';
import { useTRPC, useTRPCClient } from '@/lib/trpc';
import { STORAGE_KEY, type Tool } from '@dockflow/plugin-vector/components/illustrator-state';

function loadLocal(): VectorDocument {
  try {
    const raw = readScopedMirror(STORAGE_KEY);
    if (raw) return normalizeDocument(JSON.parse(raw));
  } catch {
    /* fresh document */
  }
  return createDocument();
}

export function useIllustratorState() {
  // Assigned by the file-ops stage each render; declared here so the
  // autosave effect above its definition can call the latest save.
  const saveRef = useRef<() => Promise<void>>(async () => undefined);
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
  useEffect(() => {
    let cancelled = false;
    if (canvasRef.current) {
      IllustratorRenderer.create(canvasRef.current)
        .then((renderer) => {
          if (cancelled) return;
          rendererRef.current = renderer;
          setBackend(renderer.backend);
          renderer.draw(docRef.current, viewRef.current, selectedRef.current);
        })
        .catch((error: unknown) => console.error('Illustrator renderer failed', error));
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
