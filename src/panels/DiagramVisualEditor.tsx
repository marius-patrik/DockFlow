import '@xyflow/react/dist/style.css';
import {
  Background,
  BackgroundVariant,
  BaseEdge,
  ConnectionMode,
  Controls,
  type Edge,
  EdgeLabelRenderer,
  type EdgeProps,
  getBezierPath,
  getSmoothStepPath,
  getStraightPath,
  Handle,
  MarkerType,
  MiniMap,
  type Node,
  type NodeProps,
  NodeResizer,
  Position,
  ReactFlow,
  ReactFlowProvider,
  reconnectEdge,
  useEdgesState,
  useNodesState,
  useReactFlow,
} from '@xyflow/react';
import { cn } from 'cn';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignStartVertical,
  Code2,
  Columns3,
  CopyPlus,
  Grid3x3,
  Group,
  Magnet,
  Map as MapIcon,
  Rows3,
  Trash2,
  Ungroup,
  WandSparkles,
} from 'lucide-react';
import {
  createContext,
  type DragEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Copy, Redo, Undo, X } from '@/components/AnimatedIcon';
import { ColorPicker } from '@/components/ColorPicker';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { toast } from '@/components/ui/toast';
import { readClipboardText, writeClipboardText } from '@/lib/clipboard';
import { useContextActions } from '@/lib/context-target';
import {
  type ArrowKind,
  type DiagramEdge,
  type DiagramNode,
  type Direction,
  defaultNodeSize,
  type EdgeLine,
  type EdgeRouting,
  layoutModel,
  newNodeId,
  PALETTE_SHAPES,
  type ShapeKind,
  type VisualModel,
} from '@/lib/diagram-model';
import { useToolbarContributions } from '@/lib/toolbar';
import { useToolbarFocus } from '@/lib/toolbar-focus';

/**
 * Interactive-first Diagram editor (React Flow), lazy-loaded by FlowPanel so
 * neither React Flow nor its CSS is on the panel-open path.
 *
 * Sync contract: FlowPanel owns the persisted Mermaid code. This editor is
 * seeded with the parsed visual model and only calls `onModelChange` after a
 * real user edit (never on mount), so opening a diagram visually cannot
 * rewrite its code. FlowPanel regenerates Mermaid from the model on change.
 */

interface NodeData extends Record<string, unknown> {
  label: string;
  shape: ShapeKind;
  fill?: string;
  stroke?: string;
  textColor?: string;
  fontSize?: number;
}

interface EdgeData extends Record<string, unknown> {
  label?: string;
  line: EdgeLine;
  arrow: ArrowKind;
  routing: EdgeRouting;
  stroke?: string;
  strokeWidth?: number;
}

type DNode = Node<NodeData, 'diagram'>;
type DEdge = Edge<EdgeData, 'diagram'>;

const SIDES = [
  { id: 'top', position: Position.Top },
  { id: 'right', position: Position.Right },
  { id: 'bottom', position: Position.Bottom },
  { id: 'left', position: Position.Left },
] as const;

function marker(arrow: ArrowKind, stroke?: string) {
  if (arrow === 'none') return undefined;
  return { type: MarkerType.ArrowClosed, color: stroke ?? 'var(--muted-foreground)' };
}

function dashArray(line: EdgeLine): string | undefined {
  if (line === 'dashed') return '8 5';
  if (line === 'dotted') return '2 5';
  return undefined;
}

function toRfNodes(model: VisualModel, selectedIds = new Set<string>()): DNode[] {
  const depth = (node: DiagramNode): number => {
    let value = 0;
    let current: DiagramNode | undefined = node;
    while (current?.parentId) {
      value += 1;
      current = model.nodes.find((candidate) => candidate.id === current?.parentId);
    }
    return value;
  };
  // React Flow requires parents before children.
  return [...model.nodes]
    .sort((a, b) => depth(a) - depth(b))
    .map((node) => ({
      id: node.id,
      type: 'diagram' as const,
      position: { x: node.x, y: node.y },
      width: node.width,
      height: node.height,
      parentId: node.parentId,
      selected: selectedIds.has(node.id),
      data: {
        label: node.label,
        shape: node.shape,
        fill: node.fill,
        stroke: node.stroke,
        textColor: node.textColor,
        fontSize: node.fontSize,
      },
    }));
}

function toRfEdges(model: VisualModel, selectedIds = new Set<string>()): DEdge[] {
  return model.edges.map((edge) => ({
    id: edge.id,
    type: 'diagram' as const,
    source: edge.source,
    target: edge.target,
    sourceHandle: edge.sourceHandle ?? null,
    targetHandle: edge.targetHandle ?? null,
    selected: selectedIds.has(edge.id),
    reconnectable: true,
    interactionWidth: 24,
    markerStart: edge.arrow === 'both' ? marker('arrow', edge.stroke) : undefined,
    markerEnd: marker(edge.arrow, edge.stroke),
    style: {
      stroke: edge.stroke ?? 'var(--muted-foreground)',
      strokeWidth: edge.strokeWidth ?? 1.5,
      strokeDasharray: dashArray(edge.line),
    },
    data: {
      label: edge.label,
      line: edge.line,
      arrow: edge.arrow,
      routing: edge.routing,
      stroke: edge.stroke,
      strokeWidth: edge.strokeWidth,
    },
  }));
}

function fromRf(
  nodes: DNode[],
  edges: DEdge[],
  direction: Direction,
  extraLines: string[],
): VisualModel {
  return {
    direction,
    extraLines,
    nodes: nodes.map((node) => ({
      id: node.id,
      label: node.data.label,
      shape: node.data.shape,
      x: node.position.x,
      y: node.position.y,
      width: node.width ?? node.measured?.width ?? 140,
      height: node.height ?? node.measured?.height ?? 52,
      parentId: node.parentId,
      fill: node.data.fill,
      stroke: node.data.stroke,
      textColor: node.data.textColor,
      fontSize: node.data.fontSize,
    })),
    edges: edges.map((edge) => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      label: edge.data?.label,
      line: edge.data?.line ?? 'solid',
      arrow: edge.data?.arrow ?? 'arrow',
      routing: edge.data?.routing ?? 'bezier',
      stroke: edge.data?.stroke,
      strokeWidth: edge.data?.strokeWidth,
      sourceHandle: edge.sourceHandle ?? undefined,
      targetHandle: edge.targetHandle ?? undefined,
    })),
  };
}

interface EditorContextValue {
  editingNodeId: string | null;
  editingEdgeId: string | null;
  setEditingNodeId: (id: string | null) => void;
  setEditingEdgeId: (id: string | null) => void;
  commitNodeLabel: (id: string, label: string) => void;
  commitEdgeLabel: (id: string, label: string) => void;
}

const EditorContext = createContext<EditorContextValue>({
  editingNodeId: null,
  editingEdgeId: null,
  setEditingNodeId: () => {},
  setEditingEdgeId: () => {},
  commitNodeLabel: () => {},
  commitEdgeLabel: () => {},
});

