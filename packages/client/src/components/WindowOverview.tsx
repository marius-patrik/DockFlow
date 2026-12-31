import { Input } from '@dockflow/lib/components/ui/input';
import { cn } from 'cn';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { getSettingsValues } from '@/lib/get-settings-values';
import {
  activatePanelById,
  applyLayoutPreset,
  createWorkspace,
  DISPLAY_ZONE_LAYOUTS,
  deleteLayoutPreset,
  deleteWorkspace,
  listWindows,
  panelTitle,
  raiseFloatingWindow,
  renameLayoutPresetById,
  renameWorkspace,
  reorderWorkspace,
  restoreMinimizedPanel,
  saveLayoutPreset,
  setDisplayZoneLayout,
  setWindowFocusMode,
  showScratchpadPanel,
  snapActivePanel,
  snapPanelById,
  swapWindowsByPanelId,
  switchWorkspace,
  TILING_LAYOUTS,
  useWindowsMeta,
  WINDOW_FOCUS_MODES,
  type WindowInfo,
  windowFocusMode,
  windowIndexAtPoint,
} from '@/lib/layout';
import { liveMinimap } from '@/lib/window-manager/live-minimap';
import { snapRect } from '@/lib/window-manager/snap-rect';
import { snapZoneAtPoint } from '@/lib/window-manager/snap-zone-at-point';
import type { SnapZone, WindowRect } from '@/lib/window-manager/window-types';
import { type MinimapWindow, workspaceMinimap } from '@/lib/window-manager/workspace-minimap';

/**
 * Drag previews: floating header to edge = snap; tiled header onto
 * another tiled window = swap, to an edge = snap-float. Source and
 * target windows are found by geometry hit-test; tab drag stays
 * Dockview's (only empty header space starts a tiled drag).
 */
