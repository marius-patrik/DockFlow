/** Plain-data rect in viewport px; the engine never touches the DOM. */
export interface ProbeRect {
  id: string;
  label: string;
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface ProbeRegion {
  id: string;
  label: string;
  /** Sibling flow direction: bars run 'x', the sidebar column 'y'. */
  axis: 'x' | 'y';
  rect: ProbeRect;
  elements: ProbeRect[];
}

export interface ProbeInput {
  /** Live `--shell-spacing` in px. */
  spacing: number;
  /** Live `--main-gap` in px. */
  mainGap: number;
  viewport: { width: number; height: number };
  regions: ProbeRegion[];
  /**
   * Shell root box (`[data-window-backdrop]`, the fixed-height app
   * frame), when present. It must fill the viewport exactly: any
   * inset is dead space on that window edge alone (a reserved root
   * scrollbar gutter measured 10px right vs 0px left, issue #1824).
   */
  shellRoot?: ProbeRect | undefined;
  /** `.dockflow-main-card` positioning box, when present. */
  mainCard?: ProbeRect | undefined;
  /**
   * Pinned surface (dock / activity bar) + its pinned-app buttons, when
   * present. `gap` is the surface's own spacing token in px
   * (`--dock-gap` / `--activitybar-gap`, which profiles pin away from
   * `--shell-spacing`); absent = shell spacing.
   */
  pinned?:
    | { kind: string; rect: ProbeRect; buttons: ProbeRect[]; gap?: number | undefined }
    | undefined;
  /** `general.pinnedDockOffset` setting, for the floating dock. */
  dockOffset?: number | undefined;
  /** Live `--min-target-size` in px; absent = target checks skipped. */
  minTargetSize?: number | undefined;
}

export type ProbeStatus = 'pass' | 'info' | 'warn' | 'fail';

export interface ProbeMeasurement {
  id: string;
  kind:
    | 'sibling-gap'
    | 'region-inset'
    | 'shell-inset'
    | 'main-inset'
    | 'dock-offset'
    | 'rail-pitch'
    | 'fractional'
    | 'target-size'
    | 'alignment'
    // Panel-interior constraints (measure-constraints.ts, #1867).
    | 'clipping'
    | 'overlap'
    | 'min-size'
    | 'centre-offset'
    | 'control-symmetry';
  label: string;
  /** Measured px (gap, inset, pitch, or fractional remainder). */
  value: number;
  expected: number;
  status: ProbeStatus;
  /** Line the overlay draws for this measurement. */
  segment: { x1: number; y1: number; x2: number; y2: number };
}