function ShapeSvg({
  shape,
  fill,
  stroke,
  strokeWidth,
}: {
  shape: ShapeKind;
  fill: string;
  stroke: string;
  strokeWidth: number;
}) {
  const common = {
    fill,
    stroke,
    strokeWidth,
    vectorEffect: 'non-scaling-stroke' as const,
  };
  if (shape === 'actor') {
    return (
      <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden="true">
        <circle cx="50" cy="18" r="13" {...common} />
        <path
          d="M50 31 V62 M22 42 H78 M50 62 L30 92 M50 62 L70 92"
          fill="none"
          stroke={stroke}
          strokeWidth={strokeWidth + 1}
          strokeLinecap="round"
        />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="absolute inset-0 h-full w-full"
      aria-hidden="true"
    >
      {shape === 'rect' || shape === 'group' ? (
        <rect x="1" y="1" width="98" height="98" rx="3" {...common} />
      ) : shape === 'rounded' ? (
        <rect x="1" y="1" width="98" height="98" rx="18" {...common} />
      ) : shape === 'stadium' ? (
        <rect x="1" y="1" width="98" height="98" rx="49" {...common} />
      ) : shape === 'subroutine' ? (
        <>
          <rect x="1" y="1" width="98" height="98" rx="3" {...common} />
          <path d="M12 1 V99 M88 1 V99" fill="none" stroke={stroke} strokeWidth={strokeWidth} />
        </>
      ) : shape === 'database' ? (
        <path
          d="M1 14 C1 4 99 4 99 14 V86 C99 96 1 96 1 86 Z M1 14 C1 24 99 24 99 14"
          {...common}
        />
      ) : shape === 'circle' ? (
        <ellipse cx="50" cy="50" rx="49" ry="49" {...common} />
      ) : shape === 'diamond' ? (
        <polygon points="50,1 99,50 50,99 1,50" {...common} />
      ) : shape === 'hexagon' ? (
        <polygon points="24,1 76,1 99,50 76,99 24,99 1,50" {...common} />
      ) : shape === 'parallelogram' ? (
        <polygon points="18,1 99,1 82,99 1,99" {...common} />
      ) : shape === 'parallelogram-alt' ? (
        <polygon points="1,1 82,1 99,99 18,99" {...common} />
      ) : shape === 'trapezoid' ? (
        <polygon points="18,1 82,1 99,99 1,99" {...common} />
      ) : shape === 'trapezoid-alt' ? (
        <polygon points="1,1 99,1 82,99 18,99" {...common} />
      ) : shape === 'note' ? (
        <>
          <polygon points="1,1 78,1 99,22 99,99 1,99" {...common} />
          <path d="M78 1 V22 H99" fill="none" stroke={stroke} strokeWidth={strokeWidth} />
        </>
      ) : (
        <polygon points="1,1 99,1 82,50 99,99 1,99" {...common} />
      )}
    </svg>
  );
}

function DiagramNodeView({ id, data, selected }: NodeProps<DNode>) {
  const editor = useContext(EditorContext);
  const editing = editor.editingNodeId === id;
  const [draft, setDraft] = useState(data.label);
  useEffect(() => {
    if (editing) setDraft(data.label);
  }, [editing, data.label]);

  const isGroup = data.shape === 'group';
  const fill =
    data.fill ?? (isGroup ? 'color-mix(in oklch, var(--muted) 45%, transparent)' : 'var(--card)');
  const stroke = selected ? 'var(--ring)' : (data.stroke ?? 'var(--muted-foreground)');
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: double-click to edit label; keyboard path is the inspector
    <div
      className={cn('relative h-full w-full', isGroup && 'rounded-md')}
      onDoubleClick={(event) => {
        event.stopPropagation();
        editor.setEditingNodeId(id);
      }}
    >
      <NodeResizer
        isVisible={selected}
        minWidth={isGroup ? 180 : 64}
        minHeight={isGroup ? 120 : 36}
        lineClassName="!border-ring"
        handleClassName="!size-2 !rounded-sm !border-ring !bg-background"
      />
      {data.shape === 'actor' ? (
        <div className="flex h-full flex-col items-center">
          <div className="min-h-0 flex-1">
            <ShapeSvg
              shape="actor"
              fill={fill}
              stroke={stroke}
              strokeWidth={selected ? 2.5 : 1.5}
            />
          </div>
          <NodeLabel
            label={data.label}
            draft={draft}
            setDraft={setDraft}
            editing={editing}
            fontSize={data.fontSize}
            color={data.textColor}
            onCommit={() => editor.commitNodeLabel(id, draft)}
            onCancel={() => editor.setEditingNodeId(null)}
          />
        </div>
      ) : (
        <>
          <ShapeSvg
            shape={data.shape}
            fill={fill}
            stroke={stroke}
            strokeWidth={selected ? 2.5 : 1.5}
          />
          <div
            className={cn(
              'absolute inset-0 flex px-3 py-1.5',
              isGroup
                ? 'items-start justify-start pt-2'
                : 'items-center justify-center text-center',
              data.shape === 'diamond' && 'px-[18%]',
              data.shape === 'database' && 'pt-4',
            )}
          >
            <NodeLabel
              label={data.label}
              draft={draft}
              setDraft={setDraft}
              editing={editing}
              fontSize={data.fontSize}
              color={data.textColor}
              bold={isGroup}
              onCommit={() => editor.commitNodeLabel(id, draft)}
              onCancel={() => editor.setEditingNodeId(null)}
            />
          </div>
        </>
      )}
      {SIDES.map((side) => (
        <Handle
          key={side.id}
          id={side.id}
          type="source"
          position={side.position}
          className="diagram-handle"
        />
      ))}
    </div>
  );
}

function NodeLabel({
  label,
  draft,
  setDraft,
  editing,
  fontSize,
  color,
  bold,
  onCommit,
  onCancel,
}: {
  label: string;
  draft: string;
  setDraft: (value: string) => void;
  editing: boolean;
  fontSize?: number;
  color?: string;
  bold?: boolean;
  onCommit: () => void;
  onCancel: () => void;
}) {
  if (editing) {
    return (
      <textarea
        // biome-ignore lint/a11y/noAutofocus: inline rename starts on double-click
        autoFocus
        aria-label="Node label"
        className="nodrag nopan w-full resize-none rounded border border-ring bg-background px-1 py-0.5 text-center outline-none"
        style={{ fontSize: fontSize ?? 13 }}
        rows={Math.max(1, draft.split('\n').length)}
        value={draft}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={onCommit}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            onCommit();
          } else if (event.key === 'Escape') {
            onCancel();
          }
        }}
        onDoubleClick={(event) => event.stopPropagation()}
      />
    );
  }
  return (
    <span
      className={cn('whitespace-pre-wrap break-words leading-tight', bold && 'font-medium')}
      style={{ fontSize: fontSize ?? 13, color: color ?? 'var(--foreground)' }}
    >
      {label}
    </span>
  );
}