function useWindowDragPreviews() {
  const [snapPreview, setSnapPreview] = useState<WindowRect | null>(null);
  const [swapPreview, setSwapPreview] = useState<WindowRect | null>(null);
  // Drag-to-edge snap for floating windows; drag a tiled window's
  // header (empty header space, not a tab — tab drag stays Dockview's)
  // onto another tiled window to swap, or to an edge to snap-float.
  // Source/target windows are found by geometry hit-test.
  useEffect(() => {
    let floatingDrag = false;
    let zone: SnapZone | null = null;
    let shownZone: SnapZone | null = null;
    let shownSwapId: string | null = null;
    const showZone = (next: SnapZone | null) => {
      if (next === shownZone) return;
      shownZone = next;
      setSnapPreview(next ? snapRect(next, area()) : null);
    };
    let tiledDrag: {
      sourcePanelId: string;
      startX: number;
      startY: number;
      windows: WindowInfo[];
      targetPanelId: string | null;
    } | null = null;
    const area = (): WindowRect => ({
      x: 0,
      y: 0,
      width: window.innerWidth,
      height: window.innerHeight,
    });
    const onPointerDown = (event: PointerEvent) => {
      if (getSettingsValues()['general.windowSnapEnabled'] === false) return;
      const target = event.target as HTMLElement;
      const header = target.closest('.dv-tabs-and-actions-container');
      if (!header) return;
      if (target.closest('.dv-floating-overlay-host')) {
        floatingDrag = true;
        return;
      }
      if (target.closest('.dv-tab, button')) return;
      const windows = listWindows().filter((entry) => entry.mode === 'tiled');
      const index = windowIndexAtPoint(
        windows.map((entry) => entry.rect),
        event.clientX,
        event.clientY,
      );
      const source = index >= 0 ? windows[index] : null;
      const sourcePanelId = source?.activePanelId ?? source?.panelIds[0];
      if (sourcePanelId) {
        tiledDrag = {
          sourcePanelId,
          startX: event.clientX,
          startY: event.clientY,
          windows,
          targetPanelId: null,
        };
      }
    };
    const onPointerMove = (event: PointerEvent) => {
      if (floatingDrag) {
        zone = snapZoneAtPoint(event.clientX, event.clientY, area());
        showZone(zone);
        return;
      }
      if (!tiledDrag) return;
      if (Math.hypot(event.clientX - tiledDrag.startX, event.clientY - tiledDrag.startY) < 8) {
        return;
      }
      zone = snapZoneAtPoint(event.clientX, event.clientY, area());
      showZone(zone);
      if (zone) {
        tiledDrag.targetPanelId = null;
        if (shownSwapId !== null) {
          shownSwapId = null;
          setSwapPreview(null);
        }
        return;
      }
      const index = windowIndexAtPoint(
        tiledDrag.windows.map((entry) => entry.rect),
        event.clientX,
        event.clientY,
      );
      const target = index >= 0 ? tiledDrag.windows[index] : null;
      const targetPanelId = target?.activePanelId ?? target?.panelIds[0];
      tiledDrag.targetPanelId =
        targetPanelId === tiledDrag.sourcePanelId ? null : (targetPanelId ?? null);
      if (tiledDrag.targetPanelId !== shownSwapId) {
        shownSwapId = tiledDrag.targetPanelId;
        setSwapPreview(tiledDrag.targetPanelId ? (target?.rect ?? null) : null);
      }
    };
    const onPointerUp = () => {
      if (floatingDrag && zone) snapActivePanel(zone);
      if (tiledDrag && zone) snapPanelById(tiledDrag.sourcePanelId, zone);
      else if (tiledDrag?.targetPanelId) {
        swapWindowsByPanelId(tiledDrag.sourcePanelId, tiledDrag.targetPanelId);
      }
      floatingDrag = false;
      tiledDrag = null;
      zone = null;
      shownZone = null;
      shownSwapId = null;
      setSnapPreview(null);
      setSwapPreview(null);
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

  return { snapPreview, swapPreview };
}

/** Live mini-map thumbnail of one workspace (slice 2). */
function WorkspaceMinimap({ slotId, minimap }: { slotId: string; minimap: MinimapWindow[] }) {
  return (
    <span
      aria-hidden="true"
      data-workspace-minimap={slotId}
      className="relative block aspect-video w-full overflow-hidden rounded-[calc(var(--radius)*0.6)] bg-[var(--window-overview-minimap-background,var(--muted))]"
    >
      {minimap.map((entry) => (
        <span
          key={`${entry.mode}:${entry.panelIds.join(',')}:${entry.rect.x},${entry.rect.y}`}
          className={cn(
            'absolute rounded-xs border border-[var(--window-overview-minimap-border,var(--border))]',
            entry.mode === 'floating'
              ? 'bg-[var(--window-overview-minimap-floating,var(--accent))]'
              : 'bg-[var(--window-overview-minimap-window,var(--popover))]',
          )}
          style={{
            left: `${entry.rect.x * 100}%`,
            top: `${entry.rect.y * 100}%`,
            width: `${Math.max(2, entry.rect.width * 100)}%`,
            height: `${Math.max(2, entry.rect.height * 100)}%`,
          }}
        />
      ))}
    </span>
  );
}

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
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [renamingPresetId, setRenamingPresetId] = useState<string | null>(null);
  const [presetDraft, setPresetDraft] = useState('');
  const { snapPreview, swapPreview } = useWindowDragPreviews();

  useEffect(() => {
    const toggle = () => {
      setWindows(listWindows());
      setOpen((value) => !value);
    };
    window.addEventListener('dockflow:window-overview', toggle);
    return () => window.removeEventListener('dockflow:window-overview', toggle);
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
    if (entry.scratchpad && entry.mode === 'minimized') showScratchpadPanel(panelId);
    else if (entry.mode === 'minimized') restoreMinimizedPanel(panelId);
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
      {swapPreview ? (
        <div
          aria-hidden="true"
          data-swap-preview
          className="pointer-events-none fixed z-[45] rounded-[var(--window-snap-radius,var(--radius))] border-2 border-dashed border-[var(--window-snap-border,var(--ring))] bg-[var(--window-snap-background,color-mix(in_srgb,var(--ring)_12%,transparent))] transition-all duration-[var(--motion-duration-fast,120ms)]"
          style={{
            left: swapPreview.x,
            top: swapPreview.y,
            width: swapPreview.width,
            height: swapPreview.height,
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
              {meta.workspaces.map((slot) => {
                const isActive = slot.id === meta.activeWorkspaceId;
                const minimap: MinimapWindow[] = isActive
                  ? liveMinimap(windows, {
                      x: 0,
                      y: 0,
                      width: window.innerWidth,
                      height: window.innerHeight,
                    })
                  : workspaceMinimap(
                      slot.blob && typeof slot.blob === 'object'
                        ? (slot.blob as { layout?: unknown }).layout
                        : null,
                    );
                const layoutLabel =
                  TILING_LAYOUTS.find((entry) => entry.id === slot.tilingLayout)?.label ??
                  slot.tilingLayout;
                return (
                  <span key={slot.id} className="flex items-start gap-1">
                    <Button
                      variant="outline"
                      size="default"
                      type="button"
                      aria-current={isActive || undefined}
                      data-workspace-card={slot.id}
                      className={cn(
                        'flex w-44 flex-col gap-1.5 rounded-[var(--radius)] border border-border p-2 text-start',
                        isActive
                          ? 'bg-(--highlight-fill) text-(--highlight-foreground)'
                          : 'bg-popover',
                      )}
                      onClick={() => {
                        switchWorkspace(slot.id);
                        setWindows(listWindows());
                      }}
                    >
                      <WorkspaceMinimap slotId={slot.id} minimap={minimap} />
                      <span className="flex w-full items-baseline justify-between gap-2">
                        <span className="text-sm font-medium">{slot.name}</span>
                        <span className="truncate text-xs text-muted-foreground">
                          {t('windowManager.tilingLayout', {
                            defaultValue: 'Tiling: {{layout}}',
                            layout: layoutLabel,
                          })}
                        </span>
                      </span>
                    </Button>
                    <span className="flex flex-col gap-0.5">
                      <Button
                        variant="plain"
                        size="none"
                        type="button"
                        aria-label={t('windowManager.renameWorkspace', {
                          defaultValue: 'Rename workspace {{name}}',
                          name: slot.name,
                        })}
                        className="px-1 text-xs text-muted-foreground"
                        onClick={() => {
                          setRenamingId(slot.id);
                          setRenameDraft(slot.name);
                        }}
                      >
                        ✎
                      </Button>
                      <Button
                        variant="plain"
                        size="none"
                        type="button"
                        aria-label={t('windowManager.moveWorkspaceLeft', {
                          defaultValue: 'Move workspace {{name}} left',
                          name: slot.name,
                        })}
                        className="px-1 text-xs text-muted-foreground"
                        onClick={() => reorderWorkspace(slot.id, -1)}
                      >
                        ‹
                      </Button>
                      <Button
                        variant="plain"
                        size="none"
                        type="button"
                        aria-label={t('windowManager.moveWorkspaceRight', {
                          defaultValue: 'Move workspace {{name}} right',
                          name: slot.name,
                        })}
                        className="px-1 text-xs text-muted-foreground"
                        onClick={() => reorderWorkspace(slot.id, 1)}
                      >
                        ›
                      </Button>
                    </span>
                    {!isActive && meta.workspaces.length > 1 ? (
                      <Button
                        variant="plain"
                        size="none"
                        type="button"
                        aria-label={t('windowManager.deleteWorkspace', {
                          defaultValue: 'Delete workspace {{name}}',
                          name: slot.name,
                        })}
                        className="px-1 text-xs text-muted-foreground"
                        onClick={() => deleteWorkspace(slot.id)}
                      >
                        ×
                      </Button>
                    ) : null}
                  </span>
                );
              })}
              <Button
                variant="outline"
                size="default"
                type="button"
                className="rounded-[var(--menu-item-radius)] border border-dashed border-border px-3 py-1.5 text-sm"
                onClick={() => {
                  createWorkspace();
                  setWindows(listWindows());
                }}
              >
                + {t('windowManager.newWorkspace', { defaultValue: 'New workspace' })}
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium">
                {t('windowManager.displayZones', { defaultValue: 'Display zones' })}
              </span>
              {DISPLAY_ZONE_LAYOUTS.map((layout) => (
                <Button
                  variant="secondary"
                  size="default"
                  key={layout.id}
                  type="button"
                  data-display-zone-layout={layout.id}
                  aria-pressed={meta.displayZones === layout.id}
                  data-highlight-active={meta.displayZones === layout.id || undefined}
                  className={
                    meta.displayZones === layout.id
                      ? 'rounded-[var(--menu-item-radius)] border border-ring px-3 py-1.5 text-sm font-medium'
                      : 'rounded-[var(--menu-item-radius)] border border-border px-3 py-1.5 text-sm'
                  }
                  onClick={() => setDisplayZoneLayout(layout.id)}
                >
                  {layout.label}
                </Button>
              ))}
              <span className="text-xs text-muted-foreground">
                {t('windowManager.displayZonesHint', {
                  defaultValue: 'Move window between zones: mod+alt+shift+[ / ]',
                })}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium">
                {t('windowManager.focusMode', { defaultValue: 'Window focus' })}
              </span>
              {WINDOW_FOCUS_MODES.map((mode) => (
                <Button
                  variant="secondary"
                  size="default"
                  key={mode.id}
                  type="button"
                  data-window-focus-mode={mode.id}
                  aria-pressed={windowFocusMode() === mode.id}
                  data-highlight-active={windowFocusMode() === mode.id || undefined}
                  className={
                    windowFocusMode() === mode.id
                      ? 'rounded-[var(--menu-item-radius)] border border-ring px-3 py-1.5 text-sm font-medium'
                      : 'rounded-[var(--menu-item-radius)] border border-border px-3 py-1.5 text-sm'
                  }
                  onClick={() => {
                    setWindowFocusMode(mode.id);
                    setWindows(listWindows());
                  }}
                >
                  {t(`windowManager.focusMode_${mode.id}`, { defaultValue: mode.label })}
                </Button>
              ))}
              <span className="text-xs text-muted-foreground">
                {t('windowManager.focusHistoryHint', {
                  defaultValue: 'Focus history: mod+alt+, / .',
                })}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium">
                {t('windowManager.layoutPresets', { defaultValue: 'Layout presets' })}
              </span>
              {meta.presets.map((preset) => {
                const minimap = workspaceMinimap(
                  preset.blob && typeof preset.blob === 'object'
                    ? (preset.blob as { layout?: unknown }).layout
                    : null,
                );
                const layoutLabel =
                  TILING_LAYOUTS.find((entry) => entry.id === preset.tilingLayout)?.label ??
                  preset.tilingLayout;
                return (
                  <span key={preset.id} className="flex items-start gap-1">
                    <Button
                      variant="outline"
                      size="default"
                      type="button"
                      data-layout-preset={preset.id}
                      aria-label={t('windowManager.applyLayoutPreset', {
                        defaultValue: 'Apply layout preset {{name}}',
                        name: preset.name,
                      })}
                      className="flex w-44 flex-col gap-1.5 rounded-[var(--radius)] border border-border bg-popover p-2 text-start"
                      onClick={() => {
                        applyLayoutPreset(preset.id);
                        setWindows(listWindows());
                        setOpen(false);
                      }}
                    >
                      <WorkspaceMinimap slotId={preset.id} minimap={minimap} />
                      <span className="flex w-full items-baseline justify-between gap-2">
                        <span className="truncate text-sm font-medium">{preset.name}</span>
                        <span className="truncate text-xs text-muted-foreground">
                          {t('windowManager.tilingLayout', {
                            defaultValue: 'Tiling: {{layout}}',
                            layout: layoutLabel,
                          })}
                        </span>
                      </span>
                    </Button>
                    <span className="flex flex-col gap-0.5">
                      <Button
                        variant="plain"
                        size="none"
                        type="button"
                        aria-label={t('windowManager.renameLayoutPreset', {
                          defaultValue: 'Rename layout preset {{name}}',
                          name: preset.name,
                        })}
                        className="px-1 text-xs text-muted-foreground"
                        onClick={() => {
                          setRenamingPresetId(preset.id);
                          setPresetDraft(preset.name);
                        }}
                      >
                        ✎
                      </Button>
                      <Button
                        variant="plain"
                        size="none"
                        type="button"
                        aria-label={t('windowManager.deleteLayoutPreset', {
                          defaultValue: 'Delete layout preset {{name}}',
                          name: preset.name,
                        })}
                        className="px-1 text-xs text-muted-foreground"
                        onClick={() => deleteLayoutPreset(preset.id)}
                      >
                        ×
                      </Button>
                    </span>
                  </span>
                );
              })}
              <Button
                variant="outline"
                size="default"
                type="button"
                className="rounded-[var(--menu-item-radius)] border border-dashed border-border px-3 py-1.5 text-sm"
                onClick={() => saveLayoutPreset()}
              >
                + {t('windowManager.saveLayoutPreset', { defaultValue: 'Save current layout' })}
              </Button>
            </div>
            {renamingPresetId ? (
              <form
                className="flex items-center gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (renameLayoutPresetById(renamingPresetId, presetDraft)) {
                    setRenamingPresetId(null);
                  }
                }}
              >
                <Input
                  ref={(element) => element?.focus()}
                  aria-label={t('windowManager.layoutPresetName', {
                    defaultValue: 'Layout preset name',
                  })}
                  className="rounded-[var(--menu-item-radius)] border border-border bg-popover px-2 py-1 text-sm"
                  value={presetDraft}
                  onChange={(event) => setPresetDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Escape') setRenamingPresetId(null);
                  }}
                />
                <Button
                  variant="outline"
                  size="default"
                  type="submit"
                  className="rounded-[var(--menu-item-radius)] border border-border px-2 py-1 text-sm"
                >
                  {t('windowManager.renameSave', { defaultValue: 'Rename' })}
                </Button>
              </form>
            ) : null}
            {renamingId ? (
              <form
                className="flex items-center gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (renameWorkspace(renamingId, renameDraft)) setRenamingId(null);
                }}
              >
                <Input
                  ref={(element) => element?.focus()}
                  aria-label={t('windowManager.renameWorkspaceLabel', {
                    defaultValue: 'Workspace name',
                  })}
                  className="rounded-[var(--menu-item-radius)] border border-border bg-popover px-2 py-1 text-sm"
                  value={renameDraft}
                  onChange={(event) => setRenameDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Escape') setRenamingId(null);
                  }}
                />
                <Button
                  variant="outline"
                  size="default"
                  type="submit"
                  className="rounded-[var(--menu-item-radius)] border border-border px-2 py-1 text-sm"
                >
                  {t('windowManager.renameSave', { defaultValue: 'Rename' })}
                </Button>
              </form>
            ) : null}
            {windows.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {t('windowManager.noWindows', { defaultValue: 'No windows open' })}
              </p>
            ) : (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-[calc(var(--shell-spacing)*3)]">
                {windows.map((entry) => (
                  <Button
                    variant="outline"
                    size="default"
                    key={entry.groupId}
                    type="button"
                    data-overview-window={entry.activePanelId ?? entry.panelIds[0]}
                    className="flex min-w-0 flex-col gap-1 rounded-[var(--radius)] border border-border bg-popover p-3 text-start shadow-(--dialog-shadow)"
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
                      {entry.sticky
                        ? ` · ${t('windowManager.sticky', { defaultValue: 'Sticky (all workspaces)' })}`
                        : ''}
                      {entry.scratchpad
                        ? ` · ${t('windowManager.scratchpad', { defaultValue: 'Scratchpad' })}`
                        : ''}
                      {entry.stacking && entry.stacking.count > 1
                        ? ` · ${t('windowManager.stackingPosition', {
                            defaultValue: 'Stack {{position}}/{{count}}',
                            position: entry.stacking.position,
                            count: entry.stacking.count,
                          })}`
                        : ''}
                      {entry.rect
                        ? ` · ${Math.round(entry.rect.width)}×${Math.round(entry.rect.height)}`
                        : ''}
                    </span>
                  </Button>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}
    </>
  );
}
