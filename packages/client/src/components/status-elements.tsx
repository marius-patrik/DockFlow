import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, BellOff, Check, CircleAlert, TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ArrowDown, ArrowUp, GitBranch } from '@/components/AnimatedIcon';
import { Tip } from '@/components/Tip';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from '@/components/ui/popover';
import { toast } from '@/components/ui/toast';
import { useSession } from '@/lib/auth-client';
import { openPanel } from '@/lib/layout';
import {
  clearNotifications,
  markNotificationsRead,
  runNotificationAction,
  unreadNotificationCount,
  useNotifications,
} from '@/lib/notifications';
import { resolveStatusItemDetail } from '@/lib/resolve-status-item-detail';
import { updateSettingsValues, useSetting } from '@/lib/settings';
import type { ShellRegionId } from '@/lib/shell-layout';
import { statusItemShedClass } from '@/lib/status-item-shed-class';
import { parseHiddenStatusItems, visibleStatusItems } from '@/lib/status-items';
import { type ToolbarStatusItem, useActiveToolbarContributions } from '@/lib/toolbar';
import { useTRPC } from '@/lib/trpc';

/**
 * Status-bar shell elements (VS Code parity slice 6, general
 * customisation): git branch picker, problems count, panel-contributed
 * status items with picker menus, and the notifications bell/centre.
 * Any profile can place these in any region; the VS Code profile's
 * status bar is just this set as layout data. Item visibility is the
 * `general.hiddenStatusItems` setting, toggled from the status bar's
 * right-click menu.
 */

export interface StatusElementProps {
  region: ShellRegionId;
}

const statusButtonClass = (region: ShellRegionId) =>
  `flex h-full items-center rounded-(--statusbar-item-radius) gap-(--tab-spacing) px-(--statusbar-item-padding-x) text-xs whitespace-nowrap hover:bg-(--statusbar-item-hover-background) hover:text-foreground ${
    region === 'sidebar' ? 'w-full py-1' : ''
  }`;

