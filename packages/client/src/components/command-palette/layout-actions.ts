import {
  ClipboardList,
  Columns2,
  Keyboard,
  PanelBottom,
  PanelLeft,
  PictureInPicture2,
  Rows2,
  Save,
} from 'lucide-react';
import { Maximize2, RotateCcw, X } from '@/components/AnimatedIcon';
import { toast } from '@/components/ui/toast';
import { openClipboardManager } from '@/lib/clipboard';
import {
  closeActivePanel,
  floatActivePanel,
  maximizeActivePanel,
  resetLayout,
  saveLayout,
  splitPanel,
  toggleSecondaryPanel,
  toggleSecondarySidebar,
} from '@/lib/layout';
import { runCommandById } from '@/lib/run-command-by-id';
import { useAppStore } from '@/store/app-store';

/** Layout/shell actions offered by the command palette. */
export function paletteLayoutActions() {
  return [
    {
      label: 'Edit shell layout',
      icon: Maximize2,
      action: () => useAppStore.getState().setShellEditMode(true),
    },
    { label: 'Split right', icon: Columns2, action: () => splitPanel('right') },
    { label: 'Split below', icon: Rows2, action: () => splitPanel('below') },
    { label: 'Float panel', icon: PictureInPicture2, action: floatActivePanel },
    { label: 'Maximize / restore panel', icon: Maximize2, action: maximizeActivePanel },
    { label: 'Close active panel', icon: X, action: closeActivePanel },
    { label: 'Toggle secondary panel', icon: PanelBottom, action: toggleSecondaryPanel },
    { label: 'Toggle secondary sidebar', icon: PanelLeft, action: toggleSecondarySidebar },
    { label: 'Clipboard history', icon: ClipboardList, action: openClipboardManager },
    {
      label: 'Keyboard shortcuts',
      icon: Keyboard,
      action: () => runCommandById('help.shortcuts'),
    },
    {
      label: 'Save layout',
      icon: Save,
      action: () => {
        saveLayout();
        toast.successCopy({ done: 'Layout saved', detail: 'Synced to your account' });
      },
    },
    {
      label: 'Reset layout (close all)',
      icon: RotateCcw,
      action: () => {
        resetLayout();
        toast.add({ title: 'Layout reset — workspace empty' });
      },
    },
  ];
}
