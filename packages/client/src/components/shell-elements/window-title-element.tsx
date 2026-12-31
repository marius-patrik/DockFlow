import { panelTitle } from '@/lib/layout';
import { useSetting } from '@/lib/use-setting';
import { resolveWindowTitleText } from '@/lib/window-title/resolve-window-title-text';
import { activeFilePathFromPanelId } from '@/store/active-file-path-from-panel-id';
import { useAppStore } from '@/store/app-store';
import type { ShellElementProps } from './part-01';

/** Window title text (STYLING-ENGINE §L): the `window.title` template
 *  expanded live, else the active panel name. Alignment/font/colour are
 *  --window-title-* theme vars consumed in index.css; the element grows
 *  by default so centre alignment is meaningful in a bar. */
export function WindowTitleElement({ region }: ShellElementProps) {
  const template = useSetting<unknown>('window.title');
  const activePanelId = useAppStore((state) => state.activePanelId);
  const text = resolveWindowTitleText({
    template,
    activeFilePath: activeFilePathFromPanelId(activePanelId),
    activePanelTitle: activePanelId ? panelTitle(activePanelId) : null,
  });
  return (
    <span
      data-window-title=""
      className={region === 'sidebar' ? 'px-(--tab-spacing) py-1' : undefined}
    >
      <span className="block truncate">{text}</span>
    </span>
  );
}
