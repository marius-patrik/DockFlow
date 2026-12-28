'use client';

import { Toast as ToastPrimitive } from '@base-ui/react/toast';
import { cn } from 'cn';
import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
  XIcon,
} from 'lucide-react';
import type * as React from 'react';
import { Button } from '@/components/ui/button';
import { type ErrorCopyParts, errorCopy } from '@/lib/microcopy/error-copy';
import { type SuccessCopyParts, successCopy } from '@/lib/microcopy/success-copy';
import { notificationAllowed } from '@/lib/notification-preferences/notification-gate';
import { recordNotification, resolveNotification } from '@/lib/notifications';
import { announceOsNotification } from '@/lib/os-notifications/os-notification-gate';
import { announceToast } from '@/lib/sound-cues/sound-gate';
import { applyToastRules } from '@/lib/toast/apply-toast-rules';
import { decisionActionHandler } from '@/lib/toast/decision-action-handler';
import { decisionActionLabel } from '@/lib/toast/decision-action-label';
import { isDecisionToast } from '@/lib/toast/is-decision-toast';

const toastManager = ToastPrimitive.createToastManager();

/**
 * The one toast manager every call site shares, gated by the user's
 * notification preferences and quiet hours (UX phase 23,
 * docs/plans/ux-phase23.md). A suppressed add returns a synthetic id
 * and remembers its options, so a later update into an allowed
 * category (the promise loading → success path) still appears, and
 * close/update on a suppressed id never leak a toast. Opt-in sound
 * cues (UX phase 24) announce only toasts that pass this gate, on
 * add and on type change (the promise loading → success path).
 * Every add/update also records into the notification centre history
 * (status-bar bell) keyed by toast id, including toasts this gate
 * suppresses; loading never records, its outcome does (phase 26). Opt-in
 * OS notifications (UX phase 25) banner the same gate-passing
 * toasts when the window is away; the bell record is their
 * in-app mirror.
 */
const suppressedToasts = new Map<
  string,
  {
    type?: string | undefined;
    title?: React.ReactNode | undefined;
    description?: React.ReactNode | undefined;
    actionProps?: Parameters<typeof toastManager.add>[0]['actionProps'];
    data?: unknown;
  }
>();
/** Live toast id → last type, so a cue sounds on type change only. */
const liveToastTypes = new Map<string, string | undefined>();
/** Live toast id → last title/description, for the OS banner on type change. */
const liveToastContent = new Map<
  string,
  { title?: React.ReactNode | undefined; description?: React.ReactNode | undefined }
>();
let suppressedCount = 0;

/** Mirror one toast state into the notification centre (phase 26). */
function recordToast(
  id: string,
  options: {
    title?: React.ReactNode | undefined;
    description?: React.ReactNode | undefined;
    type?: string | undefined;
    actionProps?: unknown;
    data?: unknown;
  },
): void {
  if (typeof options.title !== 'string') return;
  // Decision toasts (§13) also land in the inbox half of the centre,
  // action included, until the action runs.
  const decision = isDecisionToast(options);
  const handler = decision ? decisionActionHandler(options.actionProps) : undefined;
  // Deep link (UX §13): toast.add({ data: { panelId } }) makes the
  // bell record open that panel — agent/background completions land
  // the user back on the surface that finished.
  const panelId =
    options.data && typeof options.data === 'object' && 'panelId' in options.data
      ? (options.data as { panelId?: unknown }).panelId
      : undefined;
  recordNotification({
    toastId: id,
    title: options.title,
    ...(typeof options.description === 'string' ? { description: options.description } : {}),
    ...(options.type ? { type: options.type } : {}),
    ...(decision ? { decision: true } : {}),
    ...(handler
      ? { action: { label: decisionActionLabel(options.actionProps), onClick: handler } }
      : {}),
    ...(typeof panelId === 'string' && panelId ? { panelId } : {}),
  });
}

/**
 * Wrap a decision toast's action so taking it also resolves its
 * inbox entry; dismissing the toast leaves the decision owed.
 */
function resolveOnAction<T extends { type?: string | undefined; actionProps?: unknown }>(
  id: () => string | undefined,
  options: T,
): T {
  if (!isDecisionToast(options)) return options;
  const handler = decisionActionHandler(options.actionProps);
  if (!handler) return options;
  return {
    ...options,
    actionProps: {
      ...(options.actionProps as Record<string, unknown>),
      onClick: () => {
        const toastId = id();
        if (toastId) resolveNotification(toastId);
        handler();
      },
    },
  };
}

