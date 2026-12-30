import { animatePanelOrigin } from '@/lib/motion-origin/animate-panel-origin';
import { findPanelMotionTarget } from '@/lib/motion-origin/find-panel-motion-target';
import { takeMotionOrigin } from '@/lib/motion-origin/take-motion-origin';

/** An already-mounted panel revealed from its dock icon/tab grows
 * from that control (UX §9); no fresh origin, no animation. */
export function animatePanelEnterFromOrigin(id: string) {
  const origin = takeMotionOrigin(id);
  if (!origin) return;
  requestAnimationFrame(() => {
    const { element } = findPanelMotionTarget(id);
    if (element) animatePanelOrigin({ element, origin, direction: 'enter' });
  });
}
