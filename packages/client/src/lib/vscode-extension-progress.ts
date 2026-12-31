/**
 * VS Code extension Progress (parity §1/§14, PLAN row 49).
 *
 * Pure engine for `window.withProgress(options, task)` and the
 * `Progress<{ message?, increment? }>` reporter handed to the task:
 * raw option normalisation (fail-closed by name), the three
 * `ProgressLocation`s (SourceControl 1, Window 10, Notification 15),
 * indeterminate-until-first-increment semantics, increment
 * accumulation capped at 100, message updates, the cancellable
 * notification cancel button and `CancellationToken` request state
 * (requesting cancellation does not end the task; a task that then
 * returns ends `cancelled`, one that throws ends `failed`), and the
 * per-location aggregation a window bar / SCM title / notification
 * toast stack renders. Nothing is rendered and no extension task is
 * run; wiring this into the live toasts, window indicator and badge
 * counts remains.
 */

export type ProgressLocation = 'sourceControl' | 'window' | 'notification';

/** VS Code's `ProgressLocation` enum values. */
export const PROGRESS_LOCATION_CODES: Record<ProgressLocation, number> = {
  sourceControl: 1,
  window: 10,
  notification: 15,
};

const LOCATION_BY_CODE: Record<number, ProgressLocation> = {
  1: 'sourceControl',
  10: 'window',
  15: 'notification',
};

export interface ProgressOptions {
  location: ProgressLocation;
  title?: string | undefined;
  /** Effective value: only honoured for the notification location. */
  cancellable: boolean;
}

export type ProgressRefusalCode =
  | 'invalid-payload'
  | 'invalid-option'
  | 'invalid-location'
  | 'cancellable-requires-notification'
  | 'invalid-task-id'
  | 'duplicate-task-id'
  | 'too-many-tasks'
  | 'too-many-operations'
  | 'invalid-operation'
  | 'empty-report'
  | 'invalid-increment'
  | 'invalid-message'
  | 'not-cancellable'
  | 'cancellation-already-requested'
  | 'progress-ended';

export interface ProgressRefusal {
  code: ProgressRefusalCode;
  detail: string;
  id?: string | undefined;
}

export type ProgressOperation =
  | { type: 'report'; message?: string | undefined; increment?: number | undefined }
  | { type: 'requestCancel' }
  | { type: 'complete' }
  | { type: 'fail'; message?: string | undefined };

export interface ProgressTaskInput {
  id: string;
  options?: unknown;
  operations?: ProgressOperation[] | undefined;
}

export type ProgressTaskState = 'running' | 'completed' | 'cancelled' | 'failed';

export interface ProgressTaskSurface {
  id: string;
  location: ProgressLocation;
  locationCode: number;
  title?: string | undefined;
  cancellable: boolean;
  state: ProgressTaskState;
  /**
   * Accumulated percentage, capped at 100; null while indeterminate
   * (no increment reported yet). A completed determinate task reads
   * 100 even if its increments summed lower.
   */
  percent: number | null;
  indeterminate: boolean;
  /** Latest reported message; null when none or cleared. */
  message: string | null;
  /** `title: message`, whichever parts exist; '' when neither does. */
  displayLabel: string;
  /** The token has fired; the task itself decides how it ends. */
  cancellationRequested: boolean;
  cancelButtonVisible: boolean;
  errorMessage: string | null;
  reportCount: number;
  /** A notification-location task shows its toast while running. */
  toastVisible: boolean;
}

export interface ProgressLocationAggregate {
  location: ProgressLocation;
  active: number;
  completed: number;
  cancelled: number;
  failed: number;
  /**
   * Mean of the active tasks' percentages; null when nothing is
   * active or any active task is indeterminate (a bar cannot claim
   * a determinate fill it does not know).
   */
  percent: number | null;
  anyIndeterminate: boolean;
  anyCancellable: boolean;
  /** Display labels of the active tasks, in task order. */
  activeLabels: string[];
}

export interface ProgressSurface {
  tasks: ProgressTaskSurface[];
  byLocation: Record<ProgressLocation, ProgressLocationAggregate>;
  activeCount: number;
  /** Ids of the notification toasts currently showing, in task order. */
  notificationToasts: string[];
  windowIndicatorVisible: boolean;
  sourceControlIndicatorVisible: boolean;
  /** Bell badge projection: active notification-location tasks. */
  badgeCount: number;
  refusals: ProgressRefusal[];
}

export const MAX_PROGRESS_TASKS = 100;
export const MAX_PROGRESS_OPERATIONS = 10_000;
const MAX_TITLE_LENGTH = 500;
const MAX_MESSAGE_LENGTH = 2_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Normalise raw `withProgress` options. Invalid fields are refused
 * by name and fall back to the safe default (notification location,
 * no title, not cancellable); the valid rest is kept.
 */
