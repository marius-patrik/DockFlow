import '@xyflow/react/dist/style.css';
import {
  Background,
  BackgroundVariant,
  ConnectionMode,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  reconnectEdge,
  useEdgesState,
  useNodesState,
  useReactFlow,
} from '@xyflow/react';
import { CopyPlus, Group, Trash2, Ungroup, WandSparkles } from 'lucide-react';
import {
  type DragEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Copy, Redo, Undo, X } from '@/components/AnimatedIcon';
import { DiagramEdgeView } from '@/components/diagram/DiagramEdgeView';
import { DiagramNodeView } from '@/components/diagram/DiagramNodeView';
import { dashArray } from '@/components/diagram/dash-array';
import {
  type DEdge,
  type DNode,
  type EdgeData,
  EditorContext,
  type EditorContextValue,
  loadPrefs,
  type NodeData,
  type VisualPrefs,
} from '@/components/diagram/diagram-types';
import { DIAGRAM_VISUAL_CSS } from '@/components/diagram/diagram-visual-css';
import { fromRf } from '@/components/diagram/from-rf';
import { Inspector } from '@/components/diagram/Inspector';
import { marker } from '@/components/diagram/marker';
import { Palette } from '@/components/diagram/Palette';
import { toRfEdges } from '@/components/diagram/to-rf-edges';
import { toRfNodes } from '@/components/diagram/to-rf-nodes';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { readClipboardText, writeClipboardText } from '@/lib/clipboard';
import { useContextActions } from '@/lib/context-target';
import {
  type DiagramEdge,
  type DiagramNode,
  type Direction,
  defaultNodeSize,
  layoutModel,
  newNodeId,
  PALETTE_SHAPES,
  type ShapeKind,
  type VisualModel,
} from '@/lib/diagram-model';
import { omitUndefined } from '@/lib/omit-undefined';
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

const nodeTypes = { diagram: DiagramNodeView };
const edgeTypes = { diagram: DiagramEdgeView };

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
            return omitUndefined({
              ...node,
              parentId: parent?.parentId,
              position: { x: absolute.x - grandAbsolute.x, y: absolute.y - grandAbsolute.y },
            });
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
    const group: DNode = omitUndefined({
      id: groupId,
      type: 'diagram' as const,
      position: { x: minX - parentAbsolute.x, y: minY - parentAbsolute.y },
      width,
      height,
      parentId,
      selected: true,
      data: { label: 'Group', shape: 'group' as const },
    });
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
          ? omitUndefined({
              ...node,
              parentId: group.parentId,
              position: {
                x: groupAbsolute.x + node.position.x - parentAbsolute.x,
                y: groupAbsolute.y + node.position.y - parentAbsolute.y,
              },
              selected: true,
            })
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
        return omitUndefined({
          ...edge,
          data,
          markerStart: data.arrow === 'both' ? marker('arrow', data.stroke) : undefined,
          markerEnd: marker(data.arrow, data.stroke),
          style: omitUndefined({
            stroke: data.stroke ?? 'var(--muted-foreground)',
            strokeWidth: data.strokeWidth ?? 1.5,
            strokeDasharray: dashArray(data.line),
          }),
        });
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