function DiagramEdgeView(props: EdgeProps<DEdge>) {
  const editor = useContext(EditorContext);
  const {
    id,
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    markerStart,
    markerEnd,
    style,
    selected,
    data,
  } = props;
  const routing = data?.routing ?? 'bezier';
  const [path, labelX, labelY] =
    routing === 'straight'
      ? getStraightPath({ sourceX, sourceY, targetX, targetY })
      : routing === 'step'
        ? getSmoothStepPath({
            sourceX,
            sourceY,
            targetX,
            targetY,
            sourcePosition,
            targetPosition,
            borderRadius: 0,
          })
        : routing === 'smoothstep'
          ? getSmoothStepPath({
              sourceX,
              sourceY,
              targetX,
              targetY,
              sourcePosition,
              targetPosition,
              borderRadius: 12,
            })
          : getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition });
  const editing = editor.editingEdgeId === id;
  const [draft, setDraft] = useState(data?.label ?? '');
  useEffect(() => {
    if (editing) setDraft(data?.label ?? '');
  }, [editing, data?.label]);

  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        markerStart={markerStart}
        markerEnd={markerEnd}
        interactionWidth={24}
        style={{
          ...style,
          stroke: selected ? 'var(--ring)' : style?.stroke,
          strokeWidth: selected ? 2.5 : style?.strokeWidth,
        }}
      />
      {(data?.label || editing) && (
        <EdgeLabelRenderer>
          {/* biome-ignore lint/a11y/noStaticElementInteractions: double-click to edit label; keyboard path is the inspector */}
          <div
            className="nodrag nopan absolute"
            style={{
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
              pointerEvents: 'all',
            }}
            onDoubleClick={(event) => {
              event.stopPropagation();
              editor.setEditingEdgeId(id);
            }}
          >
            {editing ? (
              <input
                // biome-ignore lint/a11y/noAutofocus: inline label edit on double-click
                autoFocus
                aria-label="Edge label"
                className="w-28 rounded border border-ring bg-background px-1 py-0.5 text-center text-xs outline-none"
                value={draft}
                onFocus={(event) => event.currentTarget.select()}
                onChange={(event) => setDraft(event.target.value)}
                onBlur={() => editor.commitEdgeLabel(id, draft)}
                onKeyDown={(event) => {
                  event.stopPropagation();
                  if (event.key === 'Enter') editor.commitEdgeLabel(id, draft);
                  else if (event.key === 'Escape') editor.setEditingEdgeId(null);
                }}
              />
            ) : (
              <span className="rounded bg-background/85 px-1.5 py-0.5 text-xs text-foreground">
                {data?.label}
              </span>
            )}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

const nodeTypes = { diagram: DiagramNodeView };
const edgeTypes = { diagram: DiagramEdgeView };

interface VisualPrefs {
  grid: boolean;
  snap: boolean;
  minimap: boolean;
}

function loadPrefs(): VisualPrefs {
  try {
    const raw = localStorage.getItem('dockflow-diagram-visual-prefs');
    if (raw) return { grid: true, snap: true, minimap: true, ...JSON.parse(raw) };
  } catch {
    // defaults below
  }
  return { grid: true, snap: true, minimap: true };
}

export interface DiagramVisualEditorProps {
  model: VisualModel;
  warnings: string[];
  onModelChange: (model: VisualModel) => void;
  /** FlowPanel registers a flush so export/mode-switch never use stale code. */
  registerFlush: (flush: (() => void) | null) => void;
  onOpenCode: () => void;
}

export function DiagramVisualEditor(props: DiagramVisualEditorProps) {
  return (
    <ReactFlowProvider>
      <DiagramVisualEditorInner {...props} />
    </ReactFlowProvider>
  );
}

function DiagramVisualEditorInner({
  model: initialModel,
  warnings,
  onModelChange,
  registerFlush,
  onOpenCode,
}: DiagramVisualEditorProps) {
  const [nodes, setNodes, onNodesChangeBase] = useNodesState<DNode>(toRfNodes(initialModel));
  const [edges, setEdges, onEdgesChangeBase] = useEdgesState<DEdge>(toRfEdges(initialModel));
  const [direction, setDirection] = useState<Direction>(initialModel.direction);
  const [prefs, setPrefs] = useState<VisualPrefs>(loadPrefs);
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [editingEdgeId, setEditingEdgeId] = useState<string | null>(null);
  const [warningsDismissed, setWarningsDismissed] = useState(false);
  const [historyVersion, setHistoryVersion] = useState(0);
  const reactFlow = useReactFlow<DNode, DEdge>();
  const wrapperRef = useRef<HTMLDivElement>(null);

  const nodesRef = useRef(nodes);
  nodesRef.current = nodes;
  const edgesRef = useRef(edges);
  edgesRef.current = edges;
  const directionRef = useRef(direction);
  directionRef.current = direction;
  const extraLinesRef = useRef(initialModel.extraLines);
  const lastCommittedRef = useRef<VisualModel>(initialModel);
  const pastRef = useRef<VisualModel[]>([]);
  const futureRef = useRef<VisualModel[]>([]);
  const commitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastHistoryRef = useRef<{ key: string; at: number }>({ key: '', at: 0 });
  const internalClipboard = useRef<{ nodes: DiagramNode[]; edges: DiagramEdge[] } | null>(null);

  const currentModel = useCallback(
    (
      nextNodes = nodesRef.current,
      nextEdges = edgesRef.current,
      nextDirection = directionRef.current,
    ) => fromRf(nextNodes, nextEdges, nextDirection, extraLinesRef.current),
    [],
  );

  /** Persist a model snapshot: history (coalesced by key) + notify parent. */
  const commit = useCallback(
    (model: VisualModel, coalesceKey = '') => {
      const previous = lastCommittedRef.current;
      if (JSON.stringify(previous) === JSON.stringify(model)) return;
      const now = Date.now();
      const coalesce =
        coalesceKey !== '' &&
        lastHistoryRef.current.key === coalesceKey &&
        now - lastHistoryRef.current.at < 1000;
      if (!coalesce) {
        pastRef.current = [...pastRef.current.slice(-99), previous];
        lastHistoryRef.current = { key: coalesceKey, at: now };
      }
      futureRef.current = [];
      lastCommittedRef.current = model;
      setHistoryVersion((version) => version + 1);
      onModelChange(model);
    },
    [onModelChange],
  );

  const commitSoon = useCallback(() => {
    if (commitTimer.current) clearTimeout(commitTimer.current);
    commitTimer.current = setTimeout(() => commit(currentModel(), 'drag'), 250);
  }, [commit, currentModel]);

  const flush = useCallback(() => {
    if (commitTimer.current) clearTimeout(commitTimer.current);
    commit(currentModel(), 'drag');
  }, [commit, currentModel]);

  useEffect(() => {
    registerFlush(flush);
    return () => registerFlush(null);
  }, [flush, registerFlush]);

  // A pending debounced commit must never fire after unmount (diagram
  // switch): its closure would write the old diagram over the new one.
  useEffect(
    () => () => {
      if (commitTimer.current) clearTimeout(commitTimer.current);
    },
    [],
  );

  useEffect(() => {
    try {
      localStorage.setItem('dockflow-diagram-visual-prefs', JSON.stringify(prefs));
    } catch {
      // prefs are best-effort
    }
  }, [prefs]);

  const applyModel = useCallback(
    (model: VisualModel) => {
      const selectedNodes = new Set(
        nodesRef.current.filter((node) => node.selected).map((node) => node.id),
      );
      const selectedEdges = new Set(
        edgesRef.current.filter((edge) => edge.selected).map((edge) => edge.id),
      );
      setNodes(toRfNodes(model, selectedNodes));
      setEdges(toRfEdges(model, selectedEdges));
      setDirection(model.direction);
      lastCommittedRef.current = model;
      setHistoryVersion((version) => version + 1);
      onModelChange(model);
    },
    [onModelChange, setEdges, setNodes],
  );

  const undo = useCallback(() => {
    const previous = pastRef.current[pastRef.current.length - 1];
    if (!previous) return;
    pastRef.current = pastRef.current.slice(0, -1);
    futureRef.current = [...futureRef.current, lastCommittedRef.current];
    applyModel(previous);
  }, [applyModel]);

  const redo = useCallback(() => {
    const next = futureRef.current[futureRef.current.length - 1];
    if (!next) return;
    futureRef.current = futureRef.current.slice(0, -1);
    pastRef.current = [...pastRef.current, lastCommittedRef.current];
    applyModel(next);
  }, [applyModel]);

  /** Mutate RF state and commit the resulting model immediately. */
  const mutate = useCallback(
    (nextNodes: DNode[], nextEdges: DEdge[], coalesceKey = '') => {
      setNodes(nextNodes);
      setEdges(nextEdges);
      commit(currentModel(nextNodes, nextEdges), coalesceKey);
    },
    [commit, currentModel, setEdges, setNodes],
  );

  const selectedNodes = nodes.filter((node) => node.selected);
  const selectedEdges = edges.filter((edge) => edge.selected);

  const absolutePosition = useCallback((node: DNode, all: DNode[]): { x: number; y: number } => {
    let { x, y } = node.position;
    let parentId = node.parentId;
    while (parentId) {
      const parent = all.find((candidate) => candidate.id === parentId);
      if (!parent) break;
      x += parent.position.x;
      y += parent.position.y;
      parentId = parent.parentId;
    }
    return { x, y };
  }, []);

  const addNode = useCallback(
    (shape: ShapeKind, at?: { x: number; y: number }) => {
      const palette = PALETTE_SHAPES.find((entry) => entry.shape === shape);
      const label = palette?.defaultLabel ?? 'Node';
      const size = defaultNodeSize(shape, label);
      const existing = new Set(nodesRef.current.map((node) => node.id));
      let position = at;
      if (!position) {
        const rect = wrapperRef.current?.getBoundingClientRect();
        const center = rect
          ? reactFlow.screenToFlowPosition({
              x: rect.left + rect.width / 2,
              y: rect.top + rect.height / 2,
            })
          : { x: 0, y: 0 };
        const cascade = (nodesRef.current.length % 5) * 28;
        position = {
          x: center.x - size.width / 2 + cascade,
          y: center.y - size.height / 2 + cascade,
        };
      }
      const node: DNode = {
        id: newNodeId(existing),
        type: 'diagram',
        position,
        width: size.width,
        height: size.height,
        selected: true,
        data: { label, shape },
      };
      const nextNodes = [
        ...nodesRef.current.map((candidate) => ({ ...candidate, selected: false })),
        node,
      ];
      mutate(
        nextNodes,
        edgesRef.current.map((edge) => ({ ...edge, selected: false })),
      );
      setEditingNodeId(node.id);
    },
    [mutate, reactFlow],
  );

  const deleteByIds = useCallback(
    (nodeIds: Set<string>, edgeIds: Set<string>) => {
      if (nodeIds.size === 0 && edgeIds.size === 0) return;
      // Deleting a group keeps its children (reparented to the group's parent).
      const nextNodes = nodesRef.current
        .filter((node) => !nodeIds.has(node.id))
        .map((node) => {
          if (node.parentId && nodeIds.has(node.parentId)) {
            const parent = nodesRef.current.find((candidate) => candidate.id === node.parentId);
            const absolute = absolutePosition(node, nodesRef.current);
            const grandParent = parent?.parentId
              ? nodesRef.current.find((candidate) => candidate.id === parent.parentId)
              : undefined;
            const grandAbsolute = grandParent
              ? absolutePosition(grandParent, nodesRef.current)
              : { x: 0, y: 0 };
            return {
              ...node,
              parentId: parent?.parentId,
              position: { x: absolute.x - grandAbsolute.x, y: absolute.y - grandAbsolute.y },
            };
          }
          return node;
        });
      const nextEdges = edgesRef.current.filter(
        (edge) => !edgeIds.has(edge.id) && !nodeIds.has(edge.source) && !nodeIds.has(edge.target),
      );
      mutate(nextNodes, nextEdges);
    },
    [absolutePosition, mutate],
  );

  const deleteSelection = useCallback(() => {
    deleteByIds(
      new Set(selectedNodes.map((node) => node.id)),
      new Set(selectedEdges.map((edge) => edge.id)),
    );
  }, [deleteByIds, selectedEdges, selectedNodes]);

  const copySelection = useCallback(() => {
    if (selectedNodes.length === 0) return;
    const ids = new Set(selectedNodes.map((node) => node.id));
    // Include descendants of selected groups so groups copy whole.
    let grew = true;
    while (grew) {
      grew = false;
      for (const node of nodesRef.current) {
        if (node.parentId && ids.has(node.parentId) && !ids.has(node.id)) {
          ids.add(node.id);
          grew = true;
        }
      }
    }
    const model = currentModel();
    const payload = {
      nodes: model.nodes.filter((node) => ids.has(node.id)),
      edges: model.edges.filter((edge) => ids.has(edge.source) && ids.has(edge.target)),
    };
    internalClipboard.current = payload;
    void writeClipboardText(`dockflow-diagram-selection:${JSON.stringify(payload)}`, {
      source: 'Diagram selection',
    });
    toast.add({ title: `Copied ${payload.nodes.length} node(s)` });
  }, [currentModel, selectedNodes]);

  const pasteSelection = useCallback(async () => {
    let payload = internalClipboard.current;
    if (!payload) {
      const text = await readClipboardText({ quiet: true });
      if (text?.startsWith('dockflow-diagram-selection:')) {
        try {
          payload = JSON.parse(text.slice('dockflow-diagram-selection:'.length)) as typeof payload;
        } catch {
          payload = null;
        }
      }
    }
    if (!payload || payload.nodes.length === 0) return;
    const existing = new Set(nodesRef.current.map((node) => node.id));
    const idMap = new Map<string, string>();
    for (const node of payload.nodes) {
      const id = newNodeId(existing);
      existing.add(id);
      idMap.set(node.id, id);
    }
    const pasted: DiagramNode[] = payload.nodes.map((node) => ({
      ...node,
      id: idMap.get(node.id) ?? node.id,
      parentId: node.parentId ? idMap.get(node.parentId) : undefined,
      x: node.parentId && idMap.has(node.parentId) ? node.x : node.x + 32,
      y: node.parentId && idMap.has(node.parentId) ? node.y : node.y + 32,
    }));
    const pastedEdges: DiagramEdge[] = payload.edges.map((edge) => ({
      ...edge,
      id: `e-${idMap.get(edge.source)}-${idMap.get(edge.target)}-${Math.random().toString(36).slice(2, 7)}`,
      source: idMap.get(edge.source) ?? edge.source,
      target: idMap.get(edge.target) ?? edge.target,
    }));
    const model = currentModel();
    const nextModel: VisualModel = {
      ...model,
      nodes: [...model.nodes, ...pasted],
      edges: [...model.edges, ...pastedEdges],
    };
    setNodes(toRfNodes(nextModel, new Set(pasted.map((node) => node.id))));
    setEdges(toRfEdges(nextModel));
    commit(nextModel);
  }, [commit, currentModel, setEdges, setNodes]);

  const duplicateSelection = useCallback(() => {
    copySelection();
    void pasteSelection();
  }, [copySelection, pasteSelection]);

  const groupSelection = useCallback(() => {
    if (selectedNodes.length < 2) return;
    const parentId = selectedNodes[0].parentId;
    if (!selectedNodes.every((node) => node.parentId === parentId)) {
      toast.add({
        title: 'Cannot group',
        description: 'Select nodes that share the same parent group.',
      });
      return;
    }
    const all = nodesRef.current;
    const boxes = selectedNodes.map((node) => {
      const absolute = absolutePosition(node, all);
      return {
        node,
        x: absolute.x,
        y: absolute.y,
        right: absolute.x + (node.width ?? 140),
        bottom: absolute.y + (node.height ?? 52),
      };
    });
    const minX = Math.min(...boxes.map((box) => box.x)) - 36;
    const minY = Math.min(...boxes.map((box) => box.y)) - 70;
    const width = Math.max(...boxes.map((box) => box.right)) - minX + 36;
    const height = Math.max(...boxes.map((box) => box.bottom)) - minY + 36;
    const parent = parentId ? all.find((node) => node.id === parentId) : undefined;
    const parentAbsolute = parent ? absolutePosition(parent, all) : { x: 0, y: 0 };
    const groupId = newNodeId(new Set(all.map((node) => node.id)));
    const group: DNode = {
      id: groupId,
      type: 'diagram',
      position: { x: minX - parentAbsolute.x, y: minY - parentAbsolute.y },
      width,
      height,
      parentId,
      selected: true,
      data: { label: 'Group', shape: 'group' },
    };
    const selectedIds = new Set(selectedNodes.map((node) => node.id));
    const nextNodes: DNode[] = all.map((node) => {
      if (!selectedIds.has(node.id)) return { ...node, selected: false };
      const absolute = absolutePosition(node, all);
      return {
        ...node,
        parentId: groupId,
        position: { x: absolute.x - minX, y: absolute.y - minY },
        selected: false,
      };
    });
    // Parent must precede children in the array.
    const firstChildIndex = nextNodes.findIndex((node) => selectedIds.has(node.id));
    nextNodes.splice(firstChildIndex, 0, group);
    mutate(nextNodes, edgesRef.current);
    setEditingNodeId(groupId);
  }, [absolutePosition, mutate, selectedNodes]);

  const ungroupSelection = useCallback(() => {
    const group = selectedNodes.find((node) => node.data.shape === 'group');
    if (!group) return;
    const all = nodesRef.current;
    const groupAbsolute = absolutePosition(group, all);
    const parent = group.parentId ? all.find((node) => node.id === group.parentId) : undefined;
    const parentAbsolute = parent ? absolutePosition(parent, all) : { x: 0, y: 0 };
    const nextNodes = all
      .filter((node) => node.id !== group.id)
      .map((node) =>
        node.parentId === group.id
          ? {
              ...node,
              parentId: group.parentId,
              position: {
                x: groupAbsolute.x + node.position.x - parentAbsolute.x,
                y: groupAbsolute.y + node.position.y - parentAbsolute.y,
              },
              selected: true,
            }
          : node,
      );
    mutate(
      nextNodes,
      edgesRef.current.filter((edge) => edge.source !== group.id && edge.target !== group.id),
    );
  }, [absolutePosition, mutate, selectedNodes]);

  const alignSelection = useCallback(
    (
      mode:
        | 'left'
        | 'centerX'
        | 'right'
        | 'top'
        | 'centerY'
        | 'bottom'
        | 'distributeX'
        | 'distributeY',
    ) => {
      if (selectedNodes.length < 2) return;
      const all = nodesRef.current;
      const items = selectedNodes.map((node) => {
        const absolute = absolutePosition(node, all);
        return { node, x: absolute.x, y: absolute.y, w: node.width ?? 140, h: node.height ?? 52 };
      });
      const minX = Math.min(...items.map((item) => item.x));
      const maxX = Math.max(...items.map((item) => item.x + item.w));
      const minY = Math.min(...items.map((item) => item.y));
      const maxY = Math.max(...items.map((item) => item.y + item.h));
      const moved = new Map<string, { x: number; y: number }>();
      if (mode === 'distributeX' || mode === 'distributeY') {
        if (items.length < 3) return;
        const sorted = [...items].sort((a, b) =>
          mode === 'distributeX'
            ? a.x + a.w / 2 - (b.x + b.w / 2)
            : a.y + a.h / 2 - (b.y + b.h / 2),
        );
        const first = sorted[0];
        const last = sorted[sorted.length - 1];
        const start = mode === 'distributeX' ? first.x + first.w / 2 : first.y + first.h / 2;
        const end = mode === 'distributeX' ? last.x + last.w / 2 : last.y + last.h / 2;
        sorted.forEach((item, index) => {
          const center = start + ((end - start) * index) / (sorted.length - 1);
          moved.set(item.node.id, {
            x: mode === 'distributeX' ? center - item.w / 2 : item.x,
            y: mode === 'distributeY' ? center - item.h / 2 : item.y,
          });
        });
      } else {
        for (const item of items) {
          moved.set(item.node.id, {
            x:
              mode === 'left'
                ? minX
                : mode === 'right'
                  ? maxX - item.w
                  : mode === 'centerX'
                    ? (minX + maxX) / 2 - item.w / 2
                    : item.x,
            y:
              mode === 'top'
                ? minY
                : mode === 'bottom'
                  ? maxY - item.h
                  : mode === 'centerY'
                    ? (minY + maxY) / 2 - item.h / 2
                    : item.y,
          });
        }
      }
      const nextNodes = all.map((node) => {
        const target = moved.get(node.id);
        if (!target) return node;
        const parent = node.parentId
          ? all.find((candidate) => candidate.id === node.parentId)
          : undefined;
        const parentAbsolute = parent ? absolutePosition(parent, all) : { x: 0, y: 0 };
        return {
          ...node,
          position: { x: target.x - parentAbsolute.x, y: target.y - parentAbsolute.y },
        };
      });
      mutate(nextNodes, edgesRef.current);
    },
    [absolutePosition, mutate, selectedNodes],
  );

  const autoLayout = useCallback(() => {
    const model = currentModel();
    layoutModel(model, new Set());
    setNodes(toRfNodes(model, new Set(selectedNodes.map((node) => node.id))));
    commit(model);
    requestAnimationFrame(() => void reactFlow.fitView({ padding: 0.15, duration: 300 }));
  }, [commit, currentModel, reactFlow, selectedNodes, setNodes]);

  const updateNodeData = useCallback(
    (id: string, patch: Partial<NodeData>, coalesceKey = '') => {
      const nextNodes = nodesRef.current.map((node) =>
        node.id === id ? { ...node, data: { ...node.data, ...patch } } : node,
      );
      mutate(nextNodes, edgesRef.current, coalesceKey);
    },
    [mutate],
  );

  const updateEdgeData = useCallback(
    (id: string, patch: Partial<EdgeData>, coalesceKey = '') => {
      const nextEdges = edgesRef.current.map((edge) => {
        if (edge.id !== id) return edge;
        const data = { ...(edge.data as EdgeData), ...patch };
        return {
          ...edge,
          data,
          markerStart: data.arrow === 'both' ? marker('arrow', data.stroke) : undefined,
          markerEnd: marker(data.arrow, data.stroke),
          style: {
            stroke: data.stroke ?? 'var(--muted-foreground)',
            strokeWidth: data.strokeWidth ?? 1.5,
            strokeDasharray: dashArray(data.line),
          },
        };
      });
      mutate(nodesRef.current, nextEdges, coalesceKey);
    },
    [mutate],
  );

  const editorContext = useMemo<EditorContextValue>(
    () => ({
      editingNodeId,
      editingEdgeId,
      setEditingNodeId,
      setEditingEdgeId,
      commitNodeLabel: (id, label) => {
        setEditingNodeId(null);
        const node = nodesRef.current.find((candidate) => candidate.id === id);
        if (node && node.data.label !== label) updateNodeData(id, { label });
      },
      commitEdgeLabel: (id, label) => {
        setEditingEdgeId(null);
        const edge = edgesRef.current.find((candidate) => candidate.id === id);
        if (edge && (edge.data?.label ?? '') !== label) {
          updateEdgeData(id, { label: label || undefined });
        }
      },
    }),
    [editingEdgeId, editingNodeId, updateEdgeData, updateNodeData],
  );

  const canUndo = pastRef.current.length > 0;
  const canRedo = futureRef.current.length > 0;
  void historyVersion;

  const typingTarget = () => {
    const active = document.activeElement;
    return Boolean(active?.closest('input, textarea, [contenteditable="true"], .monaco-editor'));
  };

  // Target-aware: right-clicking a node/edge acts on that node/edge.
  useContextActions(['diagram-node', 'diagram-edge'], (target) => {
    const id = target.payload.id;
    if (!id) return null;
    if (target.type === 'diagram-node') {
      const node = nodes.find((entry) => entry.id === id);
      if (!node) return null;
      const selectOnly = () =>
        setNodes((current) => current.map((entry) => ({ ...entry, selected: entry.id === id })));
      return [
        {
          id: 'diagram.node.edit',
          label: 'Edit label',
          onSelect: () => {
            selectOnly();
            setEditingNodeId(id);
          },
        },
        {
          id: 'diagram.node.duplicate',
          label: 'Duplicate',
          icon: CopyPlus,
          onSelect: () => {
            selectOnly();
            requestAnimationFrame(() => duplicateSelection());
          },
        },
        {
          id: 'diagram.node.delete',
          label: 'Delete node',
          icon: Trash2,
          destructive: true,
          separatorBefore: true,
          onSelect: () => deleteByIds(new Set([id]), new Set()),
        },
      ];
    }
    const edge = edges.find((entry) => entry.id === id);
    if (!edge) return null;
    return [
      {
        id: 'diagram.edge.delete',
        label: 'Delete edge',
        icon: Trash2,
        destructive: true,
        onSelect: () => deleteByIds(new Set(), new Set([id])),
      },
    ];
  });

  // Selected node/edge = global-toolbar target.
  const focusNode = selectedNodes.length === 1 ? selectedNodes[0] : null;
  const focusEdge =
    selectedEdges.length === 1 && selectedNodes.length === 0 ? selectedEdges[0] : null;
  useToolbarFocus(
    focusNode
      ? {
          panelId: 'flow',
          key: `diagram-node:${focusNode.id}`,
          type: 'diagram-node',
          label: focusNode.data.label || focusNode.id,
          actions: [
            {
              id: 'diagram.node.edit',
              label: 'Edit label',
              onSelect: () => setEditingNodeId(focusNode.id),
            },
            {
              id: 'diagram.duplicate-selection',
              label: 'Duplicate',
              icon: CopyPlus,
              onSelect: duplicateSelection,
            },
            {
              id: 'diagram.copy-selection',
              label: 'Copy selection',
              icon: Copy,
              onSelect: copySelection,
            },
            {
              id: 'diagram.delete-selection',
              label: 'Delete node',
              icon: Trash2,
              destructive: true,
              separatorBefore: true,
              onSelect: deleteSelection,
            },
          ],
        }
      : focusEdge
        ? {
            panelId: 'flow',
            key: `diagram-edge:${focusEdge.id}`,
            type: 'diagram-edge',
            label: focusEdge.label ? String(focusEdge.label) : 'Edge',
            actions: [
              {
                id: 'diagram.delete-selection',
                label: 'Delete edge',
                icon: Trash2,
                destructive: true,
                onSelect: deleteSelection,
              },
            ],
          }
        : selectedNodes.length > 1
          ? {
              panelId: 'flow',
              key: `diagram-selection:${selectedNodes.map((node) => node.id).join(',')}`,
              type: 'diagram-node',
              label: `${selectedNodes.length} nodes`,
              actions: [
                {
                  id: 'diagram.duplicate-selection',
                  label: 'Duplicate',
                  icon: CopyPlus,
                  onSelect: duplicateSelection,
                },
                {
                  id: 'diagram.group-selection',
                  label: 'Group selection',
                  icon: Group,
                  onSelect: groupSelection,
                },
                {
                  id: 'diagram.delete-selection',
                  label: 'Delete selection',
                  icon: Trash2,
                  destructive: true,
                  separatorBefore: true,
                  onSelect: deleteSelection,
                },
              ],
            }
          : null,
  );

  useToolbarContributions('flow', {
    menus: {
      edit: [
        {
          id: 'edit.undo',
          label: 'Undo',
          icon: Undo,
          disabled: !canUndo,
          onSelect: () => (typingTarget() ? document.execCommand('undo') : undo()),
        },
        {
          id: 'edit.redo',
          label: 'Redo',
          icon: Redo,
          disabled: !canRedo,
          onSelect: () => (typingTarget() ? document.execCommand('redo') : redo()),
        },
        {
          id: 'diagram.copy-selection',
          label: 'Copy selection',
          icon: Copy,
          disabled: selectedNodes.length === 0,
          separatorBefore: true,
          onSelect: copySelection,
        },
        {
          id: 'diagram.paste-selection',
          label: 'Paste',
          onSelect: () => void pasteSelection(),
        },
        {
          id: 'diagram.duplicate-selection',
          label: 'Duplicate selection',
          icon: CopyPlus,
          disabled: selectedNodes.length === 0,
          onSelect: duplicateSelection,
        },
        {
          id: 'diagram.delete-selection',
          label: 'Delete selection',
          icon: Trash2,
          destructive: true,
          disabled: selectedNodes.length === 0 && selectedEdges.length === 0,
          onSelect: deleteSelection,
        },
      ],
      view: [
        {
          id: 'diagram.toggle-grid',
          label: 'Show grid',
          checked: prefs.grid,
          onSelect: () => setPrefs((value) => ({ ...value, grid: !value.grid })),
        },
        {
          id: 'diagram.toggle-snap',
          label: 'Snap to grid',
          checked: prefs.snap,
          onSelect: () => setPrefs((value) => ({ ...value, snap: !value.snap })),
        },
        {
          id: 'diagram.toggle-minimap',
          label: 'Show minimap',
          checked: prefs.minimap,
          onSelect: () => setPrefs((value) => ({ ...value, minimap: !value.minimap })),
        },
        {
          id: 'diagram.auto-layout',
          label: 'Auto-layout',
          icon: WandSparkles,
          separatorBefore: true,
          onSelect: autoLayout,
        },
      ],
    },
    actions: [
      { id: 'edit.undo', label: 'Undo', icon: Undo, disabled: !canUndo, onSelect: undo },
      { id: 'edit.redo', label: 'Redo', icon: Redo, disabled: !canRedo, onSelect: redo },
    ],
    context: [
      {
        id: 'diagram.duplicate-selection',
        label: 'Duplicate',
        icon: CopyPlus,
        disabled: selectedNodes.length === 0,
        onSelect: duplicateSelection,
      },
      {
        id: 'diagram.group-selection',
        label: 'Group selection',
        icon: Group,
        disabled: selectedNodes.length < 2,
        onSelect: groupSelection,
      },
      {
        id: 'diagram.ungroup-selection',
        label: 'Ungroup',
        icon: Ungroup,
        disabled: !selectedNodes.some((node) => node.data.shape === 'group'),
        onSelect: ungroupSelection,
      },
      {
        id: 'diagram.delete-selection',
        label: 'Delete',
        icon: Trash2,
        destructive: true,
        disabled: selectedNodes.length === 0 && selectedEdges.length === 0,
        onSelect: deleteSelection,
      },
    ],
    status: [
      {
        id: 'diagram.visual-count',
        label: `${nodes.length} nodes · ${edges.length} edges`,
      },
    ],
  });

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (typingTarget()) return;
    const mod = event.metaKey || event.ctrlKey;
    const key = event.key.toLowerCase();
    if (mod && key === 'd') {
      event.preventDefault();
      duplicateSelection();
    } else if (mod && key === 'c' && selectedNodes.length > 0) {
      event.preventDefault();
      copySelection();
    } else if (mod && key === 'x' && selectedNodes.length > 0) {
      event.preventDefault();
      copySelection();
      deleteSelection();
    } else if (mod && key === 'v') {
      event.preventDefault();
      void pasteSelection();
    } else if (mod && key === 'a') {
      event.preventDefault();
      setNodes((current) => current.map((node) => ({ ...node, selected: true })));
      setEdges((current) => current.map((edge) => ({ ...edge, selected: true })));
    } else if (key.startsWith('arrow') && selectedNodes.length > 0) {
      event.preventDefault();
      const step = event.shiftKey ? 10 : 1;
      const delta = {
        x: key === 'arrowleft' ? -step : key === 'arrowright' ? step : 0,
        y: key === 'arrowup' ? -step : key === 'arrowdown' ? step : 0,
      };
      const ids = new Set(selectedNodes.map((node) => node.id));
      const nextNodes = nodesRef.current.map((node) =>
        ids.has(node.id)
          ? { ...node, position: { x: node.position.x + delta.x, y: node.position.y + delta.y } }
          : node,
      );
      setNodes(nextNodes);
      commitSoon();
    }
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    const shape = event.dataTransfer.getData('application/dockflow-diagram-shape') as ShapeKind;
    if (!shape || !PALETTE_SHAPES.some((entry) => entry.shape === shape)) return;
    event.preventDefault();
    const size = defaultNodeSize(shape, 'Node');
    const point = reactFlow.screenToFlowPosition({ x: event.clientX, y: event.clientY });
    addNode(shape, { x: point.x - size.width / 2, y: point.y - size.height / 2 });
  };

  const singleNode = selectedNodes.length === 1 ? selectedNodes[0] : null;
  const singleEdge =
    selectedEdges.length === 1 && selectedNodes.length === 0 ? selectedEdges[0] : null;

  return (
    <EditorContext.Provider value={editorContext}>
      <div className="flex h-full min-h-0">
        <Palette
          prefs={prefs}
          onPrefsChange={setPrefs}
          onAdd={(shape) => addNode(shape)}
          onOpenCode={onOpenCode}
        />
        <div
          ref={wrapperRef}
          className="diagram-visual relative min-w-0 flex-1 outline-none"
          // biome-ignore lint/a11y/noNoninteractiveTabindex: canvas keyboard shortcuts (copy/paste/nudge)
          tabIndex={0}
          role="application"
          aria-label="Diagram canvas"
          onKeyDown={onKeyDown}
          onDrop={onDrop}
          onDragOver={(event) => event.preventDefault()}
        >
          <style>{DIAGRAM_VISUAL_CSS}</style>
          <ReactFlow<DNode, DEdge>
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            onNodesChange={(changes) => {
              onNodesChangeBase(changes);
              if (changes.toArray().some((change) => change.type !== 'select')) commitSoon();
            }}
            onEdgesChange={(changes) => {
              onEdgesChangeBase(changes);
              if (changes.toArray().some((change) => change.type !== 'select')) commitSoon();
            }}
            onConnect={(connection) => {
              if (!connection.source || !connection.target) return;
              const edge: DEdge = {
                id: `e-${connection.source}-${connection.target}-${Math.random().toString(36).slice(2, 7)}`,
                type: 'diagram',
                source: connection.source,
                target: connection.target,
                sourceHandle: connection.sourceHandle,
                targetHandle: connection.targetHandle,
                reconnectable: true,
                interactionWidth: 24,
                markerEnd: marker('arrow'),
                style: { stroke: 'var(--muted-foreground)', strokeWidth: 1.5 },
                data: { line: 'solid', arrow: 'arrow', routing: 'bezier' },
              };
              mutate(nodesRef.current, [...edgesRef.current, edge]);
            }}
            onReconnect={(oldEdge, connection) => {
              const nextEdges = reconnectEdge(oldEdge, connection, edgesRef.current) as DEdge[];
              mutate(nodesRef.current, nextEdges);
            }}
            onNodeDragStop={(_event, dragged) => {
              reparentOnDragStop(dragged);
              flush();
            }}
            onSelectionDragStop={() => flush()}
            onNodeDoubleClick={(_event, node) => setEditingNodeId(node.id)}
            onEdgeDoubleClick={(_event, edge) => setEditingEdgeId(edge.id)}
            onBeforeDelete={async ({ nodes: deletingNodes, edges: deletingEdges }) => {
              // Deleting a group keeps its children: do it ourselves instead
              // of React Flow's default (which removes descendants too).
              const deletingIds = new Set(deletingNodes.map((node) => node.id));
              const orphaned = nodesRef.current.some(
                (node) =>
                  node.parentId && deletingIds.has(node.parentId) && !deletingIds.has(node.id),
              );
              if (!orphaned) return true;
              deleteByIds(deletingIds, new Set(deletingEdges.map((edge) => edge.id)));
              return false;
            }}
            connectionMode={ConnectionMode.Loose}
            deleteKeyCode={['Backspace', 'Delete']}
            multiSelectionKeyCode={['Shift', 'Meta', 'Control']}
            snapToGrid={prefs.snap}
            snapGrid={[16, 16]}
            fitView
            fitViewOptions={{ padding: 0.15, maxZoom: 1.25 }}
            minZoom={0.1}
            maxZoom={4}
          >
            {prefs.grid && <Background variant={BackgroundVariant.Dots} gap={16} size={1} />}
            <Controls showInteractive={false} />
            {/* No minimap on an empty canvas: it renders as a blank grey block. */}
            {prefs.minimap && nodes.length > 0 && (
              <MiniMap
                pannable
                zoomable
                nodeColor={(node) =>
                  (node as DNode).data.fill ??
                  ((node as DNode).data.shape === 'group'
                    ? 'var(--muted)'
                    : 'var(--muted-foreground)')
                }
                maskColor="color-mix(in oklch, var(--background) 70%, transparent)"
              />
            )}
          </ReactFlow>
          {nodes.length === 0 && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <p className="max-w-xs text-center text-sm text-muted-foreground">
                Add a shape from the palette (click or drag), then drag between the dots on a shape
                to connect it. Double-click to rename.
              </p>
            </div>
          )}
          {warnings.length > 0 && !warningsDismissed && (
            <div className="absolute top-2 left-1/2 w-[min(560px,90%)] -translate-x-1/2 rounded-lg border border-border bg-popover p-3 text-sm shadow-md">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {warnings.length} line(s) can&apos;t be edited visually
                  </p>
                  <p className="mt-0.5 text-muted-foreground">
                    They are preserved verbatim in the code when you edit here. Your original code
                    is untouched until your first visual edit.
                  </p>
                  <p className="mt-1 truncate font-mono text-xs text-muted-foreground">
                    {warnings[0]}
                  </p>
                </div>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label="Dismiss"
                  onClick={() => setWarningsDismissed(true)}
                >
                  <X className="size-4" />
                </Button>
              </div>
            </div>
          )}
        </div>
        <Inspector
          nodeCount={nodes.length}
          edgeCount={edges.length}
          prefs={prefs}
          onPrefsChange={setPrefs}
          direction={direction}
          onDirectionChange={(next) => {
            setDirection(next);
            commit(currentModel(nodesRef.current, edgesRef.current, next));
          }}
          onAutoLayout={autoLayout}
          singleNode={singleNode}
          singleEdge={singleEdge}
          selectedCount={selectedNodes.length}
          onNodeData={updateNodeData}
          onEdgeData={updateEdgeData}
          onAlign={alignSelection}
          onGroup={groupSelection}
          onUngroup={ungroupSelection}
          onDuplicate={duplicateSelection}
          onDelete={deleteSelection}
        />
      </div>
    </EditorContext.Provider>
  );

  function reparentOnDragStop(dragged: DNode) {
    if (dragged.data.shape === 'group') return;
    const all = nodesRef.current;
    const absolute = absolutePosition(dragged, all);
    const center = {
      x: absolute.x + (dragged.width ?? 140) / 2,
      y: absolute.y + (dragged.height ?? 52) / 2,
    };
    const descendants = new Set<string>();
    let grew = true;
    while (grew) {
      grew = false;
      for (const node of all) {
        if (
          node.parentId &&
          (node.parentId === dragged.id || descendants.has(node.parentId)) &&
          !descendants.has(node.id)
        ) {
          descendants.add(node.id);
          grew = true;
        }
      }
    }
    const containing = all
      .filter(
        (node) =>
          node.data.shape === 'group' && node.id !== dragged.id && !descendants.has(node.id),
      )
      .filter((group) => {
        const groupAbsolute = absolutePosition(group, all);
        return (
          center.x >= groupAbsolute.x &&
          center.x <= groupAbsolute.x + (group.width ?? 0) &&
          center.y >= groupAbsolute.y &&
          center.y <= groupAbsolute.y + (group.height ?? 0)
        );
      })
      .sort((a, b) => (a.width ?? 0) * (a.height ?? 0) - (b.width ?? 0) * (b.height ?? 0))[0];
    const nextParentId = containing?.id;
    if (nextParentId === dragged.parentId) return;
    const parentAbsolute = containing ? absolutePosition(containing, all) : { x: 0, y: 0 };
    const nextNodes = all.map((node) =>
      node.id === dragged.id
        ? {
            ...node,
            parentId: nextParentId,
            position: { x: absolute.x - parentAbsolute.x, y: absolute.y - parentAbsolute.y },
          }
        : node,
    );
    // Parent must precede children.
    nextNodes.sort((a, b) => {
      const depthOf = (node: DNode): number => {
        let value = 0;
        let parentId = node.parentId;
        while (parentId) {
          value += 1;
          parentId = nextNodes.find((candidate) => candidate.id === parentId)?.parentId;
        }
        return value;
      };
      return depthOf(a) - depthOf(b);
    });
    setNodes(nextNodes);
    nodesRef.current = nextNodes;
  }
}

