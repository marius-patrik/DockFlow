/** Extracted from ../DiagramVisualEditor.tsx (ratchet split): diagram nodes, edges, layout and editing hook. Behavior preserved verbatim. */

import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { readClipboardText, writeClipboardText } from '@dockflow/lib/clipboard';
import { toast } from '@dockflow/lib/components/ui/toast';
import { omitUndefined } from '@dockflow/lib/omit-undefined';
import { nextDiagramSelection } from '@dockflow/plugin-diagram/functions/diagram/next-diagram-selection';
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
} from '@dockflow/plugin-diagram/functions/diagram-model';
import {
  type DiagramSnapGuide,
  diagramSnapGuides,
} from '@dockflow/plugin-diagram/functions/diagram-snap-guides';
import { useEdgesState, useNodesState, useReactFlow } from '@xyflow/react';
import {
  type DragEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { absolutePosition } from '../diagram/absolute-position';
import { dashArray } from '../diagram/dash-array';
import {
  type DEdge,
  type DNode,
  type EdgeData,
  type EditorContextValue,
  loadPrefs,
  type NodeData,
  type VisualPrefs,
} from '../diagram/diagram-types';
import { fromRf } from '../diagram/from-rf';
import { isTypingTarget } from '../diagram/is-typing-target';
import { marker } from '../diagram/marker';
import { toRfEdges } from '../diagram/to-rf-edges';
import { toRfNodes } from '../diagram/to-rf-nodes';
import { useDiagramContributions } from '../diagram/use-diagram-contributions';

export interface DiagramVisualEditorProps {
  model: VisualModel;
  warnings: string[];
  onModelChange: (model: VisualModel) => void;
  /** FlowPanel registers a flush so export/mode-switch never use stale code. */
  registerFlush: (flush: (() => void) | null) => void;
  onOpenCode: () => void;
  /** Real-time cursor room (row 79): same diagram = same key. */
  documentKey?: string;
  peerName?: string;
}

export function useDiagramVisualEditor({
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
  const [connectSourceId, setConnectSourceId] = useState<string | null>(null);
  const [snapGuides, setSnapGuides] = useState<DiagramSnapGuide[]>([]);
  const [statusKey, setStatusKey] = useState<string | null>(null);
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
      writeScopedMirror('dockflow-diagram-visual-prefs', JSON.stringify(prefs));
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
    [mutate],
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
    fireAndForget(
      'write diagram clipboard text',
      writeClipboardText(`dockflow-diagram-selection:${JSON.stringify(payload)}`, {
        source: 'Diagram selection',
      }),
    );
    toast.add({ title: `Copied ${payload.nodes.length} node(s)` });
  }, [currentModel, selectedNodes]);

  const pasteSelection = useCallback(async () => {
    let payload = internalClipboard.current;
    if (!payload) {
      const text = await readClipboardText({ quiet: true });
      if (text?.startsWith('dockflow-diagram-selection:')) {
        try {
          payload = JSON.parse(text.slice('dockflow-diagram-selection:'.length)) as typeof payload;
        } catch (error) {
          ignoreCaughtError(
            'parse diagram clipboard selection',
            error,
            'foreign clipboard text pastes nothing',
          );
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
    fireAndForget('paste diagram selection', pasteSelection());
  }, [copySelection, pasteSelection]);

  const groupSelection = useCallback(() => {
    if (selectedNodes.length < 2) return;
    const parentId = selectedNodes[0]?.parentId;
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
  }, [mutate, selectedNodes]);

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
  }, [mutate, selectedNodes]);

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
        if (!first || !last) return;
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
      setStatusKey(
        mode === 'distributeX' || mode === 'distributeY'
          ? 'panelUx.diagramDistributed'
          : 'panelUx.diagramAligned',
      );
    },
    [mutate, selectedNodes],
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

  useDiagramContributions({
    nodes,
    edges,
    selectedNodes,
    selectedEdges,
    setNodes,
    setEditingNodeId,
    prefs,
    setPrefs,
    canUndo,
    canRedo,
    undo,
    redo,
    copySelection,
    pasteSelection,
    duplicateSelection,
    deleteSelection,
    deleteByIds,
    groupSelection,
    ungroupSelection,
    autoLayout,
  });

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (isTypingTarget()) return;
    const mod = event.metaKey || event.ctrlKey;
    const key = event.key.toLowerCase();
    // Keyboard model (§20 Diagram): Tab selects, Enter labels (or
    // completes an armed connection), C arms connect, Esc cancels.
    if (key === 'tab') {
      event.preventDefault();
      const nextId = nextDiagramSelection(
        nodesRef.current.map((node) => node.id),
        selectedNodes[0]?.id ?? null,
        event.shiftKey ? -1 : 1,
      );
      if (nextId) {
        setNodes((current) => current.map((node) => ({ ...node, selected: node.id === nextId })));
        setEdges((current) => current.map((edge) => ({ ...edge, selected: false })));
      }
      return;
    }
    if (key === 'escape' && connectSourceId) {
      event.preventDefault();
      setConnectSourceId(null);
      setStatusKey(null);
      return;
    }
    if (!mod && key === 'c' && selectedNodes.length === 1) {
      event.preventDefault();
      const target = selectedNodes[0];
      if (!target) return;
      setConnectSourceId(target.id);
      setStatusKey('panelUx.diagramConnectArmed');
      return;
    }
    if (key === 'enter' || key === 'f2') {
      const target = selectedNodes[0];
      if (!target) return;
      event.preventDefault();
      if (connectSourceId && connectSourceId !== target.id) {
        const edge: DEdge = {
          id: `e-${connectSourceId}-${target.id}-${Math.random().toString(36).slice(2, 7)}`,
          type: 'diagram',
          source: connectSourceId,
          target: target.id,
          reconnectable: true,
          interactionWidth: 24,
          markerEnd: marker('arrow'),
          style: { stroke: 'var(--muted-foreground)', strokeWidth: 1.5 },
          data: { line: 'solid', arrow: 'arrow', routing: 'bezier' },
        };
        mutate(nodesRef.current, [...edgesRef.current, edge]);
        setConnectSourceId(null);
        setStatusKey('panelUx.diagramConnected');
      } else if (key === 'enter' || key === 'f2') {
        setEditingNodeId(target.id);
      }
      return;
    }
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
      fireAndForget('paste diagram selection', pasteSelection());
    } else if (mod && key === 'a') {
      event.preventDefault();
      setNodes((current) => current.map((node) => ({ ...node, selected: true })));
      setEdges((current) => current.map((edge) => ({ ...edge, selected: true })));
    } else if (key === 'tab') {
      event.preventDefault();
      const nextId = nextDiagramSelection(
        nodesRef.current.map((node) => node.id),
        selectedNodes[0]?.id ?? null,
        event.shiftKey ? -1 : 1,
      );
      if (nextId) {
        setNodes((current) => current.map((node) => ({ ...node, selected: node.id === nextId })));
        setEdges((current) => current.map((edge) => ({ ...edge, selected: false })));
      }
    } else if ((key === 'enter' || key === 'f2') && selectedNodes.length === 1) {
      event.preventDefault();
      const only = selectedNodes[0];
      if (only) setEditingNodeId(only.id);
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

  const onNodeDrag = (_event: unknown, dragged: DNode) => {
    const all = nodesRef.current;
    const box = (node: DNode) => {
      const absolute = absolutePosition(node, all);
      return {
        x: absolute.x,
        y: absolute.y,
        width: node.width ?? 140,
        height: node.height ?? 52,
      };
    };
    setSnapGuides(
      diagramSnapGuides(box(dragged), all.filter((node) => node.id !== dragged.id).map(box)),
    );
  };
  const clearSnapGuides = () => setSnapGuides([]);

  const singleNode = selectedNodes.length === 1 ? (selectedNodes[0] ?? null) : null;
  const singleEdge =
    selectedEdges.length === 1 && selectedNodes.length === 0 ? (selectedEdges[0] ?? null) : null;
  return {
    nodes,
    setNodes,
    onNodesChangeBase,
    edges,
    onEdgesChangeBase,
    direction,
    setDirection,
    prefs,
    setPrefs,
    setEditingNodeId,
    setEditingEdgeId,
    warningsDismissed,
    setWarningsDismissed,
    wrapperRef,
    nodesRef,
    edgesRef,
    currentModel,
    commit,
    commitSoon,
    flush,
    mutate,
    selectedNodes,
    addNode,
    deleteByIds,
    deleteSelection,
    duplicateSelection,
    groupSelection,
    ungroupSelection,
    alignSelection,
    autoLayout,
    updateNodeData,
    updateEdgeData,
    editorContext,
    onKeyDown,
    onDrop,
    onNodeDrag,
    clearSnapGuides,
    snapGuides,
    statusKey,
    singleNode,
    singleEdge,
    warnings,
    onOpenCode,
  };
}
