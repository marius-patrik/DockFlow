import { panelIconId } from '@dockflow/lib/panel-ux/panel-icon-id';
import { tabHoverPreview } from '@dockflow/lib/panel-ux/tab-hover-preview';
import { resolveWorkbenchOptions } from '@dockflow/lib/workbench-options/resolve-workbench-options';
import { FileTypeIcon } from '@dockflow/plugin-explorer/components/file-icons';
import type { IDockviewPanelHeaderProps } from 'dockview-react';
import { Pin } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Lock, X } from '@/components/AnimatedIcon';
import { PANEL_ICONS } from '@/components/panel-icons';
import { Tip } from '@/components/Tip';
import { TruncatedText } from '@/components/TruncatedText';
import { Button } from '@/components/ui/button';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { requestConfirm } from '@/lib/confirm/request-confirm';
import { disambiguatedTabLabel } from '@/lib/disambiguated-tab-label';
import { closePanelById, keepEditorTabOpen, type PanelId } from '@/lib/layout';
import { useAppStore } from '@/store/app-store';
import { getSettingsValues } from '../lib/get-settings-values';
import { shouldCloseOnMiddleClick } from '../lib/should-close-on-middle-click';
import { useSetting } from '../lib/use-setting';

/**
 * Custom Dockview tab renderer for every panel: panel icon (or file icon for
 * editor:<path> tabs) + title + close button, respecting the
 * appearance.tabDisplay setting (icon | icon-text | text). Icon-only keeps a
 * tooltip and the editor dirty dot.
 */
