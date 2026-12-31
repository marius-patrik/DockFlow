import { resolveEditorActionsLocation } from '@dockflow/lib/workbench-options/resolve-settings-batch3';
import { ChevronDown, CircleHelp, Ellipsis } from 'lucide-react';
import { Fragment, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Tip } from '@/components/Tip';
import { ToolbarDropdownItems } from '@/components/toolbar-items';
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
import { bindingLabel, useKeybindingsVersion } from '@/lib/keybindings';
import { resolveActionShortcutHint } from '@/lib/menu/resolve-action-shortcut-hint';
import { partitionToolbarOverflow } from '@/lib/partition-toolbar-overflow';
import { isShellElementVisible } from '@/lib/shell-layout';
import type { MergedContributions, ToolbarAction } from '@/lib/toolbar';
import { toolbarButtonShowsLabel } from '@/lib/toolbar-button-label';
import { applyToolbarCustomisation } from '@/lib/toolbar-customisation/apply-toolbar-customisation';
import { moveToolbarAction } from '@/lib/toolbar-customisation/move-toolbar-action';
import { resolveToolbarCustomisation } from '@/lib/toolbar-customisation/resolve-toolbar-customisation';
import { toggleToolbarActionHidden } from '@/lib/toolbar-customisation/toggle-toolbar-action-hidden';
import { toolbarRowTotalPx } from '@/lib/toolbar-row-total-px';
import { useAppStore } from '@/store/app-store';
import { updateSettingsValues } from '../lib/update-settings-values';
import { useActiveToolbarContributions } from '../lib/use-active-toolbar-contributions';
import { useSetting } from '../lib/use-setting';
import { useToolbarContributionsFor } from '../lib/use-toolbar-contributions-for';

/**
 * The global toolbar (.agents/requirements/global-toolbar.md): the single toolbar
 * surface for every tab, placed in the titlebar by default as the
 * `toolbar-actions` shell-layout element (movable in edit mode). It
 * renders the focused target's chip + actions first, then the active
 * panel's actions, from the toolbar hook registry. When the global
 * toolbar is not visible (titlebar hidden, or the element not placed
 * in a visible region) each panel renders its own toolbar instead
 * (`PanelToolbar`, general.panelToolbar: auto|always|never).
 */

export const GAP_PX = 2;
export const OVERFLOW_BUTTON_PX = 30;

