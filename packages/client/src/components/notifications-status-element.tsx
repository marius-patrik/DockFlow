import { Bell, BellOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Tip } from '@/components/Tip';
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
import { clearNotifications } from '@/lib/clear-notifications';
import { openPanel } from '@/lib/layout';
import { markNotificationsRead } from '@/lib/mark-notifications-read';
import { runNotificationAction } from '@/lib/run-notification-action';
import { unreadNotificationCount } from '@/lib/unread-notification-count';
import { updateSettingsValues } from '@/lib/update-settings-values';
import { useNotifications } from '@/lib/use-notifications';
import { useSetting } from '@/lib/use-setting';
import type { StatusElementProps } from './status-elements';
import { statusButtonClass } from './status-elements-status-button-class';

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
