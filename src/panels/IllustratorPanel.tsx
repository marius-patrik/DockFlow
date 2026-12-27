import { useMutation, useQuery } from '@tanstack/react-query';
import { cn } from 'cn';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppearanceStack,
  GraphicStylesPanel,
  SwatchesPanel,
} from '@/components/illustrator/AppearancePanel';
import { BrushesPanel } from '@/components/illustrator/BrushesPanel';
import { DataPanel } from '@/components/illustrator/DataPanel';
import { EffectsPanel, type WarpBrushOptions } from '@/components/illustrator/EffectsPanel';
import { ExportPanel } from '@/components/illustrator/ExportPanel';
import {
  buildEffectMenuItem,
  buildEnvelopeBlendRepeatMenuItems,
} from '@/components/illustrator/effects-menus';
import { FilePanel } from '@/components/illustrator/FilePanel';
import { PrepressPanel } from '@/components/illustrator/PrepressPanel';
import { SelectionPanel } from '@/components/illustrator/SelectionPanel';
import { ShapesPanel } from '@/components/illustrator/ShapesPanel';
import { StructurePanel } from '@/components/illustrator/StructurePanel';
import { SymbolsPanel } from '@/components/illustrator/SymbolsPanel';
import { TransparencyPanel } from '@/components/illustrator/TransparencyPanel';
import { TypePanel } from '@/components/illustrator/TypePanel';
import { useVectorOps } from '@/components/illustrator/use-vector-ops';
import { type IsolationState, useVectorSlice5 } from '@/components/illustrator/use-vector-slice5';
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
import { defaultBlend, makeBlend } from '@/lib/illustrator/containers';
import { defaultEffect } from '@/lib/illustrator/effect-catalog';
import { applyEffectToSelection } from '@/lib/illustrator/effects';
import { expandAppearance } from '@/lib/illustrator/evaluate';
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
import { makeClippingMask, makeOpacityMask, releaseClippingMask } from '@/lib/illustrator/masks';
import {
  type Appearance,
  createDocument,
  defaultAppearance,
  fillItem,
  newId,
  nodeBounds,
  nodeSubpaths,
  normalizeDocument,
  solidPaint,
  strokeItem,
  translateNode,
  type Vec,
  type VectorDocument,
  type VectorNode,
} from '@/lib/illustrator/model';
import {
  fitAnchors,
  recogniseShape,
  scissorsCut,
  simplifyPolyline,
  transformNode,
  translateMatrix,
} from '@/lib/illustrator/path-ops';
import { perspectiveGridLines } from '@/lib/illustrator/perspective';
import {
  type ClipboardPayload,
  copyNodes,
  cutNodes,
  deleteNodes,
  flattenNodes,
  groupSelectionAscend,
  lassoSelect,
  magicWand,
  marqueeSelect,
  pasteClipboard,
  selectAll,
} from '@/lib/illustrator/selection';
import {
  applyTransformSpec,
  type TransformSpec,
  zoomToSelection,
} from '@/lib/illustrator/selection-transform';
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
import {
  arrowAdjustShape,
  constrainAngle,
  createShapeNode,
  dragShapeBounds,
  tildeDuplicateOffsets,
  type PrimitiveKind,
  type ShapeSpec,
} from '@/lib/illustrator/shapes';
import { applySymbolismTool, type SymbolismTool } from '@/lib/illustrator/symbols';
import { applyWarpBrushToSelection, type WarpBrushTool } from '@/lib/illustrator/warp-brush';
import { useToolbarContributions } from '@/lib/toolbar';
import { useTRPC, useTRPCClient } from '@/lib/trpc';

type Tool =
  | 'select'
  | 'direct'
  | 'group-select'
  | 'magic-wand'
  | 'lasso'
  | 'pen'
  | 'pencil'
  | 'curvature'
  | 'shaper'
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
  | 'eyedropper'
  | 'artboard';