const DIAGRAM_VISUAL_CSS = `
.diagram-visual .react-flow {
  --xy-background-color: transparent;
  --xy-background-pattern-dots-color-default: var(--border);
  --xy-edge-stroke-default: var(--muted-foreground);
  --xy-edge-stroke-selected-default: var(--ring);
  --xy-connectionline-stroke-default: var(--ring);
  --xy-controls-button-background-color-default: var(--popover);
  --xy-controls-button-background-color-hover-default: var(--muted);
  --xy-controls-button-color-default: var(--foreground);
  --xy-controls-button-border-color-default: var(--border);
  --xy-minimap-background-color-default: var(--popover);
  --xy-attribution-background-color-default: transparent;
}
/* Attribution stays visible: hiding it (proOptions.hideAttribution) is
   reserved for React Flow Pro subscribers. Keep it small and quiet. */
.diagram-visual .react-flow__attribution {
  color: var(--muted-foreground);
  font-size: 10px;
  opacity: 0.6;
  padding: 1px 4px;
}
.diagram-visual .diagram-handle {
  width: 9px; height: 9px; border-radius: 9999px;
  background: var(--background); border: 1.5px solid var(--ring);
  opacity: 0; transition: opacity 120ms ease;
}
.diagram-visual .react-flow__node:hover .diagram-handle,
.diagram-visual .react-flow__node.selected .diagram-handle,
.diagram-visual .react-flow__handle.connectingto,
.diagram-visual .react-flow__handle.connectingfrom { opacity: 1; }
.diagram-visual .react-flow__node { outline: none; }
.diagram-visual .react-flow__selection {
  background: color-mix(in oklch, var(--ring) 12%, transparent);
  border: 1px solid var(--ring);
}
`;