export function normalizeProgressOptions(raw: unknown): {
  options: ProgressOptions;
  refusals: ProgressRefusal[];
} {
  const refusals: ProgressRefusal[] = [];
  if (raw !== undefined && !isRecord(raw)) {
    refusals.push({ code: 'invalid-payload', detail: 'progress options must be an object' });
    return { options: { location: 'notification', cancellable: false }, refusals };
  }
  const input = raw ?? {};

  let location: ProgressLocation = 'notification';
  const rawLocation = input.location;
  if (rawLocation !== undefined) {
    if (
      rawLocation === 'sourceControl' ||
      rawLocation === 'window' ||
      rawLocation === 'notification'
    ) {
      location = rawLocation;
    } else if (typeof rawLocation === 'number' && LOCATION_BY_CODE[rawLocation] !== undefined) {
      location = LOCATION_BY_CODE[rawLocation] as ProgressLocation;
    } else {
      refusals.push({
        code: 'invalid-location',
        detail: `unknown progress location: ${String(rawLocation)}`,
      });
    }
  }

  let title: string | undefined;
  if (input.title !== undefined) {
    if (
      typeof input.title === 'string' &&
      input.title.trim().length > 0 &&
      input.title.length <= MAX_TITLE_LENGTH
    ) {
      title = input.title;
    } else {
      refusals.push({ code: 'invalid-option', detail: 'title must be a non-empty string' });
    }
  }

  let cancellable = false;
  if (input.cancellable !== undefined) {
    if (typeof input.cancellable === 'boolean') {
      cancellable = input.cancellable;
    } else {
      refusals.push({ code: 'invalid-option', detail: 'cancellable must be a boolean' });
    }
  }
  if (cancellable && location !== 'notification') {
    refusals.push({
      code: 'cancellable-requires-notification',
      detail: 'a cancel button only exists on notification progress',
    });
    cancellable = false;
  }

  return { options: { location, title, cancellable }, refusals };
}

interface TaskDraft {
  surface: ProgressTaskSurface;
  /** Sum of accepted increments; null until the first one lands. */
  reportedPercent: number | null;
}

type Refuse = (code: ProgressRefusalCode, detail: string) => void;

function validMessage(message: string | undefined): boolean {
  return (
    message === undefined || (typeof message === 'string' && message.length <= MAX_MESSAGE_LENGTH)
  );
}

function applyReport(
  draft: TaskDraft,
  operation: Extract<ProgressOperation, { type: 'report' }>,
  refuse: Refuse,
): void {
  const { message, increment } = operation;
  if (message === undefined && increment === undefined) {
    refuse('empty-report', 'report needs a message and/or an increment');
    return;
  }
  if (
    increment !== undefined &&
    (typeof increment !== 'number' ||
      !Number.isFinite(increment) ||
      increment < 0 ||
      increment > 100)
  ) {
    refuse('invalid-increment', 'increment must be a finite number in [0, 100]');
    return;
  }
  if (!validMessage(message)) {
    refuse('invalid-message', 'message must be a string within the length bound');
    return;
  }
  if (increment !== undefined) {
    draft.reportedPercent = Math.min(100, (draft.reportedPercent ?? 0) + increment);
  }
  if (message !== undefined) {
    draft.surface.message = message.length > 0 ? message : null;
  }
  draft.surface.reportCount += 1;
}

function applyOperation(
  draft: TaskDraft,
  operation: ProgressOperation,
  refusals: ProgressRefusal[],
): void {
  const { surface } = draft;
  const refuse: Refuse = (code, detail) => refusals.push({ code, detail, id: surface.id });

  if (surface.state !== 'running') {
    refuse('progress-ended', `task ${surface.id} already ended (${surface.state})`);
    return;
  }

  switch (operation.type) {
    case 'report':
      applyReport(draft, operation, refuse);
      return;
    case 'requestCancel': {
      if (!surface.cancellable) {
        refuse('not-cancellable', `task ${surface.id} has no cancel button`);
      } else if (surface.cancellationRequested) {
        refuse('cancellation-already-requested', `task ${surface.id} already cancelling`);
      } else {
        surface.cancellationRequested = true;
      }
      return;
    }
    case 'complete':
      surface.state = surface.cancellationRequested ? 'cancelled' : 'completed';
      return;
    case 'fail': {
      if (!validMessage(operation.message)) {
        refuse('invalid-message', 'failure message must be a string within the length bound');
        return;
      }
      surface.state = 'failed';
      surface.errorMessage =
        operation.message !== undefined && operation.message.length > 0 ? operation.message : null;
      return;
    }
    default:
      refuse('invalid-operation', 'unknown progress operation');
  }
}

