import { useMutation, useQuery } from '@tanstack/react-query';
import { cn } from 'cn';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppearanceStack,
  GraphicStylesPanel,
  SwatchesPanel,
} from '@/components/illustrator/AppearancePanel';
import { TypePanel } from '@/components/illustrator/TypePanel';
import { useVectorOps } from '@/components/illustrator/use-vector-ops';
import { buildVectorMenuItems } from '@/components/illustrator/vector-menus';
import { IllustratorRenderer, type ViewTransform } from '@/components/illustrator/webgpu-renderer';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import {
  cloneAppearance,
  paintBaseColor,
  proxyPaint,
  setProxyPaint,
} from '@/lib/illustrator/appearance';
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
  type Matrix,
  recogniseShape,
  scissorsCut,
  simplifyPolyline,
  transformNode,
  translateMatrix,
} from '@/lib/illustrator/path-ops';
import { useToolbarContributions } from '@/lib/toolbar';
import { useTRPC, useTRPCClient } from '@/lib/trpc';

type Tool =
  | 'select'
  | 'pen'
  | 'pencil'
  | 'curvature'
  | 'shaper'
  | 'scissors'
  | 'rect'
  | 'ellipse'
  | 'line'
  | 'polygon'
  | 'text'
  | 'type-path'
  | 'type-vertical'
  | 'eyedropper';
