import type { IDockviewPanelHeaderProps } from 'dockview-react';
import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { PANEL_ICONS } from '@/components/panel-icons';
import { Tip } from '@/components/Tip';
import { FileTypeIcon } from '@/lib/file-icons';
import type { PanelId } from '@/lib/layout';
import { getSettingsValues } from '@/lib/settings';
import { useAppStore } from '@/store/app-store';

/**
 * Custom Dockview tab renderer for every panel: panel icon (or file icon for
 * editor:<path> tabs) + title + close button, respecting the
 * appearance.tabDisplay setting (icon | icon-text | text). Icon-only keeps a
 * tooltip and the editor dirty dot.
 */
export function DockviewTab(props: IDockviewPanelHeaderProps<{ path?: string }>) {
  const tabDisplay = useAppStore((state) => state.tabDisplay);
  const [title, setTitle] = useState(props.api.title ?? props.api.id);

  useEffect(() => {
    setTitle(props.api.title ?? props.api.id);
    const disposable = props.api.onDidTitleChange((event) => setTitle(event.title));
    return () => disposable.dispose();
  }, [props.api]);

  const filePath = props.api.id.startsWith('editor:')
    ? props.api.id.slice('editor:'.length)
    : (props.params?.path ?? null);
  const dirty = useAppStore((state) => (filePath ? Boolean(state.dirtyFiles[filePath]) : false));
  const PanelIcon = PANEL_ICONS[props.api.id as PanelId];
  const showIcon = tabDisplay !== 'text';
  const showText = tabDisplay !== 'icon';
  const label = filePath ? (filePath.split('/').pop() ?? filePath) : title;

  return (
    <Tip content={filePath ?? label}>
      <div className="group/tab flex h-full items-center gap-1.5 pr-1 pl-2.5">
        {showIcon ? (
          filePath ? (
            <FileTypeIcon name={label} className="size-3.5" />
          ) : PanelIcon ? (
            <PanelIcon size={14} />
          ) : null
        ) : null}
        {showText ? <span className="max-w-40 truncate">{label}</span> : null}
        <span className="relative flex size-4 shrink-0 items-center justify-center">
          {dirty ? (
            <span className="size-2 rounded-full bg-foreground/70 group-hover/tab:hidden" />
          ) : null}
          <button
            type="button"
            aria-label={`Close ${label}`}
            className={`rounded-sm p-0.5 hover:bg-accent ${dirty ? 'hidden group-hover/tab:block' : ''}`}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              if (
                dirty &&
                getSettingsValues()['general.confirmCloseDirty'] !== false &&
                !window.confirm(`Close ${label} with unsaved changes?`)
              ) {
                return;
              }
              props.api.close();
            }}
          >
            <X className="size-3" />
          </button>
        </span>
      </div>
    </Tip>
  );
}
