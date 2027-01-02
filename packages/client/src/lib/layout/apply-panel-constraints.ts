/**
 * Apply a panel's minimum-size constraints (#1842) to the Dockview
 * object that actually enforces them: the panel's group.
 *
 * `panel.api.setConstraints(...)` is a no-op in dockview 8.11.1:
 * `DockviewPanel` never subscribes to its api's
 * `onDidConstraintsChangeInternal`, so the request is fired into the
 * void and the group keeps Dockview's built-in 100px minimum (a panel
 * could still be sash-dragged or restored to a 100px strip). The
 * group is the gridview panel the sash resizes; its
 * `api.setConstraints` records explicit constraints, re-clamps a
 * restored narrow group immediately, and bounds every later sash
 * drag. Measured in a headless Dockview harness: panel-api call left
 * a 100px strip at 100px, group-api call re-clamped it to the 240px
 * token and a sash drag past the minimum stopped at 240px.
 */

import {
  type PanelConstraints,
  type PanelLocation,
  type PanelMinTokens,
  panelConstraints,
} from '@/lib/layout/panel-constraints';

/** Structural slice of `DockviewPanelApi` this needs. */
export interface PanelConstraintTarget {
  location: PanelLocation;
  group: {
    id: string;
    api: { setConstraints: (constraints: PanelConstraints) => void };
  };
}

export function applyPanelConstraints(
  panel: PanelConstraintTarget,
  tokens: PanelMinTokens,
): PanelConstraints {
  const constraints = panelConstraints(panel.location, tokens);
  panel.group.api.setConstraints(constraints);
  return constraints;
}
