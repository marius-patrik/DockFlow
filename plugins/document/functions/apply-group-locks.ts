import type { ContentControl } from './content-controls';
import { normalizeContentControl } from './normalize-content-control';

/** Group locks OR-propagate to every descendant. */
export function applyGroupLocks(control: ContentControl): ContentControl {
  const next = normalizeContentControl(control);
  const propagate = (node: ContentControl, locks: ContentControl): ContentControl => ({
    ...node,
    lockContent: node.lockContent || locks.lockContent,
    lockDeletion: node.lockDeletion || locks.lockDeletion,
    cannotDelete: node.cannotDelete || locks.cannotDelete,
    children: node.children.map((child) =>
      propagate(child, {
        ...locks,
        lockContent: locks.lockContent || node.lockContent,
        lockDeletion: locks.lockDeletion || node.lockDeletion,
        cannotDelete: locks.cannotDelete || node.cannotDelete,
      }),
    ),
  });
  return propagate(next, next);
}
