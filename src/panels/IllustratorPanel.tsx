import { useMutation, useQuery } from '@tanstack/react-query';
import { cn } from 'cn';
import { useCallback, useEffect, useRef, useState } from 'react';
import { IllustratorRenderer, type ViewTransform } from '@/components/illustrator/webgpu-renderer';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import {
  createDocument,
  defaultAppearance,
  flattenSubpath,
  newId,
  nodeBounds,
  nodeSubpaths,
  translateNode,
  type Vec,
  type VectorDocument,
  type VectorNode,
} from '@/lib/illustrator/model';
import { useToolbarContributions } from '@/lib/toolbar';
import { useTRPC, useTRPCClient } from '@/lib/trpc';

type Tool = 'select' | 'pen' | 'rect' | 'ellipse' | 'line' | 'polygon' | 'text';
const TOOLS: { id: Tool; label: string; shortcut: string }[] = [
  { id: 'select', label: 'Selection', shortcut: 'V' },
  { id: 'pen', label: 'Pen', shortcut: 'P' },
  { id: 'rect', label: 'Rectangle', shortcut: 'M' },
  { id: 'ellipse', label: 'Ellipse', shortcut: 'L' },
  { id: 'line', label: 'Line', shortcut: '\\' },
  { id: 'polygon', label: 'Polygon', shortcut: 'Y' },
  { id: 'text', label: 'Type', shortcut: 'T' },
];
const SWATCHES = [
  '#1c1c1e',
  '#ffffff',
  '#e03131',
  '#f08c00',
  '#ffd43b',
  '#2f9e44',
  '#1971c2',
  '#7048e8',
  '#e64980',
  '#868e96',
];
const STORAGE_KEY = 'dockflow:illustrator:document';

