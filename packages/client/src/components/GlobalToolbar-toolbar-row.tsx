import { CircleHelp, Ellipsis } from 'lucide-react';
import { Fragment, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Tip } from '@/components/Tip';
import { ToolbarDropdownItems } from '@/components/toolbar-dropdown-items';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Separator } from '@/components/ui/separator';
import { contextualHelpTopic } from '@/lib/help/contextual-help';
import { partitionToolbarOverflow } from '@/lib/partition-toolbar-overflow';
import type { MergedContributions, ToolbarAction } from '@/lib/toolbar';
import { applyToolbarCustomisation } from '@/lib/toolbar-customisation/apply-toolbar-customisation';
import { moveToolbarAction } from '@/lib/toolbar-customisation/move-toolbar-action';
import { resolveToolbarCustomisation } from '@/lib/toolbar-customisation/resolve-toolbar-customisation';
import { toggleToolbarActionHidden } from '@/lib/toolbar-customisation/toggle-toolbar-action-hidden';
import { updateSettingsValues } from '@/lib/update-settings-values';
import { useSetting } from '@/lib/use-setting';
import { useAppStore } from '@/store/app-store';
import { GAP_PX, OVERFLOW_BUTTON_PX } from './GlobalToolbar';
import { ToolbarButton } from './GlobalToolbar-toolbar-button';