const TOOLS: { id: Tool; label: string; shortcut: string }[] = [
  { id: 'select', label: 'Selection', shortcut: 'V' },
  { id: 'direct', label: 'Direct Selection', shortcut: 'A' },
  { id: 'group-select', label: 'Group Selection', shortcut: '' },
  { id: 'magic-wand', label: 'Magic Wand', shortcut: 'Y' },
  { id: 'lasso', label: 'Lasso', shortcut: 'Q' },
  { id: 'pen', label: 'Pen', shortcut: 'P' },
  { id: 'pencil', label: 'Pencil', shortcut: 'N' },
  { id: 'curvature', label: 'Curvature', shortcut: 'Shift+`' },
  { id: 'shaper', label: 'Shaper', shortcut: 'Shift+N' },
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
  { id: 'eyedropper', label: 'Eyedropper', shortcut: 'I' },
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
    | 'select'
    | 'shapes'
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
  const blendFirstRef = useRef<string | null>(null);
  const docRef = useRef(doc);
  docRef.current = doc;
  const viewRef = useRef(view);
  viewRef.current = view;
  const selectedRef = useRef(selectedId);
  selectedRef.current = selectedId;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<IllustratorRenderer | null>(null);
  const dragRef = useRef<{
    start: Vec;
    nodeId?: string;
    creating?: string;
    pen?: Vec[];
    pressures?: number[];
    widthPoint?: { nodeId: string; position: number };
    startDoc?: VectorDocument;
    puppetPin?: number;
    shapeSpec?: ShapeSpec;
    tilde?: boolean;
    space?: boolean;
    lastPoint?: Vec;
  } | null>(null);
  const undoRef = useRef<VectorDocument[]>([]);
  const redoRef = useRef<VectorDocument[]>([]);

  const listQuery = useQuery({ ...trpc.illustrator.list.queryOptions(), retry: false });
  const createMutation = useMutation(trpc.illustrator.create.mutationOptions());
  const updateMutation = useMutation(trpc.illustrator.update.mutationOptions());

  const commit = useCallback((next: VectorDocument) => {
    if (sessionRef.current.readOnly) {
      setStatus('Read-only document: Save As to edit a copy');
      return;
    }
    setSessionFlags((flags) => ({ ...flags, dirty: true }));
    setDoc((prev) => {
      undoRef.current.push(prev);
      if (undoRef.current.length > 100) undoRef.current.shift();
      redoRef.current = [];
      return next;
    });
  }, []);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(doc));
  }, [doc]);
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
  };
  const selectMany = (ids: string[]) => {
    setPreviousIds(selectedIds);
    setSelectedIds(ids);
    setSelectedId(ids[ids.length - 1] ?? null);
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
    return {
      x: (event.clientX - rect.left - view.offsetX) / view.scale,
      y: (event.clientY - rect.top - view.offsetY) / view.scale,
    };
  };
  const point0 = toCanvas;
  const addNode = (node: VectorNode) => {
    commit({
      ...doc,
      nodes: [...doc.nodes, { ...node, layerId: node.layerId ?? doc.activeLayerId }],
    });
    selectOnly(node.id);
  };
  const TOOL_KIND: Partial<Record<Tool, PrimitiveKind>> = {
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
    const kind = TOOL_KIND[creating as Tool] ?? 'rectangle';
    const constrainedEnd = kind === 'line' && event.shiftKey ? constrainAngle(start, end) : end;
    const bounds = dragShapeBounds(start, constrainedEnd, {
      fromCentre: event.altKey,
      constrain: event.shiftKey && kind !== 'line',
    });
    return createShapeNode(
      {
        kind,
        sides: kind === 'star' ? 5 : 6,
        cornerRadius: kind === 'rounded-rectangle' ? 16 : undefined,
        ...spec,
        ...bounds,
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
    if (tool === 'artboard') {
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
        dragRef.current = { start: point, creating: 'artboard-new' };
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
      const hit = hitNode(doc, point);
      const pieces = hit ? scissorsCut(hit, point) : null;
      if (hit && pieces) {
        commit({
          ...doc,
          nodes: [...doc.nodes.filter((n) => n.id !== hit.id), ...pieces],
        });
        selectOnly(pieces[0].id);
        setStatus('Cut with scissors');
      }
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
    } else if (tool === 'pencil' || tool === 'shaper') {
      dragRef.current = { start: point, pen: [point] };
    } else if (tool === 'curvature') {
      const pen = dragRef.current?.pen ?? [];
      pen.push(point);
      dragRef.current = { start: point, pen };
      if (event.detail === 2 && pen.length > 2) finishCurvature(pen);
    } else if (tool === 'magic-wand') {
      const hit = hitNode(doc, point);
      if (hit) {
        const ids = magicWand(doc, hit.id);
        selectMany(ids);
        setStatus(`Magic Wand: ${ids.length} selected`);
      }
    } else if (tool === 'direct') {
      const hit = hitNode(doc, point);
      selectOnly(hit?.id ?? null);
      if (hit)
        setStatus(
          hit.kind === 'path'
            ? `Direct Selection: ${hit.subpaths.reduce((n, sp) => n + sp.anchors.length, 0)} anchors`
            : `Direct Selection: ${hit.name}`,
        );
      dragRef.current = { start: point, nodeId: hit?.id };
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
        dragRef.current = { start: point, nodeId: hit.id };
      } else if (hit && event.altKey) {
        const ids = selectedIds.includes(hit.id) ? selectedIds : [hit.id];
        const pasted = pasteClipboard(doc, copyNodes(doc, ids), 'in-place');
        commit(pasted.document);
        selectMany(pasted.nodeIds);
        dragRef.current = { start: point, nodeId: pasted.nodeIds[0] };
        setStatus('Alt-drag copy');
      } else if (hit) {
        selectOnly(hit.id);
        dragRef.current = { start: point, nodeId: hit.id };
      } else {
        dragRef.current = { start: point, creating: 'marquee' };
      }
    } else if (tool === 'pen') {
      const pen = dragRef.current?.pen ?? [];
      pen.push(point);
      dragRef.current = { start: point, pen };
      if (event.detail === 2 && pen.length > 1) finishPen(pen);
    } else if (tool === 'type-path') {
      const hit = hitNode(doc, point);
      const text = hit ? window.prompt('Type on path text') : null;
      if (hit && text) void addTextOnPath(text, hit);
      else if (!hit) setStatus('Type on a Path: click a path or shape');
    } else if (tool === 'type-vertical') {
      const text = window.prompt('Vertical type text');
      if (text) void addText(text, point, { mode: 'vertical' });
    } else if (tool === 'text') {
      dragRef.current = { start: point, creating: 'text-area' };
    } else {
      dragRef.current = {
        start: point,
        creating: tool,
        shapeSpec: {
          kind: TOOL_KIND[tool] ?? 'rectangle',
          sides: tool === 'star' ? 5 : 6,
          cornerRadius: 16,
        },
        lastPoint: point,
      };
    }
  };
  const finishPen = (pen: Vec[]) => {
    addNode({
      kind: 'path',
      id: newId(),
      name: 'Path',
      subpaths: [{ closed: false, anchors: pen.map((point) => ({ point })) }],
      appearance: { items: [strokeItem(solidPaint('#1c1c1e'))], opacity: 1 },
      visible: true,
      locked: false,
    });
    dragRef.current = null;
  };

  const finishCurvature = (points: Vec[]) => {
    addNode({
      kind: 'path',
      id: newId(),
      name: 'Curvature path',
      subpaths: [{ closed: false, anchors: fitAnchors(points, false) }],
      appearance: { items: [strokeItem(solidPaint('#1c1c1e'))], opacity: 1 },
      visible: true,
      locked: false,
    });
    dragRef.current = null;
  };
  const finishFreehand = (points: Vec[], kind: 'pencil' | 'shaper') => {
    const close =
      points.length > 3 &&
      Math.hypot(
        points[0].x - points[points.length - 1].x,
        points[0].y - points[points.length - 1].y,
      ) <
        12 / view.scale;
    if (kind === 'shaper' && close) {
      const recognised = recogniseShape(points);
      const xs = points.map((pt) => pt.x);
      const ys = points.map((pt) => pt.y);
      addNode({
        kind: 'shape',
        id: newId(),
        name: recognised.shape,
        shape: recognised.shape,
        x: Math.min(...xs),
        y: Math.min(...ys),
        width: Math.max(...xs) - Math.min(...xs),
        height: Math.max(...ys) - Math.min(...ys),
        sides: recognised.sides || 6,
        appearance: defaultAppearance(),
        visible: true,
        locked: false,
      });
      setStatus(`Shaper recognised ${recognised.shape}`);
      return;
    }
    const simplified = simplifyPolyline(points, 1.5 / view.scale);
    addNode({
      kind: 'path',
      id: newId(),
      name: 'Pencil path',
      subpaths: [{ closed: close, anchors: fitAnchors(simplified, close) }],
      appearance: close
        ? defaultAppearance()
        : { items: [strokeItem(solidPaint('#1c1c1e'))], opacity: 1 },
      visible: true,
      locked: false,
    });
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
    opts: { mode?: 'point' | 'area' | 'vertical'; width?: number; height?: number } = {},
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
    if (!drag) return;
    const point = toCanvas(event);
    if (drag.creating && drag.space && drag.lastPoint) {
      drag.start = {
        x: drag.start.x + point.x - drag.lastPoint.x,
        y: drag.start.y + point.y - drag.lastPoint.y,
      };
    }
    drag.lastPoint = point;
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
      (tool === 'pencil' || tool === 'shaper' || tool === 'paintbrush' || tool === 'lasso') &&
      drag.pen
    ) {
      drag.pen.push(point);
      drag.pressures?.push(event.pressure || 0.5);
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
    if (drag?.startDoc && (tool === 'warp' || tool === 'reshape' || tool === 'puppet')) {
      undoRef.current.push(drag.startDoc);
      if (undoRef.current.length > 100) undoRef.current.shift();
      redoRef.current = [];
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
    if ((tool === 'pencil' || tool === 'shaper') && drag?.pen && drag.pen.length > 2) {
      finishFreehand(drag.pen, tool);
      dragRef.current = null;
      return;
    }
    if (tool === 'artboard' && drag?.creating === 'artboard-new') {
      const end = toCanvas(event);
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
      if (drag.startDoc) {
        undoRef.current.push(drag.startDoc);
        redoRef.current = [];
      }
      dragRef.current = null;
    } else if (drag?.creating === 'text-area') {
      const end = toCanvas(event);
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
      const end = toCanvas(event);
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
    name?: string,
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
      redoRef.current.push(doc);
      setDoc(prev);
    }
  };
  const redo = () => {
    const next = redoRef.current.pop();
    if (next) {
      undoRef.current.push(doc);
      setDoc(next);
    }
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
        if (event.key === 'Escape' && isolation) {
          exitIsolation();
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
        if ((event.key === 'Delete' || event.key === 'Backspace') && selectedIds.length) {
          event.preventDefault();
          commit(deleteNodes(doc, selectedIds));
          selectMany([]);
          return;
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
        if (key.startsWith('arrow') && selection.length) {
          event.preventDefault();
          const step = event.shiftKey ? 10 : 1;
          const dx = key === 'arrowleft' ? -step : key === 'arrowright' ? step : 0;
          const dy = key === 'arrowup' ? -step : key === 'arrowdown' ? step : 0;
          const ids = new Set(selection.map((n) => n.id));
          commit({
            ...doc,
            nodes: doc.nodes.map((n) =>
              ids.has(n.id) ? transformNode(n, translateMatrix(dx, dy)) : n,
            ),
          });
          return;
        }
        if (key === 'w' && !event.shiftKey) setTool('blend');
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
        else if (key === 'c') setTool('scissors');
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
        className="flex w-12 shrink-0 flex-col items-center gap-1 border-r p-1"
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
        <div className="relative flex min-h-0 min-w-0 flex-1">
          <canvas
            ref={canvasRef}
            className="min-h-0 min-w-0 flex-1 touch-none"
            aria-label="Artwork canvas"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onWheel={(event) => {
              const factor = event.deltaY < 0 ? 1.1 : 0.9;
              setView((v) => ({ ...v, scale: Math.min(64, Math.max(0.05, v.scale * factor)) }));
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
                {doc.perspective.visible &&
                  perspectiveGridLines(doc.perspective, doc.artboards[0]).map((line, i) => (
                    <line
                      key={i}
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
                {doc.guides.map((guide) =>
                  guide.orientation === 'horizontal' ? (
                    <line
                      key={guide.id}
                      x1={0}
                      x2="100%"
                      y1={guide.position * view.scale + view.offsetY}
                      y2={guide.position * view.scale + view.offsetY}
                      stroke={doc.viewPrefs.guideColor}
                      strokeWidth={1}
                    />
                  ) : (
                    <line
                      key={guide.id}
                      y1={0}
                      y2="100%"
                      x1={guide.position * view.scale + view.offsetX}
                      x2={guide.position * view.scale + view.offsetX}
                      stroke={doc.viewPrefs.guideColor}
                      strokeWidth={1}
                    />
                  ),
                )}
              </svg>
            }
          </div>
        </div>
      </div>
      <div className="flex w-72 shrink-0 flex-col border-l">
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
              ['select', 'Select'],
              ['shapes', 'Shapes'],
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
                <AppearanceStack doc={doc} node={selected} onAppearance={applyAppearance} />
              ) : (
                <p className="p-3 text-sm text-muted-foreground">
                  Select artwork to edit its appearance stack.
                </p>
              ))}
            {sidebarTab === 'swatches' && (
              <SwatchesPanel
                doc={doc}
                node={selected}
                onDoc={commit}
                onAppearance={applyAppearance}
                onStatus={setStatus}
              />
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
              <PrepressPanel doc={doc} onDoc={commit} onStatus={setStatus} />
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
            {sidebarTab === 'select' && (
              <SelectionPanel
                doc={doc}
                selection={selection}
                selectedIds={selectedIds}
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