export function DockviewTab(props: IDockviewPanelHeaderProps<{ path?: string }>) {
  const { t } = useTranslation();
  const tabDisplay = useAppStore((state) => state.tabDisplay);
  // Dockview does not re-render custom headers on active-panel change;
  // the store mirror (syncStore on onDidActivePanelChange) drives it.
  const isActive = useAppStore((state) => state.activePanelId === props.api.id);
  const [title, setTitle] = useState(props.api.title ?? props.api.id);
  const [labelClipped, setLabelClipped] = useState(false);

  useEffect(() => {
    setTitle(props.api.title ?? props.api.id);
    const disposable = props.api.onDidTitleChange((event) => setTitle(event.title));
    return () => disposable.dispose();
  }, [props.api]);

  const filePath = props.api.id.startsWith('editor:')
    ? props.api.id.slice('editor:'.length)
    : (props.params?.path ?? null);
  const dirty = useAppStore((state) => (filePath ? Boolean(state.dirtyFiles[filePath]) : false));
  const preview = useAppStore((state) => Boolean(filePath) && state.previewFile === filePath);
  const pinned = useAppStore((state) => state.pinnedPanelIds.includes(props.api.id));
  const readonly = useAppStore((state) =>
    filePath ? state.readonlyFiles.includes(filePath) : false,
  );
  const iconId = panelIconId(props.api.id);
  const PanelIcon = PANEL_ICONS[iconId as PanelId];
  const showIcon = tabDisplay !== 'text';
  const showText = tabDisplay !== 'icon';
  const labelFormat = resolveWorkbenchOptions({
    'workbench.editorLabelFormat': useSetting('workbench.editorLabelFormat'),
  }).editorLabelFormat;
  // Same-name files disambiguate by parent dirs (VS Code §6) under
  // the short label format; medium/long pass through in the helper.
  const openPaths = useAppStore((state) => state.panelIds)
    .map((id) =>
      id.startsWith('editor:')
        ? id.slice('editor:'.length)
        : id.startsWith('document:')
          ? id.slice('document:'.length)
          : id.startsWith('pdf:')
            ? id.slice('pdf:'.length)
            : null,
    )
    .filter((path): path is string => path !== null);
  const label = filePath ? disambiguatedTabLabel(filePath, openPaths, labelFormat) : title;

  const closeTab = async () => {
    if (
      dirty &&
      getSettingsValues()['general.confirmCloseDirty'] !== false &&
      !(await requestConfirm({
        title: t('confirmDialog.closeDirtyTitle', { label }),
        description: t('confirmDialog.closeDirtyBody', { label }),
        actionLabel: t('confirmDialog.closeAnyway'),
        destructive: true,
      }))
    ) {
      return;
    }
    // Terminal sessions do not survive panel close: warn first (§20).
    if (
      (props.api.id === 'terminal' || props.api.id.startsWith('terminal:')) &&
      !(await requestConfirm({
        title: t('panelUx.terminalCloseTitle'),
        description: t('panelUx.terminalCloseBody'),
        actionLabel: t('panelUx.terminalCloseAction'),
        destructive: true,
      }))
    ) {
      return;
    }
    closePanelById(props.api.id);
  };

  return (
    <Tip
      content={tabHoverPreview({
        label,
        // The tooltip never repeats a fully visible label; a clipped
        // or icon-only label is named here instead (the label's own
        // TruncatedText tooltip is off, so exactly one renders).
        labelVisible: showText && !labelClipped,
        path: filePath,
        dirty,
        unsavedLabel: t('panelUx.unsavedChanges'),
        pinned,
        pinnedLabel: t('panelUx.pinnedTab'),
        readonly,
        readonlyLabel: t('panelUx.readonlyTab'),
        preview,
        previewLabel: t('panelUx.previewTab'),
      })}
    >
      {/* gap-1.5 (6px) is set on the flex container itself: Dockview-
          React wraps this in .dv-react-part, so index.css must target
          .dockflow-tab-content (not .dv-tab > div, which is the
          wrapper) for padding; its unlayered --tab-spacing (6px) rule
          sets gap == padding-inline for uniform edge/icon/text/close
          spacing, and this utility remains the fallback. */}
      <div
        className="group/tab dockflow-tab-content flex h-full items-center gap-1.5"
        data-ctx-type="tab"
        data-ctx-panel-id={props.api.id}
        data-ctx-label={label}
        data-preview-tab={preview || undefined}
        data-pinned-tab={pinned || undefined}
        data-readonly-tab={readonly || undefined}
        role="tab"
        aria-selected={isActive}
        tabIndex={-1}
        onDoubleClick={() => {
          if (preview && filePath) keepEditorTabOpen(filePath);
        }}
        onMouseDown={(event) => {
          // Middle-click closes the tab (pinned tabs are spared);
          // preventDefault stops autoscroll/paste behaviours.
          if (!shouldCloseOnMiddleClick(event.button, pinned)) return;
          event.preventDefault();
          event.stopPropagation();
          fireAndForget('close tab', closeTab());
        }}
      >
        {showIcon ? (
          /* Fixed 14px icon slot even when a panel has no icon, so
             the label inset never shifts between tabs. */
          <span aria-hidden="true" className="flex size-3.5 shrink-0 items-center justify-center">
            {filePath ? (
              <FileTypeIcon name={filePath.split('/').pop() ?? label} className="size-3.5" />
            ) : PanelIcon ? (
              <PanelIcon className="size-3.5" />
            ) : null}
          </span>
        ) : null}
        {showText ? (
          <TruncatedText
            text={label}
            className="dockflow-tab-label max-w-40 leading-flat"
            tooltip={false}
            onClippedChange={setLabelClipped}
          />
        ) : null}
        {readonly ? (
          <span
            className="flex size-3 shrink-0 items-center justify-center"
            role="img"
            aria-label={t('panelUx.readonlyTab')}
          >
            <Lock className="size-3" />
          </span>
        ) : null}
        {/* Slot = --tab-close-size, the same token that sizes the close
            button (index.css [data-tab-close-button]), so text→close and
            close→edge measure the same --tab-spacing as edge→icon /
            icon→text and the button never overflows its slot. */}
        <span className="relative flex size-(--tab-close-size) shrink-0 items-center justify-center">
          {pinned && !dirty ? (
            <Pin className="size-3" aria-label={t('panelUx.pinnedTab')} />
          ) : dirty ? (
            <span
              data-dirty-dot
              role="img"
              aria-label="Unsaved changes"
              className="size-2 rounded-full bg-foreground/70"
            />
          ) : null}
          {pinned && !dirty ? null : (
            <Button
              variant="ghost"
              /* size="none" + shape="pill": the generic density size rule
                 ([data-slot="button"][class~="size-6"]) and button-radius
                 rule otherwise outrank the tab close rule and paint an
                 oversized rounded rectangle. Geometry and state paint
                 come from --tab-close-* tokens in index.css. */
              size="none"
              shape="pill"
              type="button"
              data-tab-close-button
              aria-label={t('panelUx.closeTab', { label })}
              /* Dirty swap is CSS-driven (index.css [data-dirty-close]):
               unlayered .dv-tab button display beats Tailwind's
               layered `hidden`, which left dot+button both rendered. */
              data-dirty-close={dirty || undefined}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation();
                fireAndForget('close tab', closeTab());
              }}
            >
              <X className="size-3" />
            </Button>
          )}
        </span>
      </div>
    </Tip>
  );
}