const toast: typeof toastManager & {
  success: (title: string) => string;
  error: (title: string) => string;
  errorCopy: (parts: ErrorCopyParts) => string;
  successCopy: (parts: SuccessCopyParts, action?: { label: string; onClick: () => void }) => string;
} = {
  success: (title) => toast.add({ type: 'success', title }),
  error: (title) => toast.add({ type: 'error', title }),
  errorCopy: (parts) => toast.add({ type: 'error', ...errorCopy(parts) }),
  successCopy: (parts, action) =>
    toast.add({
      type: 'success',
      ...successCopy(parts),
      ...(action ? { actionProps: { children: action.label, onClick: action.onClick } } : {}),
    }),
  ' subscribe': (listener) => toastManager[' subscribe'](listener),
  add: (options) => {
    if (!notificationAllowed(options.type)) {
      const id = options.id ?? `suppressed-notification-${++suppressedCount}`;
      suppressedToasts.set(id, options);
      recordToast(id, options);
      return id;
    }
    if (options.id) suppressedToasts.delete(options.id);
    announceToast(options.type);
    const ruled = applyToastRules(options);
    const callerOnRemove = ruled.onRemove;
    let id = '';
    const wrapped = resolveOnAction(() => id || options.id, ruled);
    id = toastManager.add({
      ...wrapped,
      onRemove: () => {
        // Auto-expired toasts never pass through close(); drop the
        // live mirrors here so they cannot leak or go stale.
        liveToastTypes.delete(id);
        liveToastContent.delete(id);
        callerOnRemove?.();
      },
    });
    recordToast(id, options);
    liveToastTypes.set(id, options.type);
    liveToastContent.set(id, { title: options.title, description: options.description });
    announceOsNotification({
      id,
      type: options.type,
      title: options.title,
      description: options.description,
    });
    return id;
  },
  close: (id) => {
    if (id) {
      liveToastTypes.delete(id);
      liveToastContent.delete(id);
    }
    if (id && suppressedToasts.delete(id)) return;
    toastManager.close(id);
  },
  update: (id, updates) => {
    const suppressed = suppressedToasts.get(id);
    if (suppressed) {
      if (typeof updates === 'function') return;
      const merged = { ...suppressed, ...updates };
      recordToast(id, merged);
      if (notificationAllowed(merged.type)) {
        suppressedToasts.delete(id);
        announceToast(merged.type);
        liveToastTypes.set(id, merged.type);
        liveToastContent.set(id, { title: merged.title, description: merged.description });
        announceOsNotification({
          id,
          type: merged.type,
          title: merged.title,
          description: merged.description,
        });
        toastManager.add(resolveOnAction(() => id, applyToastRules({ ...merged, id })));
      } else {
        suppressedToasts.set(id, merged);
      }
      return;
    }
    if (
      typeof updates !== 'function' &&
      updates.type !== undefined &&
      !notificationAllowed(updates.type)
    ) {
      const previous = liveToastContent.get(id) ?? {};
      recordToast(id, {
        title: updates.title !== undefined ? updates.title : previous.title,
        description: updates.description !== undefined ? updates.description : previous.description,
        type: updates.type,
        actionProps: updates.actionProps,
      });
      liveToastTypes.delete(id);
      liveToastContent.delete(id);
      toastManager.close(id);
      return;
    }
    if (typeof updates !== 'function') {
      const previous = liveToastContent.get(id) ?? {};
      const content = {
        title: updates.title !== undefined ? updates.title : previous.title,
        description: updates.description !== undefined ? updates.description : previous.description,
      };
      liveToastContent.set(id, content);
      recordToast(id, {
        ...content,
        type: updates.type !== undefined ? updates.type : liveToastTypes.get(id),
        actionProps: updates.actionProps,
      });
      if (updates.type !== undefined) {
        if (liveToastTypes.get(id) !== updates.type) {
          announceToast(updates.type);
          announceOsNotification({ id, type: updates.type, ...content });
        }
        liveToastTypes.set(id, updates.type);
      }
    }
    toastManager.update(
      id,
      typeof updates === 'function' ? updates : resolveOnAction(() => id, updates),
    );
  },
  promise: async (promiseValue, options) => {
    const loading =
      typeof options.loading === 'string'
        ? { type: 'loading', title: options.loading }
        : { type: 'loading', ...options.loading };
    const id = toast.add(loading);
    try {
      const value = await promiseValue;
      const success =
        typeof options.success === 'function' ? options.success(value) : options.success;
      toast.update(
        id,
        typeof success === 'string'
          ? { type: 'success', title: success }
          : { type: 'success', ...success },
      );
      return value;
    } catch (error) {
      const failure = typeof options.error === 'function' ? options.error(error) : options.error;
      toast.update(
        id,
        typeof failure === 'string'
          ? { type: 'error', title: failure }
          : { type: 'error', ...failure },
      );
      throw error;
    }
  },
};

