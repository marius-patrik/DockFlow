import type { ClipboardContextProvider } from '@/lib/clipboard';
import { type ContextTarget, type MenuContext } from '@/lib/context-target';

/** One captured right-click: where, what was clicked, clipboard state. */
export interface MenuState {
  x: number;
  y: number;
  context: MenuContext;
  targetInfo: ContextTarget;
  provider: ClipboardContextProvider | null;
  editable: HTMLElement | null;
  selection: string;
  selectionHtml: string;
  sensitive: boolean;
  target: HTMLElement | null;
}
