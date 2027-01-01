import { type CSSProperties, useState } from 'react';
import { PANEL_ICONS } from '@/components/panel-icons';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import { PreviewCard, PreviewCardContent, PreviewCardTrigger } from '@/components/ui/preview-card';
import { handleRovingKeyDown } from '@/lib/accessibility/handle-roving-key-down';
import { ctxAttrs } from '@/lib/ctx-attrs';
import { closePanelById, openPanel, panelTitle, prefetchPanel } from '@/lib/layout';
import { clampPinnedHoverDelay } from '@/lib/pinned-hover/clamp-pinned-hover-delay';
import {
  type PinnedHoverActionId,
  resolvePinnedHoverCard,
} from '@/lib/pinned-hover/resolve-pinned-hover-card';
import { resolvePinnedHoverMode } from '@/lib/pinned-hover/resolve-pinned-hover-mode';
import { resolveDockAttention } from '@/lib/resolve-dock-attention';
import { useSetting } from '@/lib/use-setting';
import { useAppStore } from '@/store/app-store';
import type { PinnedAppButtonProps } from './pinned-app-button-props';
import { setPinnedPanels } from './set-pinned-panels';

export function PinnedAppButton({
  id,
  active,
  open,
  badge,
  iconSize,
  buttonSize,
  tooltipSide,
  label,
  showIndicator = true,
  buttonRadius,
  hoverClassName = 'hover:bg-accent hover:text-accent-foreground',
  scale = 1,
  transformOrigin,
  dragging,
  attentionEnabled,
  dragProps,
}: PinnedAppButtonProps) {
  const Icon = PANEL_ICONS[id];
  const hover = resolvePinnedHoverMode(useSetting<unknown>('general.pinnedHoverPreview'));
  const hoverDelay = clampPinnedHoverDelay(useSetting<unknown>('general.pinnedHoverDelay'));
  const tooltipsEnabled = useSetting<boolean>('appearance.tooltipsEnabled');
  const pinnedPanels = useAppStore((state) => state.pinnedPanels);
  const [cardOpen, setCardOpen] = useState(false);
  const attention = resolveDockAttention(useSetting<string>('general.pinnedDockAttention'));
  const [attentionRun, setAttentionRun] = useState(0);
  const button = (
    <Button
      variant="plain"
      size={label ? 'none' : 'icon'}
      type="button"
      {...ctxAttrs('pinned-app', { 'panel-id': id, label: panelTitle(id) })}
      {...dragProps}
      data-highlight-active={active || undefined}
      aria-label={panelTitle(id)}
      aria-current={active || undefined}
      onClick={() => {
        if (attentionEnabled && attention !== 'none' && !open) setAttentionRun((run) => run + 1);
        openPanel(id);
      }}
      onMouseEnter={() => prefetchPanel(id)}
      onFocus={() => prefetchPanel(id)}
      className={`relative flex shrink-0 items-center justify-center gap-1.5 rounded-(--radius) text-shell-foreground transition-[background-color,color,transform] duration-100 ${hoverClassName} ${
        label ? 'px-2' : ''
      } ${dragging ? 'opacity-40' : ''}`}
      style={
        {
          ...(label
            ? { height: buttonSize, minWidth: buttonSize }
            : {
                '--square-button-size':
                  typeof buttonSize === 'number' ? `${buttonSize}px` : buttonSize,
              }),
          borderRadius: buttonRadius,
          transform: scale !== 1 ? `scale(${scale})` : undefined,
          transformOrigin,
        } as CSSProperties
      }
    >
      <span
        key={attentionRun}
        data-dock-attention={attentionRun > 0 ? attention : undefined}
        onAnimationEnd={() => setAttentionRun(0)}
        className="flex items-center justify-center"
      >
        <Icon size={iconSize} animateOnHover />
      </span>
      {label ? <span className="text-xs whitespace-nowrap">{panelTitle(id)}</span> : null}
      {badge > 0 ? (
        <span
          data-activity-badge=""
          className="absolute top-1.5 end-1 rounded-full bg-primary px-1 text-micro leading-badge text-primary-foreground"
        >
          {badge}
        </span>
      ) : open && showIndicator ? (
        <span
          className="absolute bottom-0.5 left-1/2 -translate-x-1/2 rounded-full"
          style={{
            width: 'var(--dock-indicator-size, 4px)',
            height: 'var(--dock-indicator-size, 4px)',
            background: 'var(--dock-indicator-background, var(--primary))',
          }}
        />
      ) : null}
    </Button>
  );
  if (hover.mode === 'off' || tooltipsEnabled === false) {
    return (
      <Tip content={panelTitle(id)} side={tooltipSide}>
        {button}
      </Tip>
    );
  }
  const pinned = pinnedPanels.includes(id);
  const card = resolvePinnedHoverCard({ open, active, pinned, badge });
  const runAction = (action: PinnedHoverActionId) => {
    setCardOpen(false);
    if (action === 'open') openPanel(id);
    else if (action === 'close') closePanelById(id);
    else if (action === 'pin') setPinnedPanels([...pinnedPanels, id]);
    else setPinnedPanels(pinnedPanels.filter((entry) => entry !== id));
  };
  return (
    <PreviewCard open={cardOpen} onOpenChange={setCardOpen}>
      <PreviewCardTrigger delay={hoverDelay} closeDelay={150} render={button} />
      <PreviewCardContent
        side={tooltipSide}
        data-pinned-hover-card=""
        style={{
          width: 'var(--pinned-hover-width)',
          borderRadius: 'var(--pinned-hover-radius)',
          padding: 'var(--pinned-hover-padding)',
          gap: 'var(--pinned-hover-gap)',
        }}
      >
        {hover.preview ? (
          <>
            <div
              data-pinned-hover-thumbnail=""
              className="flex items-center justify-center"
              style={{
                height: 'var(--pinned-hover-thumbnail-height)',
                borderRadius:
                  'max(0px, calc(var(--pinned-hover-radius) - var(--pinned-hover-padding)))',
                background: 'var(--pinned-hover-thumbnail-background)',
                color: 'var(--pinned-hover-thumbnail-foreground)',
              }}
            >
              <Icon className="size-5" />
            </div>
            <div className="flex min-w-0 items-baseline justify-between gap-2">
              <span className="truncate font-medium">{panelTitle(id)}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{card.stateLabel}</span>
            </div>
            {card.badgeLabel ? (
              <div className="text-xs text-muted-foreground">{card.badgeLabel}</div>
            ) : null}
          </>
        ) : (
          <div className="truncate font-medium">{panelTitle(id)}</div>
        )}
        {hover.jumpList ? (
          <div
            className="flex flex-col"
            role="menu"
            aria-label={`${panelTitle(id)} jump list`}
            onKeyDown={(event) =>
              handleRovingKeyDown(event, '[role="menuitem"]', 'vertical', false)
            }
          >
            {card.actions.map((action, actionIndex) => (
              <Button
                variant="ghost"
                size="default"
                key={action.id}
                type="button"
                role="menuitem"
                tabIndex={actionIndex === 0 ? 0 : -1}
                data-pinned-hover-action={action.id}
                onClick={() => runAction(action.id)}
                className="rounded-sm px-2 py-1 text-start text-sm hover:bg-accent hover:text-accent-foreground"
              >
                {action.label}
              </Button>
            ))}
          </div>
        ) : null}
      </PreviewCardContent>
    </PreviewCard>
  );
}