function ToastProvider({ ...props }: ToastPrimitive.Provider.Props) {
  return <ToastPrimitive.Provider {...props} />;
}

function ToastPortal({ ...props }: ToastPrimitive.Portal.Props) {
  return <ToastPrimitive.Portal data-slot="toast-portal" {...props} />;
}

function ToastViewport({ className, ...props }: ToastPrimitive.Viewport.Props) {
  return (
    <ToastPrimitive.Viewport
      data-slot="toast-viewport"
      className={cn(
        'pointer-events-none fixed inset-x-(--toast-offset) bottom-(--toast-offset) z-50 mx-auto w-auto max-w-(--toast-width) outline-none sm:right-(--toast-offset) sm:left-auto sm:mx-0 sm:w-full',
        className,
      )}
      {...props}
    />
  );
}

function Toast({ className, ...props }: ToastPrimitive.Root.Props) {
  return (
    <ToastPrimitive.Root
      data-slot="toast"
      className={cn(
        'group/toast pointer-events-auto absolute right-0 bottom-0 z-[calc(1000-var(--toast-index))] w-full origin-bottom rounded-2xl border bg-popover text-popover-foreground will-change-transform outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50',
        '[--gap:var(--toast-gap)] [--height:var(--toast-frontmost-height,var(--toast-height))] [--offset-y:calc(var(--toast-offset-y)*-1+calc(var(--toast-index)*var(--gap)*-1)+var(--toast-swipe-movement-y))] [--peek:0.75rem] [--scale:calc(max(0,1-(var(--toast-index)*0.1)))] [--shrink:calc(1-var(--scale))]',
        'h-(--height) [transform:translateX(var(--toast-swipe-movement-x))_translateY(calc(var(--toast-swipe-movement-y)-(var(--toast-index)*var(--peek))-(var(--shrink)*var(--height))))_scale(var(--scale))] [transition:transform_var(--motion-duration-slow)_var(--motion-ease-emphasized),opacity_var(--motion-duration-slow),height_var(--motion-duration-fast)]',
        "after:absolute after:top-full after:left-0 after:h-[calc(var(--gap)+1px)] after:w-full after:content-['']",
        'data-expanded:h-(--toast-height) data-expanded:[transform:translateX(var(--toast-swipe-movement-x))_translateY(var(--offset-y))]',
        'data-limited:opacity-0 data-starting-style:[transform:translateY(150%)]',
        '[&[data-ending-style]:not([data-limited]):not([data-swipe-direction])]:[transform:translateY(150%)]',
        'data-ending-style:data-[swipe-direction=down]:[transform:translateY(calc(var(--toast-swipe-movement-y)+150%))]',
        'data-ending-style:data-[swipe-direction=left]:[transform:translateX(calc(var(--toast-swipe-movement-x)-150%))_translateY(var(--offset-y))]',
        'data-ending-style:data-[swipe-direction=right]:[transform:translateX(calc(var(--toast-swipe-movement-x)+150%))_translateY(var(--offset-y))]',
        'data-ending-style:data-[swipe-direction=up]:[transform:translateY(calc(var(--toast-swipe-movement-y)-150%))]',
        'data-expanded:data-ending-style:data-[swipe-direction=down]:[transform:translateY(calc(var(--toast-swipe-movement-y)+150%))]',
        'data-expanded:data-ending-style:data-[swipe-direction=left]:[transform:translateX(calc(var(--toast-swipe-movement-x)-150%))_translateY(var(--offset-y))]',
        'data-expanded:data-ending-style:data-[swipe-direction=right]:[transform:translateX(calc(var(--toast-swipe-movement-x)+150%))_translateY(var(--offset-y))]',
        'data-expanded:data-ending-style:data-[swipe-direction=up]:[transform:translateY(calc(var(--toast-swipe-movement-y)-150%))]',
        className,
      )}
      {...props}
    />
  );
}

