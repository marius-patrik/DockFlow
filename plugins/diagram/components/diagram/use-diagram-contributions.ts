import { Copy, Redo, Undo } from '@dockflow/lib/components/AnimatedIcon';
import { useContextActions } from '@dockflow/lib/context-target';
import { useToolbarContributions } from '@dockflow/lib/toolbar';
import { useToolbarFocus } from '@dockflow/lib/toolbar-focus';
import { CopyPlus, Group, Trash2, Ungroup, WandSparkles } from 'lucide-react';
import type { Dispatch, SetStateAction } from 'react';
import { Copy, Redo, Undo } from '@/components/AnimatedIcon';
import type { DEdge, DNode, VisualPrefs } from '@/components/diagram/diagram-types';
import { isTypingTarget } from '@/components/diagram/is-typing-target';
import { useContextActions } from '@/lib/use-context-actions';
import { useToolbarContributions } from '@/lib/use-toolbar-contributions';
import { useToolbarFocus } from '@/lib/use-toolbar-focus';

export interface DiagramContributionsParams {
  nodes: DNode[];
  edges: DEdge[];
  selectedNodes: DNode[];
  selectedEdges: DEdge[];
  setNodes: Dispatch<SetStateAction<DNode[]>>;
  setEditingNodeId: Dispatch<SetStateAction<string | null>>;
  prefs: VisualPrefs;
  setPrefs: Dispatch<SetStateAction<VisualPrefs>>;
  canUndo: boolean;
  canRedo: boolean;
  undo: () => void;
  redo: () => void;
  copySelection: () => void;
  pasteSelection: () => Promise<void>;
  duplicateSelection: () => void;
  deleteSelection: () => void;
  deleteByIds: (nodeIds: Set<string>, edgeIds: Set<string>) => void;
  groupSelection: () => void;
  ungroupSelection: () => void;
  autoLayout: () => void;
}

/**
 * Diagram editor contributions: target-aware context actions for
 * node/edge right-clicks, the selected node/edge as global-toolbar
 * focus target, and the panel's Edit/View menus, actions, context
 * actions and status readout (ADR-0026). Extracted verbatim from
 * DiagramVisualEditor; behaviour identical.
 */
export function useDiagramContributions(params: DiagramContributionsParams) {
  const {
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
  } = params;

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
          onSelect: () => (isTypingTarget() ? document.execCommand('undo') : undo()),
        },
        {
          id: 'edit.redo',
          label: 'Redo',
          icon: Redo,
          disabled: !canRedo,
          onSelect: () => (isTypingTarget() ? document.execCommand('redo') : redo()),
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
}