function finalizeTask(draft: TaskDraft): ProgressTaskSurface {
  const { surface } = draft;
  surface.percent =
    draft.reportedPercent === null
      ? null
      : surface.state === 'completed'
        ? 100
        : draft.reportedPercent;
  surface.indeterminate = draft.reportedPercent === null;
  surface.displayLabel = [surface.title, surface.message]
    .filter((part): part is string => part !== undefined && part !== null && part.length > 0)
    .join(': ');
  surface.cancelButtonVisible = surface.state === 'running' && surface.cancellable;
  surface.toastVisible = surface.state === 'running' && surface.location === 'notification';
  return surface;
}

function aggregate(
  location: ProgressLocation,
  tasks: ProgressTaskSurface[],
): ProgressLocationAggregate {
  const mine = tasks.filter((task) => task.location === location);
  const active = mine.filter((task) => task.state === 'running');
  const anyIndeterminate = active.some((task) => task.indeterminate);
  return {
    location,
    active: active.length,
    completed: mine.filter((task) => task.state === 'completed').length,
    cancelled: mine.filter((task) => task.state === 'cancelled').length,
    failed: mine.filter((task) => task.state === 'failed').length,
    percent:
      active.length === 0 || anyIndeterminate
        ? null
        : active.reduce((sum, task) => sum + (task.percent ?? 0), 0) / active.length,
    anyIndeterminate,
    anyCancellable: active.some((task) => task.cancellable),
    activeLabels: active.map((task) => task.displayLabel),
  };
}

/**
 * Plan a set of concurrent `withProgress` tasks: normalise each
 * task's options, replay its report/cancel/complete/fail operations
 * in order, and project every task plus the per-location aggregates.
 * Refused tasks and operations are named and excluded, never
 * silently applied.
 */
export function planProgress(input: { tasks?: ProgressTaskInput[] | undefined }): ProgressSurface {
  const refusals: ProgressRefusal[] = [];
  const rawTasks = input.tasks ?? [];
  if (rawTasks.length > MAX_PROGRESS_TASKS) {
    refusals.push({
      code: 'too-many-tasks',
      detail: `at most ${MAX_PROGRESS_TASKS} concurrent progress tasks`,
    });
  }

  const seen = new Set<string>();
  const tasks: ProgressTaskSurface[] = [];
  for (const rawTask of rawTasks.slice(0, MAX_PROGRESS_TASKS)) {
    const id = rawTask?.id;
    if (typeof id !== 'string' || id.trim().length === 0 || id.length > MAX_TITLE_LENGTH) {
      refusals.push({ code: 'invalid-task-id', detail: 'task id must be a non-empty string' });
      continue;
    }
    if (seen.has(id)) {
      refusals.push({ code: 'duplicate-task-id', detail: `duplicate task id: ${id}`, id });
      continue;
    }
    seen.add(id);

    const { options, refusals: optionRefusals } = normalizeProgressOptions(rawTask.options);
    for (const refusal of optionRefusals) refusals.push({ ...refusal, id });

    const draft: TaskDraft = {
      reportedPercent: null,
      surface: {
        id,
        location: options.location,
        locationCode: PROGRESS_LOCATION_CODES[options.location],
        title: options.title,
        cancellable: options.cancellable,
        state: 'running',
        percent: null,
        indeterminate: true,
        message: null,
        displayLabel: '',
        cancellationRequested: false,
        cancelButtonVisible: false,
        errorMessage: null,
        reportCount: 0,
        toastVisible: false,
      },
    };

    const operations = rawTask.operations ?? [];
    if (operations.length > MAX_PROGRESS_OPERATIONS) {
      refusals.push({
        code: 'too-many-operations',
        detail: `at most ${MAX_PROGRESS_OPERATIONS} operations per task`,
        id,
      });
    }
    for (const operation of operations.slice(0, MAX_PROGRESS_OPERATIONS)) {
      if (!isRecord(operation) || typeof operation.type !== 'string') {
        refusals.push({ code: 'invalid-operation', detail: 'operation must be an object', id });
        continue;
      }
      applyOperation(draft, operation as ProgressOperation, refusals);
    }
    tasks.push(finalizeTask(draft));
  }

  const byLocation: Record<ProgressLocation, ProgressLocationAggregate> = {
    sourceControl: aggregate('sourceControl', tasks),
    window: aggregate('window', tasks),
    notification: aggregate('notification', tasks),
  };
  return {
    tasks,
    byLocation,
    activeCount: tasks.filter((task) => task.state === 'running').length,
    notificationToasts: tasks.filter((task) => task.toastVisible).map((task) => task.id),
    windowIndicatorVisible: byLocation.window.active > 0,
    sourceControlIndicatorVisible: byLocation.sourceControl.active > 0,
    badgeCount: byLocation.notification.active,
    refusals,
  };
}
