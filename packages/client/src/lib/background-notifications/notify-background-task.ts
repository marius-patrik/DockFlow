import { toast } from '@/components/ui/toast';
import { openPanel } from '@/lib/layout/open-panel';
import type { PanelId } from '@/lib/layout/panel-ids';
import { backgroundNotificationSettings } from '@/lib/notification-preferences/background-notification-settings';
import { useAppStore } from '@/store/app-store';
import {
  type BackgroundTaskOutcome,
  resolveBackgroundNotification,
} from './resolve-background-notification';

/**
 * Long terminal commands announce themselves here (UX §13); agent
 * turns and video jobs share the same away/enabled rules through
 * resolveAgentNotification / resolveBackgroundTaskNotifications. Away-only, gated by the user's background-task
 * settings and the ordinary category/quiet-hours toast gate, with an
 * Open action and a bell record that deep-links back to the surface
 * that finished (`data: { panelId }`). Returns whether it notified.
 */
export function notifyBackgroundTask(input: {
  panelId: PanelId;
  outcome: BackgroundTaskOutcome;
  title: string;
  description?: string | undefined;
  openLabel: string;
  /** Run length for frequent short work; omit to always notify away. */
  durationMs?: number | undefined;
  /** Deep link beyond opening the panel (e.g. a conversation). */
  onOpen?: (() => void) | undefined;
}): boolean {
  const settings = backgroundNotificationSettings();
  const decision = resolveBackgroundNotification({
    outcome: input.outcome,
    enabled: settings.enabled,
    documentHidden: typeof document !== 'undefined' && document.hidden,
    panelActive: useAppStore.getState().activePanelId === input.panelId,
    durationMs: input.durationMs,
    minDurationMs: settings.minDurationMs,
  });
  if (!decision) return false;
  toast.add({
    type: decision.type,
    ...(decision.timeoutMs !== undefined ? { timeout: decision.timeoutMs } : {}),
    title: input.title,
    ...(input.description ? { description: input.description } : {}),
    data: { panelId: input.panelId },
    actionProps: {
      children: input.openLabel,
      onClick: input.onOpen ?? (() => openPanel(input.panelId)),
    },
  });
  return true;
}
