import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type {
  ArrowKind,
  EdgeLine,
  EdgeRouting,
  ShapeKind,
} from '@dockflow/plugin-diagram/functions/diagram-model';
import { type Edge, type Node, Position } from '@xyflow/react';
import { createContext } from 'react';
export interface NodeData extends Record<string, unknown> {
  label: string;
  shape: ShapeKind;
  fill?: string | undefined;
  stroke?: string | undefined;
  textColor?: string | undefined;
  fontSize?: number | undefined;
}

export interface EdgeData extends Record<string, unknown> {
  label?: string | undefined;
  line: EdgeLine;
  arrow: ArrowKind;
  routing: EdgeRouting;
  stroke?: string | undefined;
  strokeWidth?: number | undefined;
}

export type DNode = Node<NodeData, 'diagram'>;
export type DEdge = Edge<EdgeData, 'diagram'>;

export const SIDES = [
  { id: 'top', position: Position.Top },
  { id: 'right', position: Position.Right },
  { id: 'bottom', position: Position.Bottom },
  { id: 'left', position: Position.Left },
] as const;

export interface EditorContextValue {
  editingNodeId: string | null;
  editingEdgeId: string | null;
  setEditingNodeId: (id: string | null) => void;
  setEditingEdgeId: (id: string | null) => void;
  commitNodeLabel: (id: string, label: string) => void;
  commitEdgeLabel: (id: string, label: string) => void;
}

export const EditorContext = createContext<EditorContextValue>({
  editingNodeId: null,
  editingEdgeId: null,
  setEditingNodeId: () => {},
  setEditingEdgeId: () => {},
  commitNodeLabel: () => {},
  commitEdgeLabel: () => {},
});

export interface VisualPrefs {
  grid: boolean;
  snap: boolean;
  minimap: boolean;
}

export function loadPrefs(): VisualPrefs {
  try {
    const raw = readScopedMirror('dockflow-diagram-visual-prefs');
    if (raw) return { grid: true, snap: true, minimap: true, ...JSON.parse(raw) };
  } catch (error) {
    ignoreCaughtError(
      'diagram visual prefs',
      error,
      'corrupt persisted prefs fall back to defaults',
    );
  }
  return { grid: true, snap: true, minimap: true };
}

export type AlignMode =
  'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom' | 'distributeX' | 'distributeY';
