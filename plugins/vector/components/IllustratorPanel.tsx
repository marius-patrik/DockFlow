import { useIllustratorFileOps } from './illustrator-file-ops';
import { useIllustratorFinish } from './illustrator-finish';
import { useIllustratorPointerDown } from './illustrator-pointer-down';
import { useIllustratorPointerMove } from './illustrator-pointer-move';
import { useIllustratorPointerUp } from './illustrator-pointer-up';
import { useIllustratorSelection } from './illustrator-selection';
import { useIllustratorToolbar } from './illustrator-toolbar';
import { IllustratorView } from './illustrator-view';
import { useIllustratorState } from './use-illustrator-state';

/** Illustrator-parity vector editor, slice 1 (.agents/notes/plans/illustrator-editor.md).
 * State, handlers and view live in the sibling illustrator-* files (ratchet
 * god-file split); stages chain in the original definition order, except the
 * finish/text stage runs before pointer-down, which calls its handlers. */
export function IllustratorPanel() {
  const state = useIllustratorState();
  const selection = useIllustratorSelection(state);
  const finish = useIllustratorFinish(selection);
  const pointerDown = useIllustratorPointerDown(finish);
  const pointerMove = useIllustratorPointerMove(pointerDown);
  const pointerUp = useIllustratorPointerUp(pointerMove);
  const fileOps = useIllustratorFileOps(pointerUp);
  const ctx = useIllustratorToolbar(fileOps);
  return <IllustratorView ctx={ctx} />;
}