function PaletteGlyph({ shape }: { shape: ShapeKind }) {
  return (
    <span className="relative block h-5 w-8">
      <ShapeSvg shape={shape} fill="transparent" stroke="currentColor" strokeWidth={5} />
    </span>
  );
}

function Palette({
  prefs,
  onPrefsChange,
  onAdd,
  onOpenCode,
}: {
  prefs: VisualPrefs;
  onPrefsChange: (prefs: VisualPrefs) => void;
  onAdd: (shape: ShapeKind) => void;
  onOpenCode: () => void;
}) {
  return (
    <div className="flex w-[4.5rem] shrink-0 flex-col items-center gap-1 overflow-y-auto border-r border-border bg-muted/20 py-2">
      {PALETTE_SHAPES.map((entry) => (
        <Tip key={entry.shape} content={`${entry.label} — click or drag onto canvas`} side="right">
          <button
            type="button"
            aria-label={`Add ${entry.label}`}
            draggable
            onDragStart={(event) => {
              event.dataTransfer.setData('application/dockflow-diagram-shape', entry.shape);
              event.dataTransfer.effectAllowed = 'copy';
            }}
            onClick={() => onAdd(entry.shape)}
            className="flex h-12 w-14 cursor-grab flex-col items-center justify-center gap-0.5 rounded-md px-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground active:cursor-grabbing"
          >
            <PaletteGlyph shape={entry.shape} />
            <span className="max-w-full truncate text-[9px] leading-none">{entry.label}</span>
          </button>
        </Tip>
      ))}
      <div className="mt-auto flex flex-col items-center gap-1 pt-2">
        <Tip content={prefs.grid ? 'Hide grid' : 'Show grid'} side="right">
          <Button
            size="icon-sm"
            variant={prefs.grid ? 'secondary' : 'ghost'}
            aria-label="Toggle grid"
            aria-pressed={prefs.grid}
            onClick={() => onPrefsChange({ ...prefs, grid: !prefs.grid })}
          >
            <Grid3x3 className="size-4" />
          </Button>
        </Tip>
        <Tip content={prefs.snap ? 'Snap to grid on' : 'Snap to grid off'} side="right">
          <Button
            size="icon-sm"
            variant={prefs.snap ? 'secondary' : 'ghost'}
            aria-label="Toggle snap to grid"
            aria-pressed={prefs.snap}
            onClick={() => onPrefsChange({ ...prefs, snap: !prefs.snap })}
          >
            <Magnet className="size-4" />
          </Button>
        </Tip>
        <Tip content={prefs.minimap ? 'Hide minimap' : 'Show minimap'} side="right">
          <Button
            size="icon-sm"
            variant={prefs.minimap ? 'secondary' : 'ghost'}
            aria-label="Toggle minimap"
            aria-pressed={prefs.minimap}
            onClick={() => onPrefsChange({ ...prefs, minimap: !prefs.minimap })}
          >
            <MapIcon className="size-4" />
          </Button>
        </Tip>
        <Tip content="Edit Mermaid code" side="right">
          <Button size="icon-sm" variant="ghost" aria-label="Edit code" onClick={onOpenCode}>
            <Code2 className="size-4" />
          </Button>
        </Tip>
      </div>
    </div>
  );
}