function ToolbarButton({ action, showLabel }: { action: ToolbarAction; showLabel: boolean }) {
  useKeybindingsVersion();
  const hint = resolveActionShortcutHint(action, bindingLabel);
  const pressed = action.checked === true;
  // A button that shows its label (icons-labels mode, or an icon-less
  // action in icons mode) sizes to the label; icon-only sizing would
  // squeeze the nowrap label into a fixed square overlapping its
  // neighbours (toolbar-button-label.ts).
  const labelVisible = toolbarButtonShowsLabel(showLabel, Boolean(action.icon));
  const button = (
    <Button
      variant="ghost"
      size={labelVisible ? 'sm' : 'icon'}
      className={`${labelVisible ? 'h-7 gap-1.5 px-2 text-xs' : 'size-7'} shrink-0 ${
        action.destructive ? 'text-destructive hover:text-destructive' : ''
      }`}
      disabled={action.disabled}
      aria-label={action.label}
      aria-pressed={action.checked !== undefined ? pressed : undefined}
      data-highlight-active={pressed || undefined}
      onClick={action.submenu?.length ? undefined : () => action.onSelect?.()}
    >
      {action.icon ? <action.icon className="size-4" /> : null}
      {labelVisible ? <span className="whitespace-nowrap">{action.label}</span> : null}
      {action.submenu?.length ? <ChevronDown className="size-3 opacity-60" /> : null}
    </Button>
  );
  if (action.submenu?.length) {
    return (
      <DropdownMenu>
        <Tip content={action.label} shortcut={hint} consequence={action.consequence}>
          <DropdownMenuTrigger render={button} />
        </Tip>
        <DropdownMenuContent
          align="end"
          className="max-h-(--available-height) overflow-y-auto"
        >
          <ToolbarDropdownItems items={action.submenu} />
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }
  return (
    <Tip content={action.label} shortcut={hint} consequence={action.consequence}>
      {button}
    </Tip>
  );
}

export function GlobalToolbar({ region }: { region: 'titlebar' | 'statusbar' | 'sidebar' }) {
  const actionsLocation = resolveEditorActionsLocation(
    useSetting('workbench.editor.editorActionsLocation'),
  );
  const contributions = useActiveToolbarContributions();
  const activePanelId = useAppStore((state) => state.activePanelId);
  if (actionsLocation === 'hidden') return null;
  return <ToolbarRow contributions={contributions} region={region} helpPanelId={activePanelId} />;
}

function ToolbarRow({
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
    // Fractional contentRect width, the same precision as the
    // rect-measured button widths below: integer clientWidth rounds
    // the allocation down under a fractional row total, so the
    // partition overflowed an action by an epsilon even when the
    // row had its full width.
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width;
      if (width === undefined) return;
      setAvailable((prev) => (prev === width ? prev : width));
    });
    observer.observe(container);
    setAvailable(container.getBoundingClientRect().width);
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
  // Width is the full measured row, never the partitioned row, and
  // never a function of the partition outcome: with basis auto the
  // container's allocation follows its visible content, so each
  // partition shrink fed the ResizeObserver a smaller `available`
  // and the row cascaded down to More+help alone (measured at
  // 1600px). Adding the More button's width only once something
  // overflowed reintroduced the same feedback in the other
  // direction: an epsilon shortfall overflowed one action, the
  // width grew 30px into the titlebar's free space, `available`
  // jumped above the row total, the overflow vanished, and the bar
  // jiggled side to side forever (geometry trace in #1831). The
  // More button needs no basis of its own — the partition reserves
  // it inside the allocated width. Rounded up, so the allocation
  // is never an epsilon under the fractional measured total.
  // Width, not flex-basis: intrinsic sizing up the shell-element
  // chain reads a definite width but ignores a nested item's
  // flex-basis (measured: basis 384px still allocated 52px).
  const rowBasisPx =
    widths.length === actions.length && actions.length > 0
      ? Math.ceil(toolbarRowTotalPx(actions.length, widths, reservedPx, GAP_PX))
      : undefined;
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

  return (
    <div
      ref={setContainer}
      data-global-toolbar
      className={`relative flex min-w-0 shrink items-center gap-0.5 ${
        region === 'sidebar' ? 'flex-wrap' : 'overflow-hidden'
      }`}
      style={
        region === 'sidebar' || rowBasisPx === undefined ? undefined : { width: `${rowBasisPx}px` }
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
          <DropdownMenuContent
            align="end"
            className="max-h-(--available-height) overflow-y-auto"
          >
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

/**
 * Per-panel toolbar fallback: rendered at the top of every panel when
 * the global toolbar element is not visible (hidden titlebar / not
 * placed), or always/never per general.panelToolbar. Menus the hidden
 * menubar would have carried (File/Edit/View/panel) become dropdown
 * buttons ahead of the panel's actions, so nothing is unreachable.
 */
export function PanelToolbar({ panelId }: { panelId: string }) {
  const mode = useSetting<string>('general.panelToolbar');
  const actionsLocation = resolveEditorActionsLocation(
    useSetting('workbench.editor.editorActionsLocation'),
  );
  const globalVisible = useAppStore((state) =>
    isShellElementVisible(state.shellLayout, 'toolbar-actions'),
  );
  const contributions = useToolbarContributionsFor(panelId);
  if (mode === 'never' || actionsLocation !== 'default') return null;
  if (mode !== 'always' && globalVisible) return null;
  const menus: ToolbarAction[] = (
    [
      ['File', contributions.menus.file],
      ['Edit', contributions.menus.edit],
      ['View', contributions.menus.view],
      ...(contributions.menus.panel
        ? [[contributions.menus.panel.label, contributions.menus.panel.items] as const]
        : []),
    ] as [string, ToolbarAction[]][]
  )
    .filter(([, items]) => items.length > 0)
    .map(([label, items]) => ({
      id: `panel-toolbar-menu-${label.toLowerCase()}`,
      label,
      submenu: items,
    }));
  if (
    menus.length === 0 &&
    contributions.actions.length === 0 &&
    !contributions.focus &&
    !contextualHelpTopic(panelId)
  ) {
    return null;
  }
  return (
    <div
      data-panel-toolbar={panelId}
      className="flex shrink-0 items-center overflow-hidden border-b px-(--panel-toolbar-padding)"
      style={{
        height: 'var(--panel-toolbar-height)',
        background: 'var(--panel-toolbar-background)',
        color: 'var(--panel-toolbar-foreground)',
        borderColor: 'var(--panel-toolbar-border)',
      }}
    >
      <ToolbarRow
        contributions={contributions}
        region="panel"
        extraActions={menus}
        helpPanelId={panelId}
      />
    </div>
  );
}
