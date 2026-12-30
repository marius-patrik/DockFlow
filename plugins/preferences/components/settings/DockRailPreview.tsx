import { useReducedMotion } from '@dockflow/lib/motion-preference';
import { PANEL_IDS, type PanelId } from '@dockflow/lib/panel-ids';
import { useSetting } from '@dockflow/lib/settings';
import { LayoutGrid, Settings } from 'lucide-react';
import { type CSSProperties, memo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { dockPreviewCaption } from '../../functions/dock-preview/dock-preview-caption';
import type { DockPreviewModel } from '../../functions/dock-preview/dock-preview-types';
import { resolveDockPreview } from '../../functions/dock-preview/resolve-dock-preview';
import { getPreferencesHost } from '../preferences-host/get-preferences-host';

/**
 * Live miniature of the pinned-apps surface (styling §X): a scaled
 * window stage with the dock / activity bar / sidebar strip rendered
 * where the real surface sits, from the same settings snapshot and
 * theme vars the shell reads. Presentational only — it never opens
 * panels or writes settings; the caption carries the facts for
 * assistive tech.
 */
export const DockRailPreview = memo(function DockRailPreview() {
  const { t } = useTranslation();
  const host = getPreferencesHost();
  const pinnedPanels = host.usePinnedPanels();
  const activePanelId = host.useActivePanelId();
  const model = resolveDockPreview({
    placement: useSetting('general.pinnedPlacement'),
    dockPosition: useSetting('general.pinnedDockPosition'),
    dockAlign: useSetting('general.pinnedDockAlign'),
    dockOffset: useSetting('general.pinnedDockOffset'),
    dockSize: useSetting('general.pinnedDockSize'),
    dockMagnification: useSetting('general.pinnedDockMagnification'),
    dockMagnificationScale: useSetting('general.pinnedDockMagnificationScale'),
    dockAutoHide: useSetting('general.pinnedDockAutoHide'),
    dockShowLabels: useSetting('general.pinnedDockShowLabels'),
    dockRunningIndicator: useSetting('general.pinnedDockRunningIndicator'),
    dockShowSettings: useSetting('general.pinnedDockShowSettings'),
    activityBarSide: useSetting('general.activityBarSide'),
    activityBarAlign: useSetting('general.activityBarAlign'),
    activityBarStartButton: useSetting('general.activityBarStartButton'),
    activityBarLabels: useSetting('general.activityBarLabels'),
  });
  const pinned = pinnedPanels.filter((id): id is PanelId =>
    (PANEL_IDS as readonly string[]).includes(id),
  );
  const caption = dockPreviewCaption(model)
    .map((fact) => {
      const label = t(`dockPreview.${fact.key}`);
      const value =
        fact.key === 'autoHide'
          ? t('dockPreview.on')
          : t(`dockPreview.values.${fact.value}`, { defaultValue: fact.value });
      return `${label}: ${value}`;
    })
    .join(' · ');

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{t('dockPreview.heading')}</p>
      <div
        aria-hidden="true"
        className="relative aspect-[16/7] w-full overflow-hidden rounded-lg border border-border"
        style={{ background: 'var(--shell-background)' }}
      >
        {/* Inset main card, like the shell's rounded main area. */}
        <div
          className="absolute rounded-md border border-border"
          style={{
            inset: 'var(--shell-spacing)',
            background: 'var(--main-background)',
            borderRadius: 'var(--main-radius, var(--radius))',
          }}
        />
        {model.placement === 'hidden' ? null : (
          <PreviewSurface model={model} pinned={pinned} activePanelId={activePanelId} />
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        {model.placement === 'hidden' ? `${t('dockPreview.hidden')} ` : ''}
        {caption}
      </p>
    </div>
  );
});

function PreviewSurface({
  model,
  pinned,
  activePanelId,
}: {
  model: DockPreviewModel;
  pinned: PanelId[];
  activePanelId: string | null;
}) {
  const reducedMotion = useReducedMotion();
  const [scales, setScales] = useState<Record<string, number>>({});
  const horizontal = model.orientation === 'horizontal';
  const isDock = model.placement === 'dock-floating';
  const isSidebar = model.placement === 'sidebar';

  const onMouseMove = (event: React.MouseEvent<HTMLElement>) => {
    if (!isDock || model.magnificationScale <= 1 || reducedMotion) return;
    const next: Record<string, number> = {};
    for (const child of event.currentTarget.querySelectorAll<HTMLElement>('[data-preview-panel]')) {
      const rect = child.getBoundingClientRect();
      const centre = horizontal ? rect.left + rect.width / 2 : rect.top + rect.height / 2;
      const distance = Math.abs((horizontal ? event.clientX : event.clientY) - centre);
      const falloff = Math.max(0, 1 - distance / (model.buttonPx * 2.2));
      next[child.dataset.previewPanel ?? ''] = 1 + falloff * (model.magnificationScale - 1);
    }
    setScales(next);
  };

  const surfaceStyle = previewSurfaceStyle(model);

  return (
    <nav
      data-dock-preview={model.placement}
      onMouseMove={onMouseMove}
      onMouseLeave={() => setScales({})}
      className={`absolute flex ${horizontal ? 'flex-row items-end' : 'flex-col items-center'} ${isDock ? 'border backdrop-blur-(--dock-blur)' : ''} ${isSidebar ? 'items-stretch' : ''}`}
      style={surfaceStyle}
    >
      {model.showStartButton ? (
        <PreviewButton model={model} label="">
          <LayoutGrid size={model.iconPx} />
        </PreviewButton>
      ) : null}
      {pinned.map((id) => {
        const Icon = getPreferencesHost().panelIcons[id];
        return (
          <PreviewButton
            key={id}
            model={model}
            panelId={id}
            active={activePanelId === id}
            label={model.showLabels ? getPreferencesHost().panelTitle(id) : ''}
            scale={scales[id] ?? 1}
          >
            <Icon size={model.iconPx} />
          </PreviewButton>
        );
      })}
      {model.showSettings ? (
        <>
          {isDock ? (
            <div
              className={`shrink-0 self-center ${horizontal ? 'mx-0.5 h-5 w-px' : 'my-0.5 h-px w-5'}`}
              style={{ background: 'var(--dock-separator)' }}
            />
          ) : (
            <div className="flex-1" />
          )}
          <PreviewButton model={model} label="">
            <Settings size={model.iconPx} />
          </PreviewButton>
        </>
      ) : null}
    </nav>
  );
}

function PreviewButton({
  model,
  panelId,
  active = false,
  label,
  scale = 1,
  children,
}: {
  model: DockPreviewModel;
  panelId?: string;
  active?: boolean;
  label: string;
  scale?: number;
  children: React.ReactNode;
}) {
  const isDock = model.placement === 'dock-floating';
  const isSidebar = model.placement === 'sidebar';
  const origin = model.edge ? `${model.edge} center` : 'center';
  return (
    <div
      data-preview-panel={panelId}
      className={`relative flex shrink-0 flex-col items-center justify-center gap-0.5 ${isSidebar ? 'flex-row justify-start px-1.5' : ''}`}
      style={{
        width: isSidebar ? '100%' : model.buttonPx,
        height: model.buttonPx,
        borderRadius: isDock
          ? 'var(--dock-button-radius)'
          : isSidebar
            ? 'var(--radius-md)'
            : 'var(--activitybar-button-radius)',
        background: active
          ? isDock
            ? 'var(--dock-button-hover-background)'
            : isSidebar
              ? 'var(--sidebar-accent)'
              : 'var(--activitybar-active-background)'
          : undefined,
        transform: scale !== 1 ? `scale(${scale})` : undefined,
        transformOrigin: origin,
      }}
    >
      {children}
      {label ? <span className="max-w-full truncate text-micro leading-flat">{label}</span> : null}
      {model.showIndicator && active ? (
        <span
          className="absolute rounded-full"
          style={{
            width: 'var(--dock-indicator-size, 4px)',
            height: 'var(--dock-indicator-size, 4px)',
            background: 'var(--dock-indicator-background, var(--primary))',
            ...(model.edge === 'left'
              ? { left: -2, top: '50%' }
              : model.edge === 'right'
                ? { right: -2, top: '50%' }
                : model.edge === 'top'
                  ? { top: -2, left: '50%' }
                  : { bottom: -2, left: '50%' }),
          }}
        />
      ) : null}
    </div>
  );
}

/** Absolute placement of the floating dock inside the stage: edge
 * offset + alignment, mirroring the live dock geometry. */
function dockPositionStyle(model: DockPreviewModel): CSSProperties {
  const horizontal = model.orientation === 'horizontal';
  const style: CSSProperties = { [model.edge ?? 'bottom']: model.offsetPx };
  if (horizontal) {
    if (model.align === 'center') {
      style.left = '50%';
      style.transform = 'translateX(-50%)';
    } else if (model.align === 'start') {
      style.left = model.offsetPx;
    } else {
      style.right = model.offsetPx;
    }
  } else if (model.align === 'center') {
    style.top = '50%';
    style.transform = 'translateY(-50%)';
  } else if (model.align === 'start') {
    style.top = model.offsetPx;
  } else {
    style.bottom = model.offsetPx;
  }
  return style;
}

/** Painted surface style per placement: real theme vars for the
 * surface, absolute placement inside the stage. */
function previewSurfaceStyle(model: DockPreviewModel): CSSProperties {
  const isDock = model.placement === 'dock-floating';
  const isSidebar = model.placement === 'sidebar';
  const positionStyle: CSSProperties = isDock
    ? dockPositionStyle(model)
    : isSidebar
      ? { left: 0, top: 0, bottom: 0, width: '22%' }
      : model.orientation === 'vertical'
        ? { [model.edge ?? 'left']: 0, top: 0, bottom: 0 }
        : { [model.edge ?? 'bottom']: 0, left: 0, right: 0 };
  if (isDock) {
    return {
      ...positionStyle,
      gap: 'var(--dock-gap)',
      padding: 'var(--dock-padding)',
      borderRadius: 'var(--dock-radius)',
      borderWidth: 'var(--dock-border-width)',
      borderStyle: model.autoHide ? 'dashed' : 'solid',
      borderColor: 'var(--dock-border)',
      background: 'var(--dock-background)',
      color: 'var(--dock-foreground)',
      boxShadow: 'var(--dock-shadow)',
    };
  }
  if (isSidebar) {
    return {
      ...positionStyle,
      gap: 'var(--shell-spacing)',
      padding: 'var(--shell-spacing)',
      background: 'var(--sidebar)',
      color: 'var(--sidebar-foreground)',
    };
  }
  return {
    ...positionStyle,
    gap: 'var(--activitybar-gap)',
    padding: 'var(--shell-spacing)',
    background: 'var(--activitybar-background)',
    color: 'var(--activitybar-foreground)',
    justifyContent:
      model.orientation === 'horizontal' && model.align === 'center'
        ? 'center'
        : model.orientation === 'horizontal' && model.align === 'end'
          ? 'flex-end'
          : 'flex-start',
  };
}