const SHAPE_OPTIONS: Array<{ value: ShapeKind; label: string }> = [
  { value: 'rect', label: 'Rectangle' },
  { value: 'rounded', label: 'Rounded' },
  { value: 'stadium', label: 'Stadium' },
  { value: 'diamond', label: 'Diamond' },
  { value: 'circle', label: 'Circle' },
  { value: 'parallelogram', label: 'Parallelogram' },
  { value: 'parallelogram-alt', label: 'Parallelogram (alt)' },
  { value: 'trapezoid', label: 'Trapezoid' },
  { value: 'database', label: 'Database' },
  { value: 'subroutine', label: 'Subroutine' },
  { value: 'hexagon', label: 'Hexagon' },
  { value: 'asymmetric', label: 'Flag' },
  { value: 'actor', label: 'Actor' },
  { value: 'note', label: 'Note' },
  { value: 'group', label: 'Group' },
];

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}

function OptionSelect<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
}: {
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
  ariaLabel: string;
}) {
  return (
    <Select
      value={value}
      onValueChange={(next) => {
        if (next) onChange(next as T);
      }}
    >
      <SelectTrigger className="w-full" aria-label={ariaLabel}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

type AlignMode =
  'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom' | 'distributeX' | 'distributeY';

function Inspector({
  nodeCount,
  edgeCount,
  prefs,
  onPrefsChange,
  direction,
  onDirectionChange,
  onAutoLayout,
  singleNode,
  singleEdge,
  selectedCount,
  onNodeData,
  onEdgeData,
  onAlign,
  onGroup,
  onUngroup,
  onDuplicate,
  onDelete,
}: {
  nodeCount: number;
  edgeCount: number;
  prefs: VisualPrefs;
  onPrefsChange: (prefs: VisualPrefs) => void;
  direction: Direction;
  onDirectionChange: (direction: Direction) => void;
  onAutoLayout: () => void;
  singleNode: DNode | null;
  singleEdge: DEdge | null;
  selectedCount: number;
  onNodeData: (id: string, patch: Partial<NodeData>, coalesceKey?: string) => void;
  onEdgeData: (id: string, patch: Partial<EdgeData>, coalesceKey?: string) => void;
  onAlign: (mode: AlignMode) => void;
  onGroup: () => void;
  onUngroup: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="flex w-60 shrink-0 flex-col gap-3 overflow-y-auto border-l border-border bg-muted/20 p-3">
      {singleNode ? (
        <>
          <p className="text-sm font-medium">
            {singleNode.data.shape === 'group' ? 'Group' : 'Node'}
          </p>
          <Field label="Label">
            <Input
              value={singleNode.data.label}
              aria-label="Node label"
              onChange={(event) =>
                onNodeData(singleNode.id, { label: event.target.value }, `label-${singleNode.id}`)
              }
            />
          </Field>
          <Field label="Shape">
            <OptionSelect
              ariaLabel="Shape"
              value={singleNode.data.shape}
              options={SHAPE_OPTIONS}
              onChange={(shape) => onNodeData(singleNode.id, { shape })}
            />
          </Field>
          <Field label="Fill">
            <ColorPicker
              label="Fill"
              value={singleNode.data.fill ?? '#00000000'}
              onChange={(fill) => onNodeData(singleNode.id, { fill }, `fill-${singleNode.id}`)}
            />
          </Field>
          <Field label="Stroke">
            <ColorPicker
              label="Stroke"
              value={singleNode.data.stroke ?? '#00000000'}
              onChange={(stroke) =>
                onNodeData(singleNode.id, { stroke }, `stroke-${singleNode.id}`)
              }
            />
          </Field>
          <Field label="Text colour">
            <ColorPicker
              label="Text colour"
              value={singleNode.data.textColor ?? '#00000000'}
              onChange={(textColor) =>
                onNodeData(singleNode.id, { textColor }, `text-${singleNode.id}`)
              }
            />
          </Field>
          <Field label={`Text size · ${singleNode.data.fontSize ?? 13}px`}>
            <Slider
              aria-label="Text size"
              value={[singleNode.data.fontSize ?? 13]}
              min={10}
              max={28}
              step={1}
              onValueChange={(value) => {
                const next = Array.isArray(value) ? value[0] : value;
                if (typeof next === 'number') {
                  onNodeData(singleNode.id, { fontSize: next }, `font-${singleNode.id}`);
                }
              }}
            />
          </Field>
          {(singleNode.data.fill || singleNode.data.stroke || singleNode.data.textColor) && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                onNodeData(singleNode.id, {
                  fill: undefined,
                  stroke: undefined,
                  textColor: undefined,
                })
              }
            >
              Clear colours
            </Button>
          )}
          {singleNode.data.shape === 'group' && (
            <Button variant="outline" size="sm" onClick={onUngroup}>
              <Ungroup className="size-4" /> Ungroup
            </Button>
          )}
        </>
      ) : singleEdge ? (
        <>
          <p className="text-sm font-medium">Edge</p>
          <Field label="Label">
            <Input
              value={singleEdge.data?.label ?? ''}
              aria-label="Edge label"
              placeholder="No label"
              onChange={(event) =>
                onEdgeData(
                  singleEdge.id,
                  { label: event.target.value || undefined },
                  `edge-label-${singleEdge.id}`,
                )
              }
            />
          </Field>
          <Field label="Arrows">
            <OptionSelect<ArrowKind>
              ariaLabel="Arrows"
              value={singleEdge.data?.arrow ?? 'arrow'}
              options={[
                { value: 'none', label: 'None' },
                { value: 'arrow', label: 'Arrow at end' },
                { value: 'both', label: 'Arrows both ends' },
                { value: 'circle', label: 'Circle at end' },
                { value: 'cross', label: 'Cross at end' },
              ]}
              onChange={(arrow) => onEdgeData(singleEdge.id, { arrow })}
            />
          </Field>
          <Field label="Line style">
            <OptionSelect<EdgeLine>
              ariaLabel="Line style"
              value={singleEdge.data?.line ?? 'solid'}
              options={[
                { value: 'solid', label: 'Solid' },
                { value: 'dashed', label: 'Dashed' },
                { value: 'dotted', label: 'Dotted' },
              ]}
              onChange={(line) => onEdgeData(singleEdge.id, { line })}
            />
          </Field>
          <Field label="Routing">
            <OptionSelect<EdgeRouting>
              ariaLabel="Routing"
              value={singleEdge.data?.routing ?? 'bezier'}
              options={[
                { value: 'bezier', label: 'Curved' },
                { value: 'straight', label: 'Straight' },
                { value: 'step', label: 'Step' },
                { value: 'smoothstep', label: 'Smooth step' },
              ]}
              onChange={(routing) => onEdgeData(singleEdge.id, { routing })}
            />
          </Field>
          <Field label="Stroke">
            <ColorPicker
              label="Edge stroke"
              value={singleEdge.data?.stroke ?? '#00000000'}
              onChange={(stroke) =>
                onEdgeData(singleEdge.id, { stroke }, `edge-stroke-${singleEdge.id}`)
              }
            />
          </Field>
          <Field label={`Width · ${singleEdge.data?.strokeWidth ?? 1.5}px`}>
            <Slider
              aria-label="Edge width"
              value={[singleEdge.data?.strokeWidth ?? 1.5]}
              min={1}
              max={5}
              step={0.5}
              onValueChange={(value) => {
                const next = Array.isArray(value) ? value[0] : value;
                if (typeof next === 'number') {
                  onEdgeData(singleEdge.id, { strokeWidth: next }, `edge-width-${singleEdge.id}`);
                }
              }}
            />
          </Field>
        </>
      ) : selectedCount > 1 ? (
        <>
          <p className="text-sm font-medium">{selectedCount} nodes selected</p>
          <Field label="Align">
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  ['left', AlignStartVertical, 'Align left'],
                  ['centerX', AlignCenterVertical, 'Align centre horizontally'],
                  ['right', AlignEndVertical, 'Align right'],
                  ['top', AlignStartHorizontal, 'Align top'],
                  ['centerY', AlignCenterHorizontal, 'Align centre vertically'],
                  ['bottom', AlignEndHorizontal, 'Align bottom'],
                ] as const
              ).map(([mode, Icon, label]) => (
                <Tip key={mode} content={label}>
                  <Button
                    variant="outline"
                    size="icon-sm"
                    aria-label={label}
                    onClick={() => onAlign(mode)}
                  >
                    <Icon className="size-4" />
                  </Button>
                </Tip>
              ))}
            </div>
          </Field>
          <Field label="Distribute">
            <div className="flex gap-1">
              <Tip content="Distribute horizontally">
                <Button
                  variant="outline"
                  size="icon-sm"
                  aria-label="Distribute horizontally"
                  disabled={selectedCount < 3}
                  onClick={() => onAlign('distributeX')}
                >
                  <Columns3 className="size-4" />
                </Button>
              </Tip>
              <Tip content="Distribute vertically">
                <Button
                  variant="outline"
                  size="icon-sm"
                  aria-label="Distribute vertically"
                  disabled={selectedCount < 3}
                  onClick={() => onAlign('distributeY')}
                >
                  <Rows3 className="size-4" />
                </Button>
              </Tip>
            </div>
          </Field>
          <Button variant="outline" size="sm" onClick={onGroup}>
            <Group className="size-4" /> Group selection
          </Button>
        </>
      ) : (
        <>
          {/* Nothing selected: diagram properties, not an empty panel. */}
          <p className="text-sm font-medium">Diagram</p>
          <p className="text-xs text-muted-foreground">
            {nodeCount} {nodeCount === 1 ? 'node' : 'nodes'} · {edgeCount}{' '}
            {edgeCount === 1 ? 'edge' : 'edges'}
            {nodeCount === 0 ? ' — add a shape from the palette to start.' : ''}
          </p>
          <Field label="Flow direction (Mermaid)">
            <OptionSelect<Direction>
              ariaLabel="Flow direction"
              value={direction}
              options={[
                { value: 'TD', label: 'Top to bottom' },
                { value: 'LR', label: 'Left to right' },
                { value: 'RL', label: 'Right to left' },
                { value: 'BT', label: 'Bottom to top' },
              ]}
              onChange={onDirectionChange}
            />
          </Field>
          <Button variant="outline" size="sm" disabled={nodeCount === 0} onClick={onAutoLayout}>
            <WandSparkles className="size-4" /> Auto-layout
          </Button>
          <Field label="Canvas">
            <div className="flex flex-col gap-1">
              {(
                [
                  ['grid', 'Grid', Grid3x3],
                  ['snap', 'Snap to grid', Magnet],
                  ['minimap', 'Minimap', MapIcon],
                ] as const
              ).map(([key, label, Icon]) => (
                <Button
                  key={key}
                  variant={prefs[key] ? 'secondary' : 'ghost'}
                  size="sm"
                  aria-pressed={prefs[key]}
                  className="justify-start"
                  onClick={() => onPrefsChange({ ...prefs, [key]: !prefs[key] })}
                >
                  <Icon className="size-4" /> {label}
                  <span className="ml-auto text-xs text-muted-foreground">
                    {prefs[key] ? 'On' : 'Off'}
                  </span>
                </Button>
              ))}
            </div>
          </Field>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Click or drag shapes from the palette. Drag between the dots on a shape to connect, drag
            an edge end to reconnect, double-click a shape or edge to rename. Shift-click or drag
            with Shift for multi-select; ⌘D duplicates, ⌘C/⌘V copy and paste.
          </p>
        </>
      )}
      {(singleNode || singleEdge || selectedCount > 1) && (
        <div className="mt-auto flex gap-1 pt-2">
          {selectedCount > 0 && (
            <Button variant="outline" size="sm" className="flex-1" onClick={onDuplicate}>
              <CopyPlus className="size-4" /> Duplicate
            </Button>
          )}
          <Button variant="destructive" size="sm" className="flex-1" onClick={onDelete}>
            <Trash2 className="size-4" /> Delete
          </Button>
        </div>
      )}
    </div>
  );
}