function loadLocal(): VectorDocument {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as VectorDocument;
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
  const [view, setView] = useState<ViewTransform>({ scale: 0.8, offsetX: 40, offsetY: 30 });
  const [backend, setBackend] = useState<string>('…');
  const [status, setStatus] = useState('');
  const [savedId, setSavedId] = useState<number | null>(null);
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
        renderer.draw(doc, view, selectedId);
      });
    }
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
  const toCanvas = (event: React.PointerEvent): Vec => {
    const rect = (event.currentTarget as HTMLCanvasElement).getBoundingClientRect();
    return {
      x: (event.clientX - rect.left - view.offsetX) / view.scale,
      y: (event.clientY - rect.top - view.offsetY) / view.scale,
    };
  };
  const addNode = (node: VectorNode) => {
    commit({ ...doc, nodes: [...doc.nodes, node] });
    setSelectedId(node.id);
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
    if (tool === 'select') {
      const hit = hitNode(doc, point);
      setSelectedId(hit?.id ?? null);
      dragRef.current = { start: point, nodeId: hit?.id };
    } else if (tool === 'pen') {
      const pen = dragRef.current?.pen ?? [];
      pen.push(point);
      dragRef.current = { start: point, pen };
      if (event.detail === 2 && pen.length > 1) finishPen(pen);
    } else if (tool === 'text') {
      const text = window.prompt('Type text');
      if (text) void addText(text, point);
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
      appearance: { ...defaultAppearance(), fill: null },
      visible: true,
      locked: false,
    });
    dragRef.current = null;
  };
  const addText = async (text: string, point: Vec) => {
    const node: VectorNode = {
      kind: 'text',
      id: newId(),
      name: text.slice(0, 24),
      text,
      x: point.x,
      y: point.y,
      fontSize: 48,
      appearance: { ...defaultAppearance(), fill: '#1c1c1e', stroke: null },
      visible: true,
      locked: false,
    };
    addNode(node);
    try {
      const shaped = await client.illustrator.shapeText.mutate({ text });
      setDoc((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) =>
          n.id === node.id && n.kind === 'text' ? { ...n, glyphSubpaths: shaped.subpaths } : n,
        ),
      }));
      setStatus('Shaped with HarfBuzz');
    } catch {
      setStatus('Live text (sign in for HarfBuzz shaping)');
    }
  };
  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const point = toCanvas(event);
    if (drag.nodeId) {
      const dx = point.x - drag.start.x;
      const dy = point.y - drag.start.y;
      drag.start = point;
      setDoc((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) => (n.id === drag.nodeId ? translateNode(n, dx, dy) : n)),
      }));
    }
  };
  const onPointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (drag?.creating) {
      const node = shapeNode(drag.creating as 'rect', drag.start, toCanvas(event));
      if (node.kind === 'shape' && node.width > 2 && node.height > 2) addNode(node);
      dragRef.current = null;
    } else if (drag && !drag.pen) {
      dragRef.current = null;
    }
  };

  const booleanOp = async (op: 'union' | 'intersect' | 'difference' | 'xor') => {
    const closed = doc.nodes.filter((n) => nodeSubpaths(n).some((sp) => sp.closed));
    if (closed.length < 2) {
      setStatus('Select artwork: boolean needs two closed shapes');
      return;
    }
    const [a, b] = closed.slice(-2);
    const rings = (node: VectorNode) =>
      nodeSubpaths(node)
        .filter((sp) => sp.closed)
        .map((sp) => flattenSubpath(sp).map((p) => [p.x, p.y] as [number, number]));
    try {
      const result = await client.illustrator.boolean.mutate({
        op,
        subject: rings(a),
        clip: rings(b),
      });
      commit({
        ...doc,
        nodes: [
          ...doc.nodes.filter((n) => n.id !== a.id && n.id !== b.id),
          {
            kind: 'path',
            id: newId(),
            name: `${op} result`,
            subpaths: result.subpaths,
            appearance: a.appearance,
            visible: true,
            locked: false,
          },
        ],
      });
      setStatus(`${op} via Clipper2`);
    } catch {
      setStatus('Boolean needs sign-in (server Clipper2)');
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
        commit(document);
        setSavedId(null);
        setStatus(`Imported ${file.name}`);
      } catch {
        setStatus('SVG import needs sign-in');
      }
    };
    input.click();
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

  useToolbarContributions('illustrator', {
    menus: {
      panel: {
        label: 'Illustrator',
        items: [
          { id: 'illustrator.save', label: 'Save', shortcut: 'mod+s', onSelect: () => void save() },
          { id: 'illustrator.import-svg', label: 'Import SVG…', onSelect: importSvgFile },
          {
            id: 'illustrator.export-svg',
            label: 'Export SVG',
            onSelect: () => void exportSvgFile(),
          },
          { id: 'illustrator.undo', label: 'Undo', shortcut: 'mod+z', onSelect: undo },
          { id: 'illustrator.redo', label: 'Redo', shortcut: 'mod+shift+z', onSelect: redo },
          {
            id: 'illustrator.pathfinder',
            label: 'Pathfinder',
            submenu: (['union', 'intersect', 'difference', 'xor'] as const).map((op) => ({
              id: `illustrator.boolean-${op}`,
              label: op[0].toUpperCase() + op.slice(1),
              onSelect: () => void booleanOp(op),
            })),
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
    <div className="flex h-full min-h-0">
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
        <div className="mt-2 grid grid-cols-2 gap-1">
          {SWATCHES.map((colour) => (
            <Tip key={colour} content={`Fill ${colour}`}>
              <button
                type="button"
                aria-label={`Fill ${colour}`}
                className="h-5 w-5 rounded-sm border"
                style={{ background: colour }}
                onClick={() => {
                  if (!selected) return;
                  commit({
                    ...doc,
                    nodes: doc.nodes.map((n) =>
                      n.id === selected.id
                        ? { ...n, appearance: { ...n.appearance, fill: colour } }
                        : n,
                    ),
                  });
                }}
              />
            </Tip>
          ))}
        </div>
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
      <div className="flex w-52 shrink-0 flex-col border-l">
        <div className="border-b px-3 py-2 text-sm font-medium">Layers</div>
        <div className="min-h-0 flex-1 overflow-auto p-1">
          {[...doc.nodes].reverse().map((node) => (
            <button
              key={node.id}
              type="button"
              className={cn(
                'flex w-full items-center justify-between rounded px-2 py-1 text-left text-sm',
                node.id === selectedId && 'bg-accent',
              )}
              onClick={() => setSelectedId(node.id)}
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
        <div className="border-t p-2 text-xs text-muted-foreground">
          {selected ? `${selected.name} · ${selected.kind}` : 'Nothing selected'} · {backend}
          {status && <div>{status}</div>}
        </div>
      </div>
    </div>
  );
}
