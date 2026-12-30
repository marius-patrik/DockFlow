import { Redo2, Save, Undo2 } from 'lucide-react';
import { RotateCcw } from '@/components/AnimatedIcon';
import { toast } from '@/components/ui/toast';
import i18n from '@/i18n';
import { resetLayout, saveLayout, stepLayoutArrangement } from '@/lib/layout';
import type { ToolbarAction } from '@/lib/toolbar';
import { shortcutLabel } from './scoped-action-lists-shortcut-label';

/** Step through layout history (UX §12 time machine) and apply it. */
function stepLayout(direction: -1 | 1) {
  const position = stepLayoutArrangement(direction);
  toast.add({
    title: position
      ? i18n.t('dataLoss.layoutRestored')
      : i18n.t(direction < 0 ? 'dataLoss.layoutNoEarlier' : 'dataLoss.layoutNoLater'),
  });
}

/** Layout submenu actions (save / history / reset / edit shell layout). */
export function buildLayoutActions(editLayoutAction: ToolbarAction): ToolbarAction[] {
  return [
    {
      id: 'layout.save',
      label: 'Save layout',
      icon: Save,
      shortcut: shortcutLabel('view.save-layout'),
      onSelect: () => {
        saveLayout();
        toast.add({ title: 'Layout saved', description: 'Synced to your account.' });
      },
    },
    {
      id: 'layout.undo',
      label: i18n.t('dataLoss.layoutUndo'),
      icon: Undo2,
      onSelect: () => stepLayout(-1),
    },
    {
      id: 'layout.redo',
      label: i18n.t('dataLoss.layoutRedo'),
      icon: Redo2,
      onSelect: () => stepLayout(1),
    },
    {
      id: 'layout.reset',
      label: 'Reset layout (close all)',
      icon: RotateCcw,
      shortcut: shortcutLabel('view.reset-layout'),
      onSelect: () => {
        resetLayout();
        toast.add({ title: 'Layout reset — workspace empty' });
      },
    },
    { ...editLayoutAction, separatorBefore: true },
  ];
}
