import { animatePanelOrigin } from '@/lib/motion-origin/animate-panel-origin';
import { findPanelMotionTarget } from '@/lib/motion-origin/find-panel-motion-target';
import { closingPanels } from './panels';
import { recordClosedEditor } from './panels-record-closed-editor';
import { api } from './set-api';
import { syncStore } from './sync-store';

export function closePanelById(id: string) {
  if (closingPanels.has(id)) return;
  const panel = api?.getPanel(id);
  if (!panel) return;
  recordClosedEditor(panel);
  const finish = () => {
    closingPanels.delete(id);
    panel.api.close();
    syncStore();
  };
  // Closing reverses the opening path (UX §9): the panel shrinks back
  // into its tab (or pinned button). Inactive/hidden panels and
  // reduced motion close instantly inside animatePanelOrigin.
  const { element, returnRect } = findPanelMotionTarget(id);
  if (!element || !panel.api.isActive) {
    finish();
    return;
  }
  closingPanels.add(id);
  animatePanelOrigin({ element, origin: returnRect, direction: 'exit', onDone: finish });
}