const TOOLS: { id: Tool; label: string; shortcut: string }[] = [
  { id: 'select', label: 'Selection', shortcut: 'V' },
  { id: 'pen', label: 'Pen', shortcut: 'P' },
  { id: 'pencil', label: 'Pencil', shortcut: 'N' },
  { id: 'curvature', label: 'Curvature', shortcut: 'Shift+`' },
  { id: 'shaper', label: 'Shaper', shortcut: 'Shift+N' },
  { id: 'scissors', label: 'Scissors', shortcut: 'C' },
  { id: 'rect', label: 'Rectangle', shortcut: 'M' },
  { id: 'ellipse', label: 'Ellipse', shortcut: 'L' },
  { id: 'line', label: 'Line', shortcut: '\\' },
  { id: 'polygon', label: 'Polygon', shortcut: 'Y' },
  { id: 'text', label: 'Type', shortcut: 'T' },
  { id: 'type-path', label: 'Type on a Path', shortcut: 'Shift+T' },
  { id: 'type-vertical', label: 'Vertical Type', shortcut: 'Alt+T' },
  { id: 'eyedropper', label: 'Eyedropper', shortcut: 'I' },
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
  const [sidebarTab, setSidebarTab] = useState<
    'layers' | 'appearance' | 'swatches' | 'styles' | 'type'
  >('appearance');
  const docRef = useRef(doc);
  docRef.current = doc;
  const viewRef = useRef(view);
  viewRef.current = view;
  const selectedRef = useRef(selectedId);
  selectedRef.current = selectedId;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<IllustratorRenderer | null>(null);
  const dragRef = useRef<{ start: Vec; nodeId?: string; creating?: string; pen?: Vec[] } | null>(
    null,
  );
  const undoRef = useRef<VectorDocument[]>([]);
  const redoRef = useRef<VectorDocument[]>([]);

  const listQuery = useQuery({ ...trpc.illustrator.list.queryOptions(), retry: false });
  const createMutation = useMutation(trpc.illustrator.create.mutationOptions());
  const updateMutation = useMutation(trpc.illustrator.update.mutationOptions());

  const commit = useCallback((next: VectorDocument) => {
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
    setSelectedId(id);
    setSelectedIds(id ? [id] : []);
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
  const addNode = (node: VectorNode) => {
    commit({ ...doc, nodes: [...doc.nodes, node] });
    selectOnly(node.id);
  };
  const shapeNode = (
    shape: 'rect' | 'ellipse' | 'line' | 'polygon',
    start: Vec,
    end: Vec,
  ): VectorNode => ({
    kind: 'shape',
    id: newId(),
    name: shape,
    shape,
    x: Math.min(start.x, end.x),
    y: Math.min(start.y, end.y),
    width: Math.abs(end.x - start.x),
    height: Math.abs(end.y - start.y),
    sides: 6,
    appearance: defaultAppearance(),
    visible: true,
    locked: false,
  });

  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const point = toCanvas(event);
    (event.currentTarget as HTMLCanvasElement).setPointerCapture(event.pointerId);
    if (tool === 'eyedropper') {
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
    } else if (tool === 'pencil' || tool === 'shaper') {
      dragRef.current = { start: point, pen: [point] };
    } else if (tool === 'curvature') {
      const pen = dragRef.current?.pen ?? [];
      pen.push(point);
      dragRef.current = { start: point, pen };
      if (event.detail === 2 && pen.length > 2) finishCurvature(pen);
    } else if (tool === 'select') {
      const hit = hitNode(doc, point);
      if (event.shiftKey && hit) {
        setSelectedIds((ids) =>
          ids.includes(hit.id) ? ids.filter((id) => id !== hit.id) : [...ids, hit.id],
        );
        setSelectedId(hit.id);
      } else {
        selectOnly(hit?.id ?? null);
      }
      dragRef.current = { start: point, nodeId: hit?.id };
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
      dragRef.current = { start: point, creating: tool };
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
    if ((tool === 'pencil' || tool === 'shaper') && drag.pen) {
      drag.pen.push(point);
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
    if ((tool === 'pencil' || tool === 'shaper') && drag?.pen && drag.pen.length > 2) {
      finishFreehand(drag.pen, tool);
      dragRef.current = null;
      return;
    }
    if (drag?.creating === 'text-area') {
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
      const node = shapeNode(drag.creating as 'rect', drag.start, toCanvas(event));
      if (node.kind === 'shape' && node.width > 2 && node.height > 2) addNode(node);
      dragRef.current = null;
    } else if (drag && !drag.pen) {
      dragRef.current = null;
    }
  };

  const save = async () => {
    try {
      if (savedId) {
        await updateMutation.mutateAsync({ id: savedId, name: doc.name, document: doc as never });
      } else {
        const row = await createMutation.mutateAsync({ name: doc.name, document: doc as never });
        setSavedId(row.id);
      }
      setStatus('Saved to account');
      void listQuery.refetch();
    } catch {
      setStatus('Saved locally (sign in for account save)');
    }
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
      onKeyDown={(event) => {
        const target = event.target as HTMLElement;
        if (
          target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT'
        )
          return;
        if (event.metaKey || event.ctrlKey) return;
        const key = event.key.toLowerCase();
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
        if (key === 't') setTool(event.shiftKey ? 'type-path' : 'text');
        else if (key === 'v') setTool('select');
        else if (key === 'p') setTool('pen');
        else if (key === 'n') setTool(event.shiftKey ? 'shaper' : 'pencil');
        else if (key === 'c') setTool('scissors');
        if (!selected) return;
        if (key === 'x') swapFillStroke();
        else if (key === 'd') applyAppearance(defaultAppearance());
        else if (key === '/')
          applyAppearance(setProxyPaint(selected.appearance, 'fill', { type: 'none' }));
        else if (key === 'i') setTool('eyedropper');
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
      <canvas
        ref={canvasRef}
        className="min-w-0 flex-1 touch-none"
        aria-label="Artwork canvas"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onWheel={(event) => {
          const factor = event.deltaY < 0 ? 1.1 : 0.9;
          setView((v) => ({ ...v, scale: Math.min(16, Math.max(0.05, v.scale * factor)) }));
        }}
      />
      <div className="flex w-72 shrink-0 flex-col border-l">
        <div className="flex border-b">
          {(
            [
              ['layers', 'Layers'],
              ['appearance', 'Appearance'],
              ['swatches', 'Swatches'],
              ['styles', 'Styles'],
              ['type', 'Type'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={sidebarTab === id}
              className={cn(
                'flex-1 px-1 py-2 text-xs font-medium',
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
          <div className="min-h-0 flex-1 overflow-auto p-1">
            {[...doc.nodes].reverse().map((node) => (
              <button
                key={node.id}
                type="button"
                className={cn(
                  'flex w-full items-center justify-between rounded px-2 py-1 text-left text-sm',
                  selectedIds.includes(node.id) && 'bg-accent',
                )}
                onClick={(event) => {
                  if (event.shiftKey) {
                    setSelectedIds((ids) =>
                      ids.includes(node.id)
                        ? ids.filter((id) => id !== node.id)
                        : [...ids, node.id],
                    );
                    setSelectedId(node.id);
                  } else selectOnly(node.id);
                }}
              >
                <span className="truncate">{node.name}</span>
                <span className="text-xs text-muted-foreground">{node.kind}</span>
              </button>
            ))}
            {doc.nodes.length === 0 && (
              <p className="p-2 text-sm text-muted-foreground">
                Draw with the shape or pen tools, or import an SVG.
              </p>
            )}
          </div>
        )}
        <div className="border-t p-2 text-xs text-muted-foreground">
          {selected ? `${selected.name} · ${selected.kind}` : 'Nothing selected'} · {backend}
          {status && <div>{status}</div>}
        </div>
      </div>
    </div>
  );
}