/** Branch name + sync counts; click opens the branch picker. */
export function GitStatusElement({ region }: StatusElementProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const gitStatus = useQuery({
    ...trpc.git.status.queryOptions(),
    enabled: Boolean(session),
  });
  const branches = useQuery({
    ...trpc.git.branches.queryOptions(),
    enabled: Boolean(session),
  });
  const invalidateGit = async () => {
    await queryClient.invalidateQueries(trpc.git.status.queryFilter());
    await queryClient.invalidateQueries(trpc.git.branches.queryFilter());
  };
  const onError = (error: { message: string }) =>
    toast.add({ title: 'Branch switch failed', description: error.message, type: 'error' });
  const checkout = useMutation(
    trpc.git.checkout.mutationOptions({
      onSuccess: async (data) => {
        toast.add({ title: `Switched to ${data.branch}` });
        await invalidateGit();
      },
      onError,
    }),
  );
  const createBranch = useMutation(
    trpc.git.createBranch.mutationOptions({
      onSuccess: async (data) => {
        toast.add({ title: `Switched to ${data.branch}` });
        await invalidateGit();
      },
      onError,
    }),
  );
  const dirty = gitStatus.data
    ? gitStatus.data.staged.length +
      gitStatus.data.unstaged.length +
      gitStatus.data.untracked.length
    : 0;
  const localBranches = (branches.data?.branches ?? []).filter((branch) => !branch.remote);
  const remoteBranches = (branches.data?.branches ?? []).filter((branch) => branch.remote);
  const switchTo = (name: string, remote: boolean) => {
    if (!remote) {
      checkout.mutate({ branch: name });
      return;
    }
    // Remote branch: check out the local namesake, creating a tracking
    // branch from the remote when none exists yet (VS Code behaviour).
    const localName = name.includes('/') ? name.slice(name.indexOf('/') + 1) : name;
    if (localBranches.some((branch) => branch.name === localName)) {
      checkout.mutate({ branch: localName });
    } else {
      createBranch.mutate({ name: localName, from: name });
    }
  };
  return (
    <DropdownMenu>
      <Tip content="Checkout branch">
        <DropdownMenuTrigger
          render={
            <Button
              variant="plain"
              size="none"
              type="button"
              className={`${statusButtonClass(region)} max-shell:[&>span]:hidden`}
            />
          }
        >
          <GitBranch className="size-3.5 shrink-0" />
          {gitStatus.data?.isRepo ? (
            <>
              <span className="font-medium text-foreground">{gitStatus.data.branch}</span>
              {gitStatus.data.ahead > 0 ? (
                <span className="flex items-center">
                  <ArrowUp className="size-3" />
                  {gitStatus.data.ahead}
                </span>
              ) : null}
              {gitStatus.data.behind > 0 ? (
                <span className="flex items-center">
                  <ArrowDown className="size-3" />
                  {gitStatus.data.behind}
                </span>
              ) : null}
              {dirty > 0 ? <Badge variant="secondary">{dirty} changed</Badge> : <span>clean</span>}
            </>
          ) : (
            <span>{session ? 'no repository' : 'sign in for git'}</span>
          )}
        </DropdownMenuTrigger>
      </Tip>
      <DropdownMenuContent side={region === 'statusbar' ? 'top' : 'bottom'} align="start">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Checkout branch</DropdownMenuLabel>
          {localBranches.length === 0 && remoteBranches.length === 0 ? (
            <DropdownMenuItem disabled>No branches</DropdownMenuItem>
          ) : null}
          {localBranches.map((branch) => (
            <DropdownMenuCheckboxItem
              key={`local-${branch.name}`}
              checked={branch.current}
              disabled={branch.current}
              onClick={() => branch.name && switchTo(branch.name, false)}
            >
              {branch.name}
            </DropdownMenuCheckboxItem>
          ))}
          {remoteBranches.length > 0 ? <DropdownMenuSeparator /> : null}
          {remoteBranches.map((branch) => (
            <DropdownMenuItem
              key={`remote-${branch.name}`}
              onClick={() => branch.name && switchTo(branch.name, true)}
            >
              {branch.name}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => openPanel('git')}>Open Source Control</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * Problems count (errors / warnings across LSP sessions); click opens
 * the Problems panel. General shell element — any profile can place it.
 */
export function ProblemsStatusElement({ region }: StatusElementProps) {
  const trpc = useTRPC();
  const { data: session } = useSession();
  const servers = useQuery({
    ...trpc.lsp.servers.queryOptions(),
    enabled: Boolean(session),
    refetchInterval: 5000,
  });
  const totals = (servers.data?.servers ?? []).reduce(
    (sum, server) => ({
      errors: sum.errors + server.diagnostics.errors,
      warnings: sum.warnings + server.diagnostics.warnings,
    }),
    { errors: 0, warnings: 0 },
  );
  return (
    <Tip content="Problems">
      <Button
        variant="ghost"
        size="default"
        type="button"
        onClick={() => openPanel('problems')}
        className={statusButtonClass(region)}
      >
        <CircleAlert className="size-3.5 shrink-0" />
        {totals.errors}
        <TriangleAlert className="size-3.5 shrink-0" />
        {totals.warnings}
      </Button>
    </Tip>
  );
}

function PanelStatusItem({ item, region }: { item: ToolbarStatusItem; region: ShellRegionId }) {
  // §11 shedding: below the standard breakpoint a contributed item with
  // an icon goes icon-only (the tooltip + aria-label keep its name);
  // label-only items keep their text — it is the whole signal. The
  // priority shed class additionally hides low-priority items whole.
  const shedLabel = region === 'statusbar' && item.icon;
  const shed = statusItemShedClass(item.priority, region);
  const label = (
    <>
      {item.icon ? <item.icon className="size-3.5 shrink-0" /> : null}
      <span className={shedLabel ? 'max-standard:hidden' : undefined}>{item.label}</span>
    </>
  );
  if (item.menu && item.menu.length > 0) {
    return (
      <DropdownMenu>
        <Tip content={item.tooltip ?? item.label}>
          <DropdownMenuTrigger
            render={
              <Button
                variant="plain"
                size="none"
                type="button"
                aria-label={item.label}
                className={`${statusButtonClass(region)} ${shed}`}
              />
            }
          >
            {label}
          </DropdownMenuTrigger>
        </Tip>
        <DropdownMenuContent
          side={region === 'statusbar' ? 'top' : 'bottom'}
          align="end"
          className="max-h-[min(70vh,var(--available-height))] overflow-y-auto"
        >
          {item.menu.map((entry) => (
            <div key={entry.id}>
              {entry.separatorBefore ? <DropdownMenuSeparator /> : null}
              <DropdownMenuItem disabled={entry.disabled} onClick={entry.onSelect}>
                <span className="flex w-4 shrink-0 items-center justify-center">
                  {entry.checked ? <Check className="size-3.5" /> : null}
                </span>
                {entry.label}
              </DropdownMenuItem>
            </div>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }
  const detail = resolveStatusItemDetail(item);
  if (detail) {
    return (
      <Popover>
        <Tip content={item.tooltip ?? item.label}>
          <PopoverTrigger
            render={
              <Button
                variant="plain"
                size="none"
                type="button"
                aria-label={item.label}
                className={`${statusButtonClass(region)} ${shed}`}
              />
            }
          >
            {label}
          </PopoverTrigger>
        </Tip>
        <PopoverContent side={region === 'statusbar' ? 'top' : 'bottom'} align="end">
          <PopoverHeader>
            <PopoverTitle>{detail.title}</PopoverTitle>
            {detail.description ? (
              <PopoverDescription>{detail.description}</PopoverDescription>
            ) : null}
          </PopoverHeader>
          {detail.rows.length > 0 ? (
            <dl className="grid gap-1">
              {detail.rows.map((row) => (
                <div key={row.label} className="flex items-baseline justify-between gap-3">
                  <dt className="text-muted-foreground">{row.label}</dt>
                  <dd className="min-w-0 truncate font-medium">{row.value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          {item.onSelect ? (
            <Button
              variant="outline"
              size="sm"
              type="button"
              onClick={item.onSelect}
              className="self-start rounded-md border border-border px-2 py-1 text-xs font-medium hover:bg-accent"
            >
              {item.tooltip ?? item.label}
            </Button>
          ) : null}
        </PopoverContent>
      </Popover>
    );
  }
  if (item.onSelect) {
    return (
      <Tip content={item.tooltip ?? item.label}>
        <Button
          variant="plain"
          size="none"
          type="button"
          aria-label={item.label}
          onClick={item.onSelect}
          className={`${statusButtonClass(region)} ${shed}`}
        >
          {label}
        </Button>
      </Tip>
    );
  }
  return (
    <span
      className={`flex items-center gap-(--tab-spacing) px-(--statusbar-item-padding-x) ${shed}`}
    >
      {label}
    </span>
  );
}

/** Status items contributed by the active panel, minus hidden toggles. */
export function PanelStatusElement({ region }: StatusElementProps) {
  const contributions = useActiveToolbarContributions();
  const hidden = parseHiddenStatusItems(useSetting<unknown>('general.hiddenStatusItems'));
  const items = visibleStatusItems(contributions.status, hidden);
  if (items.length === 0) return null;
  return (
    <div
      className={`flex text-xs whitespace-nowrap ${
        region === 'sidebar'
          ? 'flex-col gap-(--shell-spacing) px-(--tab-spacing) py-(--shell-spacing)'
          : 'items-center'
      }`}
    >
      {items.map((item) => (
        <PanelStatusItem key={item.id} item={item} region={region} />
      ))}
    </div>
  );
}

/**
 * Notifications bell + centre: recent toasts (including ones suppressed
 * by do-not-disturb / zen), unread count, DND toggle, clear all.
 */
export function NotificationsStatusElement({ region }: StatusElementProps) {
  const { t } = useTranslation();
  const notifications = useNotifications();
  const unread = unreadNotificationCount(notifications);
  const doNotDisturb = useSetting<boolean>('general.notificationsDoNotDisturb') === true;
  const Icon = doNotDisturb ? BellOff : Bell;
  return (
    <DropdownMenu
      onOpenChange={(open) => {
        if (open) markNotificationsRead();
      }}
    >
      <Tip content={doNotDisturb ? 'Notifications (do not disturb)' : 'Notifications'}>
        <DropdownMenuTrigger
          render={
            <Button
              variant="plain"
              size="none"
              type="button"
              aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
              className={`${statusButtonClass(region)} relative`}
            />
          }
        >
          <Icon className="size-3.5 shrink-0" />
          {unread > 0 ? (
            <span
              data-notification-unread={unread}
              className="absolute top-0.5 end-0.5 flex min-w-3.5 items-center justify-center rounded-full bg-primary px-0.5 text-micro leading-badge font-medium text-primary-foreground"
            >
              {unread > 99 ? '99+' : unread}
            </span>
          ) : null}
        </DropdownMenuTrigger>
      </Tip>
      <DropdownMenuContent
        side={region === 'statusbar' ? 'top' : 'bottom'}
        align="end"
        className="max-h-[min(70vh,var(--available-height))] w-80 overflow-y-auto"
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel data-notification-center-header>Notifications</DropdownMenuLabel>
          {notifications.length === 0 ? (
            <DropdownMenuItem disabled>No notifications</DropdownMenuItem>
          ) : (
            notifications.map((entry) => (
              <DropdownMenuItem
                key={entry.id}
                className="items-start whitespace-normal"
                onClick={
                  entry.decision
                    ? () => runNotificationAction(entry.id)
                    : entry.panelId
                      ? () => openPanel(entry.panelId as Parameters<typeof openPanel>[0])
                      : undefined
                }
              >
                <span className="flex min-w-0 flex-col">
                  <span className="font-medium">{entry.title}</span>
                  {entry.decision ? (
                    <span className="text-xs font-medium text-warning">
                      {t('panelUx.notificationNeedsDecision')}
                      {entry.actionLabel ? ` · ${entry.actionLabel}` : ''}
                    </span>
                  ) : null}
                  {entry.description ? (
                    <span className="text-xs text-muted-foreground">{entry.description}</span>
                  ) : null}
                  <span className="text-caption text-muted-foreground">
                    {new Date(entry.at).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                    {entry.type ? ` · ${entry.type}` : ''}
                  </span>
                </span>
              </DropdownMenuItem>
            ))
          )}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuCheckboxItem
          checked={doNotDisturb}
          onClick={() =>
            updateSettingsValues({ 'general.notificationsDoNotDisturb': !doNotDisturb })
          }
        >
          Do not disturb
        </DropdownMenuCheckboxItem>
        <DropdownMenuItem disabled={notifications.length === 0} onClick={clearNotifications}>
          Clear all notifications
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
