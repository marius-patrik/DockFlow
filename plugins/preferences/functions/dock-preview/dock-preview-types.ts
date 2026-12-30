import type {
  PinnedActivityBarSide,
  PinnedDockAlign,
  PinnedDockPosition,
  PinnedPlacement,
} from '@dockflow/lib/pinned-placement';

/** Raw settings snapshot the preview resolves from. Every field is the
 * stored value as-is; resolution clamps/defaults exactly like the
 * live surfaces, so junk previews as the shell would render it. */
export interface DockPreviewInput {
  placement: unknown;
  dockPosition: unknown;
  dockAlign: unknown;
  dockOffset: unknown;
  dockSize: unknown;
  dockMagnification: unknown;
  dockMagnificationScale: unknown;
  dockAutoHide: unknown;
  dockShowLabels: unknown;
  dockRunningIndicator: unknown;
  dockShowSettings: unknown;
  activityBarSide: unknown;
  activityBarAlign: unknown;
  activityBarStartButton: unknown;
  activityBarLabels: unknown;
  /** Miniature scale: stage pixels per real pixel. Default 0.6. */
  scale?: number;
}

export type DockPreviewEdge = 'bottom' | 'left' | 'right' | 'top';

/** Resolved miniature model: everything the stage renderer needs,
 * already scaled to stage pixels. */
export interface DockPreviewModel {
  placement: PinnedPlacement;
  orientation: 'horizontal' | 'vertical' | 'none';
  /** Edge the surface sits on; null when hidden. */
  edge: DockPreviewEdge | null;
  align: PinnedDockAlign;
  /** Scaled distance from the stage edge (floating dock only). */
  offsetPx: number;
  /** Unscaled effective values, for the caption readout. */
  dockPosition: PinnedDockPosition;
  dockOffset: number;
  dockSize: number;
  activityBarSide: PinnedActivityBarSide;
  /** Scaled button box + icon size in stage pixels. */
  buttonPx: number;
  iconPx: number;
  showLabels: boolean;
  showIndicator: boolean;
  showSettings: boolean;
  showStartButton: boolean;
  /** Hover magnification factor; 1 means magnification is off. */
  magnificationScale: number;
  autoHide: boolean;
}

/** One caption fact: stable key for localisation + display value. */
export interface DockPreviewCaptionFact {
  key: 'placement' | 'position' | 'align' | 'offset' | 'size' | 'magnification' | 'autoHide';
  value: string;
}
