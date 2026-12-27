import { ChevronDown, Ellipsis } from 'lucide-react';
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Tip } from '@/components/Tip';
import { ToolbarDropdownItems } from '@/components/toolbar-items';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Separator } from '@/components/ui/separator';
import { parseMenubarConfig, resolveMenubarMenus } from '@/lib/menubar-config';
import { useSetting } from '@/lib/settings';
import { isShellElementVisible } from '@/lib/shell-layout';
import {
  type MergedContributions,
  type ToolbarAction,
  useActiveToolbarContributions,
  useToolbarContributionsFor,
} from '@/lib/toolbar';
import { useAppStore } from '@/store/app-store';

/**
 * The global toolbar (docs/plans/global-toolbar.md): the single toolbar
 * surface for every tab, placed in the titlebar by default as the
 * `toolbar-actions` shell-layout element (movable in edit mode). It
 * renders the focused target's chip + actions first, then the active
 * panel's actions, from the toolbar hook registry. When the global
 * toolbar is not visible (titlebar hidden, or the element not placed
 * in a visible region) each panel renders its own toolbar instead
 * (`PanelToolbar`, general.panelToolbar: auto|always|never).
 */

const GAP_PX = 2;
const OVERFLOW_BUTTON_PX = 30;

function ToolbarButton({ action, showLabel }: { action: ToolbarAction; showLabel: boolean }) {
  const pressed = action.checked === true;
  const button = (
    <Button
      variant="ghost"
      size={showLabel ? 'sm' : 'icon'}
      className={`${showLabel ? 'h-7 gap-1.5 px-2 text-xs' : 'size-7'} shrink-0 ${
        pressed ? 'bg-accent text-accent-foreground' : ''
      } ${action.destructive ? 'text-destructive hover:text-destructive' : ''}`}
      disabled={action.disabled}
      aria-label={action.label}
      aria-pressed={action.checked !== undefined ? pressed : undefined}
      data-highlight-active={pressed || undefined}
      onClick={action.submenu?.length ? undefined : () => action.onSelect?.()}
    >
      {action.icon ? <action.icon className="size-4" /> : null}
      {showLabel || !action.icon ? <span className="whitespace-nowrap">{action.label}</span> : null}
      {action.submenu?.length ? <ChevronDown className="size-3 opacity-60" /> : null}
    </Button>
  );
  if (action.submenu?.length) {
    return (
      <DropdownMenu>
        <Tip content={action.label} shortcut={action.shortcut}>
          <DropdownMenuTrigger render={button} />
        </Tip>
        <DropdownMenuContent align="end" className="max-h-[70vh] overflow-y-auto">
          <ToolbarDropdownItems items={action.submenu} />
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }
  return (
    <Tip content={action.label} shortcut={action.shortcut}>
      {button}
    </Tip>
  );
}

export function GlobalToolbar({ region }: { region: 'titlebar' | 'statusbar' | 'sidebar' }) {
  const contributions = useActiveToolbarContributions();
  return <ToolbarRow contributions={contributions} region={region} />;
}

function ToolbarRow({
  contributions,
  region,
  extraActions = [],
}: {
  contributions: MergedContributions;
  region: 'titlebar' | 'statusbar' | 'sidebar' | 'panel';
  extraActions?: ToolbarAction[];
}) {
  const labels = useSetting<string>('general.toolbarLabels');
  const editMode = useAppStore((state) => state.shellEditMode);
  const showLabel = labels === 'icons-labels' && region !== 'sidebar';
  const actions = [...extraActions, ...contributions.actions];
  const focus = contributions.focus;

  // Overflow: measure a hidden clone row once per action set, then fit
  // as many buttons as the container allows; the rest go to "More".
  const containerRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const [available, setAvailable] = useState(Number.POSITIVE_INFINITY);
  const [widths, setWidths] = useState<number[]>([]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || region === 'sidebar') return;
    const observer = new ResizeObserver(() => setAvailable(container.clientWidth));
    observer.observe(container);
    setAvailable(container.clientWidth);
    return () => observer.disconnect();
  }, [region]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: re-measure when the action set or label mode changes
  useLayoutEffect(() => {
    const measure = measureRef.current;
    if (!measure) return;
    setWidths(
      [...measure.children].map((child) => (child as HTMLElement).getBoundingClientRect().width),
    );
  }, [actions, showLabel, focus]);

  if (actions.length === 0 && !focus) {
    return editMode && region !== 'panel' ? (
      <span className="px-1.5 py-1 text-xs whitespace-nowrap text-muted-foreground">
        Global toolbar
      </span>
    ) : null;
  }

  let visibleCount = actions.length;
  if (region !== 'sidebar' && widths.length === actions.length && Number.isFinite(available)) {
    let used = focus ? 132 : 0; // target chip budget (max-w-32 + gap)
    visibleCount = 0;
    for (const width of widths) {
      const next = used + (visibleCount > 0 ? GAP_PX : 0) + width;
      const remaining = actions.length - visibleCount - 1;
      if (next + (remaining > 0 ? GAP_PX + OVERFLOW_BUTTON_PX : 0) > available) break;
      used = next;
      visibleCount += 1;
    }
  }
  const visible = actions.slice(0, visibleCount);
  const overflow = actions.slice(visibleCount);

  return (
    <div
      ref={containerRef}
      data-global-toolbar
      className={`relative flex min-w-0 items-center gap-0.5 ${
        region === 'sidebar' ? 'flex-wrap' : 'overflow-hidden'
      }`}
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
              className="h-[calc(var(--chrome-element-height)-2*var(--shell-spacing))] shrink-0 self-center"
            />
          ) : null}
        </>
      ) : null}
      {visible.map((action) => (
        <Fragment key={action.id}>
          {action.separatorBefore ? (
            <Separator
              orientation="vertical"
              className="h-[calc(var(--chrome-element-height)-2*var(--shell-spacing))] shrink-0 self-center"
            />
          ) : null}
          <ToolbarButton action={action} showLabel={showLabel} />
        </Fragment>
      ))}
      {overflow.length > 0 ? (
        <DropdownMenu>
          <Tip content="More actions">
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7 shrink-0"
                  aria-label="More actions"
                />
              }
            >
              <Ellipsis className="size-4" />
            </DropdownMenuTrigger>
          </Tip>
          <DropdownMenuContent align="end" className="max-h-[70vh] overflow-y-auto">
            <ToolbarDropdownItems items={overflow} />
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
      {/* Hidden measuring row: same buttons, off-flow, for overflow math. */}
      <div
        ref={measureRef}
        aria-hidden="true"
        // @ts-expect-error inert is valid HTML; React types lag
        inert=""
        className="pointer-events-none invisible absolute top-0 left-0 flex items-center gap-0.5"
      >
        {actions.map((action) => (
          <span key={action.id} className="flex shrink-0 items-center gap-0.5">
            {action.separatorBefore ? <span className="w-px shrink-0" /> : null}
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
  const globalVisible = useAppStore((state) =>
    isShellElementVisible(state.shellLayout, 'toolbar-actions'),
  );
  const editMode = useAppStore((state) => state.shellEditMode);
  const contributions = useToolbarContributionsFor(panelId);
  const menubarConfig = parseMenubarConfig(useSetting('general.menubar'));
  if (mode === 'never') return null;
  if (mode !== 'always' && (globalVisible || editMode)) return null;
  // Same menubar layer data as the shell menubar, for the menus this
  // fallback carries (File/Edit/View/panel).
  const menus: ToolbarAction[] = resolveMenubarMenus(menubarConfig, [
    { id: 'file', label: 'File', items: contributions.menus.file },
    { id: 'edit', label: 'Edit', items: contributions.menus.edit },
    { id: 'view', label: 'View', items: contributions.menus.view },
    {
      id: 'panel',
      label: contributions.menus.panel?.label ?? 'Panel',
      items: contributions.menus.panel?.items ?? [],
    },
  ]).map((menu) => ({
    id: `panel-toolbar-menu-${menu.id}`,
    label: menu.label,
    submenu: menu.items,
  }));
  if (menus.length === 0 && contributions.actions.length === 0 && !contributions.focus) {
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
      <ToolbarRow contributions={contributions} region="panel" extraActions={menus} />
    </div>
  );
}