export function ToolbarRow({
  contributions,
  region,
  extraActions = [],
  helpPanelId,
}: {
  contributions: MergedContributions;
  region: 'titlebar' | 'statusbar' | 'sidebar' | 'panel';
  extraActions?: ToolbarAction[];
  /** Panel the contextual-help `?` explains, when it has a topic. */
  helpPanelId?: string | null;
}) {
  const { t } = useTranslation();
  const labels = useSetting<string>('general.toolbarLabels');
  const editMode = useAppStore((state) => state.shellEditMode);
  const showLabel = labels === 'icons-labels' && region !== 'sidebar';
  // User customisation (UX §20 Shell): hidden actions drop out and the
  // stored order leads; extra actions (panel menus) are never hidden.
  const customisationRaw = useSetting('general.toolbarActionCustomisation');
  const customisation = useMemo(
    () => resolveToolbarCustomisation(customisationRaw),
    [customisationRaw],
  );
  const customisedActions = useMemo(
    () => applyToolbarCustomisation(contributions.actions, customisation),
    [contributions.actions, customisation],
  );
  const actions = useMemo(
    () => [...extraActions, ...customisedActions],
    [extraActions, customisedActions],
  );
  const hiddenCount = contributions.actions.length - customisedActions.length;
  const writeCustomisation = (next: typeof customisation) =>
    updateSettingsValues({ 'general.toolbarActionCustomisation': next });
  const customiseItems: ToolbarAction[] = [
    ...customisedActions,
    ...contributions.actions.filter((action) => customisation.hidden.includes(action.id)),
  ].map((action) => {
    const visibleIds = customisedActions.map((entry) => entry.id);
    const index = visibleIds.indexOf(action.id);
    return {
      id: `customise-${action.id}`,
      label: action.label,
      ...(action.icon ? { icon: action.icon } : {}),
      submenu: [
        {
          id: `customise-${action.id}-show`,
          label: t('panelUx.toolbarShow'),
          checked: index >= 0,
          onSelect: () =>
            writeCustomisation(toggleToolbarActionHidden(customisationRaw, action.id)),
        },
        {
          id: `customise-${action.id}-earlier`,
          label: t('panelUx.toolbarMoveEarlier'),
          disabled: index <= 0,
          onSelect: () =>
            writeCustomisation(moveToolbarAction(customisationRaw, visibleIds, action.id, -1)),
        },
        {
          id: `customise-${action.id}-later`,
          label: t('panelUx.toolbarMoveLater'),
          disabled: index < 0 || index >= visibleIds.length - 1,
          onSelect: () =>
            writeCustomisation(moveToolbarAction(customisationRaw, visibleIds, action.id, 1)),
        },
      ],
    };
  });
  const focus = contributions.focus;

  // Overflow: measure a hidden clone row once per action set, then fit
  // as many buttons as the container allows; the rest go to "More".
  // The container is state via a callback ref, not a plain ref: this
  // row renders null while no panel contributes actions (the shell at
  // startup), and the toolbar element mounts only when the first
  // action set arrives (e.g. opening Document). An effect keyed on
  // region alone ran once against the null render, never observed the
  // mounted container, and `available` stayed Infinity — every action
  // rendered and the titlebar row clipped at 1600px instead of
  // overflowing into "More". Layout effect, so the first measured
  // width lands before paint.
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const [available, setAvailable] = useState(Number.POSITIVE_INFINITY);
  const [widths, setWidths] = useState<number[]>([]);

  useLayoutEffect(() => {
    if (!container || region === 'sidebar') return;
    const observer = new ResizeObserver(() =>
      setAvailable((prev) => (prev === container.clientWidth ? prev : container.clientWidth)),
    );
    observer.observe(container);
    setAvailable(container.clientWidth);
    return () => observer.disconnect();
  }, [container, region]);

  useLayoutEffect(() => {
    void [actions, showLabel, focus]; // trigger only: re-measure when the action set or label mode changes
    const measure = measureRef.current;
    if (!measure) return;
    const next = [...measure.children].map(
      (child) => (child as HTMLElement).getBoundingClientRect().width,
    );
    setWidths((prev) =>
      prev.length === next.length && prev.every((width, index) => width === next[index])
        ? prev
        : next,
    );
  }, [actions, showLabel, focus]);

  const helpTopic = contextualHelpTopic(helpPanelId);
  if (actions.length === 0 && !focus && !helpTopic) {
    return editMode && region !== 'panel' ? (
      <span className="px-1.5 py-1 text-xs whitespace-nowrap text-muted-foreground">
        Global toolbar
      </span>
    ) : null;
  }

  // Overflow by priority (UX §20 Shell): the highest-priority actions
  // stay visible, the rest move into "More"; both keep registration
  // order. Target chip budget (max-w-32 + gap) plus the `?` reserve.
  const reservedPx = (focus ? 136 : 0) + (helpTopic ? 32 : 0);
  const { visible, overflow } =
    region === 'sidebar' || !Number.isFinite(available)
      ? { visible: actions, overflow: [] as ToolbarAction[] }
      : partitionToolbarOverflow(
          actions,
          widths,
          available,
          reservedPx,
          GAP_PX,
          OVERFLOW_BUTTON_PX,
        );
  // Width is the full measured row, never the partitioned row:
  // with basis auto the container's allocation follows its visible
  // content, so each partition shrink fed the ResizeObserver a
  // smaller `available` and the row cascaded down to More+help alone
  // (measured at 1600px). A constant basis makes the allocation a
  // function of the titlebar and the full action set only; the
  // partition then fits inside it and stays put. The More button's
  // width joins once something actually overflows. Width, not
  // flex-basis: intrinsic sizing up the shell-element chain reads a
  // definite width but ignores a nested item's flex-basis (measured:
  // basis 384px still allocated 52px).
  const measuredTotalPx =
    widths.length === actions.length && actions.length > 0
      ? reservedPx +
        widths.reduce((sum, width) => sum + width, 0) +
        GAP_PX * Math.max(0, actions.length - 1) +
        (overflow.length > 0 ? OVERFLOW_BUTTON_PX : 0)
      : undefined;

  return (
    <div
      ref={setContainer}
      data-global-toolbar
      className={`relative flex min-w-0 shrink items-center gap-0.5 ${
        region === 'sidebar' ? 'flex-wrap' : 'overflow-hidden'
      }`}
      style={
        region === 'sidebar' || measuredTotalPx === undefined
          ? undefined
          : { width: `${measuredTotalPx}px` }
      }
    >
      {focus ? (
        <>
          <Tip content={`${focus.type}: ${focus.label}`}>
            <span className="max-w-32 shrink truncate rounded-md bg-accent/60 px-1.5 py-0.5 text-xs whitespace-nowrap text-accent-foreground">
              {focus.label}
            </span>
          </Tip>
          {visible.length > 0 ? (
            <Separator
              orientation="vertical"
              className="h-[calc(var(--chrome-element-height)-2*var(--separator-inset))] shrink-0 self-center"
            />
          ) : null}
        </>
      ) : null}
      {visible.map((action) => (
        <Fragment key={action.id}>
          {action.separatorBefore ? (
            <Separator
              orientation="vertical"
              className="h-[calc(var(--chrome-element-height)-2*var(--separator-inset))] shrink-0 self-center"
            />
          ) : null}
          <ToolbarButton action={action} showLabel={showLabel} />
        </Fragment>
      ))}
      {overflow.length > 0 || hiddenCount > 0 || editMode ? (
        <DropdownMenu>
          <Tip content={t('panelUx.toolbarMoreActions')}>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7 shrink-0"
                  aria-label={t('panelUx.toolbarMoreActions')}
                />
              }
            >
              <Ellipsis className="size-4" />
            </DropdownMenuTrigger>
          </Tip>
          <DropdownMenuContent align="end" className="max-h-[70vh] overflow-y-auto">
            <ToolbarDropdownItems items={overflow} />
            {customiseItems.length > 0 ? (
              <>
                {overflow.length > 0 ? <DropdownMenuSeparator /> : null}
                <DropdownMenuGroup>
                  <DropdownMenuLabel>{t('panelUx.toolbarCustomise')}</DropdownMenuLabel>
                  <ToolbarDropdownItems items={customiseItems} />
                  {customisation.order.length > 0 || customisation.hidden.length > 0 ? (
                    <ToolbarDropdownItems
                      items={[
                        {
                          id: 'customise-reset',
                          label: t('panelUx.toolbarResetCustomisation'),
                          separatorBefore: true,
                          onSelect: () => writeCustomisation({ order: [], hidden: [] }),
                        },
                      ]}
                    />
                  ) : null}
                </DropdownMenuGroup>
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
      {helpTopic ? (
        <Tip content={t('help.contextButton')}>
          <Button
            variant="ghost"
            size="icon"
            className="size-7 shrink-0"
            aria-label={t('help.contextButton')}
            data-contextual-help-button={helpTopic.panelId}
            onClick={() =>
              window.dispatchEvent(
                new CustomEvent('dockflow:help', {
                  detail: { section: 'context', panelId: helpTopic.panelId },
                }),
              )
            }
          >
            <CircleHelp className="size-4" />
          </Button>
        </Tip>
      ) : null}
      {/* Hidden measuring row: same buttons, off-flow, for overflow math. */}
      <div
        ref={measureRef}
        aria-hidden="true"
        inert
        className="pointer-events-none invisible absolute top-0 start-0 flex items-center gap-0.5"
      >
        {actions.map((action) => (
          <span key={action.id} className="flex shrink-0 items-center gap-0.5">
            {action.separatorBefore ? (
              <span
                className="h-[calc(var(--chrome-element-height)-2*var(--separator-inset))] w-(--menu-separator-height) shrink-0 self-center bg-(--menu-separator-color)"
                aria-hidden
              />
            ) : null}
            <ToolbarButton action={action} showLabel={showLabel} />
          </span>
        ))}
      </div>
    </div>
  );
}
