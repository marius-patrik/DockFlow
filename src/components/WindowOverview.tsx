import { cn } from 'cn';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  activatePanelById,
  createWorkspace,
  deleteWorkspace,
  listWindows,
  panelTitle,
  raiseFloatingWindow,
  restoreMinimizedPanel,
  snapActivePanel,
  switchWorkspace,
  useWindowsMeta,
  type WindowInfo,
} from '@/lib/layout';
import { getSettingsValues } from '@/lib/settings';
import { snapRect, snapZoneAtPoint } from '@/lib/window-manager/snap-rect';
import type { SnapZone, WindowRect } from '@/lib/window-manager/window-types';

/**
 * Desktop overview (exposé): every window — tiled, floating, edge and
 * minimized are peers — plus workspace cards. Opened via the
 * `window.overview` command (event `dockflow:window-overview`).
 * Also hosts drag-to-edge snap preview for floating windows.
 */
export function WindowOverview() {
  const { t } = useTranslation();
  const meta = useWindowsMeta();
  const [open, setOpen] = useState(false);
  const [windows, setWindows] = useState<WindowInfo[]>([]);
  const [snapPreview, setSnapPreview] = useState<WindowRect | null>(null);

  useEffect(() => {
    const toggle = () => {
      setWindows(listWindows());
      setOpen((value) => !value);
    };
    window.addEventListener('dockflow:window-overview', toggle);
    return () => window.removeEventListener('dockflow:window-overview', toggle);
  }, []);

  // Drag-to-edge snap: while a floating window header is dragged,
  // preview the snap zone under the pointer; release snaps.
  useEffect(() => {
    let dragging = false;
    let zone: SnapZone | null = null;
    const area = (): WindowRect => ({
      x: 0,
      y: 0,
      width: window.innerWidth,
      height: window.innerHeight,
    });
    const onPointerDown = (event: PointerEvent) => {
      if (getSettingsValues()['general.windowSnapEnabled'] === false) return;
      const target = event.target as HTMLElement;
      if (target.closest('.dv-floating-overlay-host .dv-tabs-and-actions-container')) {
        dragging = true;
      }
    };
    const onPointerMove = (event: PointerEvent) => {
      if (!dragging) return;
      zone = snapZoneAtPoint(event.clientX, event.clientY, area());
      setSnapPreview(zone ? snapRect(zone, area()) : null);
    };
    const onPointerUp = () => {
      if (dragging && zone) snapActivePanel(zone);
      dragging = false;
      zone = null;
      setSnapPreview(null);
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('pointermove', onPointerMove, true);
    window.addEventListener('pointerup', onPointerUp, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('pointermove', onPointerMove, true);
      window.removeEventListener('pointerup', onPointerUp, true);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open]);

  const activate = (entry: WindowInfo) => {
    setOpen(false);
    const panelId = entry.activePanelId ?? entry.panelIds[0];
    if (!panelId) return;
    if (entry.mode === 'minimized') restoreMinimizedPanel(panelId);
    else {
      activatePanelById(panelId);
      raiseFloatingWindow(panelId);
    }
  };

  return (
    <>
      {snapPreview ? (
        <div
          aria-hidden="true"
          data-snap-preview
          className="pointer-events-none fixed z-[45] rounded-[var(--window-snap-radius,var(--radius))] border-2 border-[var(--window-snap-border,var(--ring))] bg-[var(--window-snap-background,color-mix(in_srgb,var(--ring)_18%,transparent))] transition-all duration-[var(--motion-duration-fast,120ms)]"
          style={{
            left: snapPreview.x,
            top: snapPreview.y,
            width: snapPreview.width,
            height: snapPreview.height,
          }}
        />
      ) : null}
      {open ? (
        <div
          role="dialog"
          aria-label={t('windowManager.overview', { defaultValue: 'Window overview' })}
          data-window-overview
          className="fixed inset-0 z-[90] overflow-y-auto bg-[var(--window-overview-background,color-mix(in_srgb,var(--background)_82%,transparent))] p-[calc(var(--shell-spacing)*4)] backdrop-blur-sm"
          onClick={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') setOpen(false);
          }}
        >
          <div className="mx-auto flex max-w-6xl flex-col gap-[calc(var(--shell-spacing)*4)]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium">
                {t('windowManager.workspaces', { defaultValue: 'Workspaces' })}
              </span>
              {meta.workspaces.map((slot) => (
                <span key={slot.id} className="flex items-center">
                  <button
                    type="button"
                    aria-current={slot.id === meta.activeWorkspaceId || undefined}
                    className={cn(
                      'rounded-[var(--menu-item-radius)] border border-border px-3 py-1.5 text-sm',
                      slot.id === meta.activeWorkspaceId
                        ? 'bg-accent text-accent-foreground'
                        : 'bg-popover',
                    )}
                    onClick={() => {
                      switchWorkspace(slot.id);
                      setWindows(listWindows());
                    }}
                  >
                    {slot.name}
                  </button>
                  {slot.id !== meta.activeWorkspaceId && meta.workspaces.length > 1 ? (
                    <button
                      type="button"
                      aria-label={t('windowManager.deleteWorkspace', {
                        defaultValue: 'Delete workspace {{name}}',
                        name: slot.name,
                      })}
                      className="px-1 text-xs text-muted-foreground"
                      onClick={() => deleteWorkspace(slot.id)}
                    >
                      ×
                    </button>
                  ) : null}
                </span>
              ))}
              <button
                type="button"
                className="rounded-[var(--menu-item-radius)] border border-dashed border-border px-3 py-1.5 text-sm"
                onClick={() => {
                  createWorkspace();
                  setWindows(listWindows());
                }}
              >
                + {t('windowManager.newWorkspace', { defaultValue: 'New workspace' })}
              </button>
            </div>
            {windows.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {t('windowManager.noWindows', { defaultValue: 'No windows open' })}
              </p>
            ) : (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-[calc(var(--shell-spacing)*3)]">
                {windows.map((entry) => (
                  <button
                    key={entry.groupId}
                    type="button"
                    data-overview-window={entry.activePanelId ?? entry.panelIds[0]}
                    className="flex min-w-0 flex-col gap-1 rounded-[var(--radius)] border border-border bg-popover p-3 text-left shadow-[var(--shadow-lg)]"
                    onClick={() => activate(entry)}
                  >
                    <span className="min-w-0 truncate text-sm font-medium">
                      {entry.panelIds.map((id) => panelTitle(id)).join(' · ')}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {t(`windowManager.mode.${entry.mode}`, { defaultValue: entry.mode })}
                      {entry.alwaysOnTop
                        ? ` · ${t('windowManager.alwaysOnTop', { defaultValue: 'Always on top' })}`
                        : ''}
                      {entry.rect
                        ? ` · ${Math.round(entry.rect.width)}×${Math.round(entry.rect.height)}`
                        : ''}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}
    </>
  );
}