function ToastContent({ className, ...props }: ToastPrimitive.Content.Props) {
  return (
    <ToastPrimitive.Content
      data-slot="toast-content"
      className={cn(
        'flex h-full items-center gap-3 overflow-hidden p-4 transition-opacity duration-(--motion-duration-slow) ease-(--motion-ease-emphasized) data-behind:opacity-0 data-expanded:opacity-100',
        className,
      )}
      {...props}
    />
  );
}

function ToastTitle({ className, ...props }: ToastPrimitive.Title.Props) {
  return (
    <ToastPrimitive.Title
      data-slot="toast-title"
      className={cn('text-sm font-medium', className)}
      {...props}
    />
  );
}

function ToastDescription({ className, ...props }: ToastPrimitive.Description.Props) {
  return (
    <ToastPrimitive.Description
      data-slot="toast-description"
      className={cn('text-sm text-muted-foreground', className)}
      {...props}
    />
  );
}

function ToastAction({
  className,
  render = <Button variant="outline" size="sm" />,
  ...props
}: ToastPrimitive.Action.Props) {
  return (
    <ToastPrimitive.Action
      data-slot="toast-action"
      render={render}
      className={cn('shrink-0', className)}
      {...props}
    />
  );
}

function ToastClose({
  className,
  children,
  render = <Button variant="ghost" size="icon-sm" />,
  ...props
}: ToastPrimitive.Close.Props) {
  return (
    <ToastPrimitive.Close
      data-slot="toast-close"
      aria-label="Close toast"
      render={render}
      className={cn(
        "relative shrink-0 text-muted-foreground after:absolute after:-inset-2 after:content-[''] hover:text-foreground",
        className,
      )}
      {...props}
    >
      {children ?? <XIcon aria-hidden="true" />}
    </ToastPrimitive.Close>
  );
}

function ToastIcon({ type }: { type: string | undefined }) {
  let icon: React.ReactNode = null;

  if (type === 'success') {
    icon = <CircleCheckIcon aria-hidden="true" />;
  }

  if (type === 'info') {
    icon = <InfoIcon aria-hidden="true" />;
  }

  if (type === 'warning') {
    icon = <TriangleAlertIcon aria-hidden="true" />;
  }

  if (type === 'error') {
    icon = <OctagonXIcon className="text-destructive" aria-hidden="true" />;
  }

  if (type === 'loading') {
    icon = <Loader2Icon className="animate-spin" aria-hidden="true" />;
  }

  if (!icon) {
    return null;
  }

  return (
    <span
      data-slot="toast-icon"
      className="shrink-0 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4"
    >
      {icon}
    </span>
  );
}

function ToastList() {
  const { toasts } = ToastPrimitive.useToastManager();

  return toasts.map((toastItem) => (
    <Toast key={toastItem.id} toast={toastItem} data-status={toastItem.type ?? 'default'}>
      <ToastContent>
        <ToastIcon type={toastItem.type} />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <ToastTitle />
          <ToastDescription />
        </div>
        <ToastAction />
        <ToastClose />
      </ToastContent>
    </Toast>
  ));
}

function Toaster({
  children,
  toastManager = toast,
  limit = 3,
  timeout = 6000,
  ...props
}: ToastPrimitive.Provider.Props) {
  // Toast rules (UX §13): at most three visible, auto-dismiss pauses
  // on hover/focus (primitive behaviour), announced via live region.
  return (
    <ToastProvider toastManager={toastManager} limit={limit} timeout={timeout} {...props}>
      {children}
      <ToastPortal>
        <ToastViewport>
          <ToastList />
        </ToastViewport>
      </ToastPortal>
    </ToastProvider>
  );
}

const createToastManager = ToastPrimitive.createToastManager;
const useToastManager = ToastPrimitive.useToastManager;

export {
  createToastManager,
  Toast,
  ToastAction,
  ToastClose,
  ToastContent,
  ToastDescription,
  Toaster,
  ToastPortal,
  ToastProvider,
  ToastTitle,
  ToastViewport,
  toast,
  useToastManager,
};
