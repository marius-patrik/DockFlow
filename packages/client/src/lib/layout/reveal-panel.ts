import type { DockviewApi } from 'dockview-react';
import { areaOfGroup } from './area-of-group';
import { areaState } from './area-state';
import { revealArea } from './reveal-area';

/** Reveal an existing panel where it lives, reopening its edge area
 * around it if needed (never moves the panel to another area). */
export function revealPanel(panel: NonNullable<ReturnType<DockviewApi['getPanel']>>) {
  const area = areaOfGroup(panel.group);
  if (area && areaState(area) !== 'open') revealArea(area);
  panel.api.setActive();
}
