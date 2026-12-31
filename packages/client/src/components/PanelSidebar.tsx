import type { ReactNode } from 'react';

export const PANEL_SIDEBAR_WIDTHS_KEY = 'general.panelSidebarWidths';

export type Widths = Record<string, number>;

export interface PanelSidebarProps {
  /** Stable persistence id, e.g. `document`, `music`, `blender-properties`. */
  id: string;
  /** Which edge of the panel the sidebar sits on; the handle is opposite. */
  side?: 'left' | 'right';
  defaultWidth?: number;
  minWidth?: number;
  maxWidth?: number;
  className?: string;
  children: ReactNode;
}
