import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { requestConfirm } from '@dockflow/lib/confirm/request-confirm';
import { fetchAllIllustratorPages } from '@dockflow/lib/fetch-all-illustrator-pages';
import { readSyncedSetting } from '@dockflow/lib/profile-sync/read-synced-setting';
import { ILLUSTRATOR_WORKSPACE_SETTINGS_KEY } from '@dockflow/lib/profile-sync/synced-setting-keys';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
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
  pushVectorHistory,
  VECTOR_PREFERENCES_EVENT,
  VECTOR_WORKSPACE_STORAGE_KEY,
  vectorPerformance,
} from '../functions/illustrator/preferences';
import { resolveVectorBlackDisplay } from '../functions/illustrator/resolve-vector-black-display';
import type { AnchorRef, ClipboardPayload } from '../functions/illustrator/selection';
import type { BoundsHandle, TransformSpec } from '../functions/illustrator/selection-transform';
import type { ShapeWidget } from '../functions/illustrator/shape-widgets';
import type { ShapeSpec } from '../functions/illustrator/shapes';
import { effectiveLayerState } from '../functions/illustrator/structure';
import type { SymbolismTool } from '../functions/illustrator/symbols';
import type { WarpBrushTool } from '../functions/illustrator/warp-brush';
import { parseIllustratorWorkspaceSettings } from '../functions/illustrator/workspace-settings';
import type { WarpBrushOptions } from './illustrator/EffectsPanel';
import { defaultPaintOptions, type PaintOptions } from './illustrator/PaintPanel';
import type { IsolationState } from './illustrator/use-vector-slice5';
import { IllustratorRenderer, type ViewTransform } from './illustrator/webgpu-renderer';
import { getVectorHost } from './vector-host/get-vector-host';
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

export const STORAGE_KEY = 'dockflow:illustrator:document';
