import { describe, expect, test } from 'bun:test';
import {
  normalizeProgressOptions,
  PROGRESS_LOCATION_CODES,
  planProgress,
} from '@/lib/vscode-extension-progress';

describe('vscode extension progress', () => {
  test('normalise: defaults are notification, no title, not cancellable', () => {
    const { options, refusals } = normalizeProgressOptions(undefined);
    expect(refusals).toEqual([]);
    expect(options).toEqual({ location: 'notification', title: undefined, cancellable: false });
    expect(PROGRESS_LOCATION_CODES).toEqual({ sourceControl: 1, window: 10, notification: 15 });
  });

  test('normalise: VS Code numeric locations accepted, unknown refused by name', () => {
    expect(normalizeProgressOptions({ location: 1 }).options.location).toBe('sourceControl');
    expect(normalizeProgressOptions({ location: 10 }).options.location).toBe('window');
    expect(normalizeProgressOptions({ location: 15 }).options.location).toBe('notification');
    const bad = normalizeProgressOptions({ location: 99, title: '  ', cancellable: 'yes' });
    expect(bad.options.location).toBe('notification');
    expect(bad.options.title).toBeUndefined();
    expect(bad.options.cancellable).toBe(false);
    expect(bad.refusals.map((r) => r.code)).toEqual([
      'invalid-location',
      'invalid-option',
      'invalid-option',
    ]);
    expect(normalizeProgressOptions('nope').refusals[0]?.code).toBe('invalid-payload');
  });

  test('normalise: cancellable only on notification progress', () => {
    const windowTask = normalizeProgressOptions({ location: 'window', cancellable: true });
    expect(windowTask.options.cancellable).toBe(false);
    expect(windowTask.refusals.map((r) => r.code)).toEqual(['cancellable-requires-notification']);
    const toast = normalizeProgressOptions({ location: 'notification', cancellable: true });
    expect(toast.options.cancellable).toBe(true);
    expect(toast.refusals).toEqual([]);
  });

  test('report: indeterminate until first increment, then accumulates capped at 100', () => {
    const surface = planProgress({
      tasks: [
        {
          id: 'index',
          options: { location: 'window', title: 'Indexing' },
          operations: [{ type: 'report', message: 'scanning' }],
        },
        {
          id: 'build',
          options: { location: 'window', title: 'Building' },
          operations: [
            { type: 'report', increment: 30 },
            { type: 'report', increment: 45.5, message: 'linking' },
            { type: 'report', increment: 80 },
          ],
        },
      ],
    });
    expect(surface.refusals).toEqual([]);
    const [index, build] = surface.tasks;
    expect(index?.percent).toBeNull();
    expect(index?.indeterminate).toBe(true);
    expect(index?.displayLabel).toBe('Indexing: scanning');
    expect(build?.percent).toBe(100);
    expect(build?.indeterminate).toBe(false);
    expect(build?.reportCount).toBe(3);
    expect(surface.windowIndicatorVisible).toBe(true);
    // One indeterminate active task: the window bar claims no fill.
    expect(surface.byLocation.window.percent).toBeNull();
    expect(surface.byLocation.window.anyIndeterminate).toBe(true);
  });

  test('report: invalid increments and empty reports refused, state untouched', () => {
    const surface = planProgress({
      tasks: [
        {
          id: 't',
          operations: [
            { type: 'report', increment: 10 },
            { type: 'report', increment: -5 },
            { type: 'report', increment: Number.NaN },
            { type: 'report', increment: 101 },
            { type: 'report' },
            { type: 'report', message: '' },
          ],
        },
      ],
    });
    expect(surface.tasks[0]?.percent).toBe(10);
    expect(surface.tasks[0]?.message).toBeNull();
    expect(surface.tasks[0]?.reportCount).toBe(2);
    expect(surface.refusals.map((r) => r.code)).toEqual([
      'invalid-increment',
      'invalid-increment',
      'invalid-increment',
      'empty-report',
    ]);
  });

  test('cancel: request fires the token but does not end the task', () => {
    const running = planProgress({
      tasks: [
        {
          id: 'dl',
          options: { title: 'Downloading', cancellable: true },
          operations: [{ type: 'report', increment: 20 }, { type: 'requestCancel' }],
        },
      ],
    });
    expect(running.tasks[0]?.state).toBe('running');
    expect(running.tasks[0]?.cancellationRequested).toBe(true);
    expect(running.tasks[0]?.cancelButtonVisible).toBe(true);
    expect(running.notificationToasts).toEqual(['dl']);
    expect(running.badgeCount).toBe(1);

    const returned = planProgress({
      tasks: [
        {
          id: 'dl',
          options: { cancellable: true },
          operations: [{ type: 'requestCancel' }, { type: 'complete' }],
        },
      ],
    });
    expect(returned.tasks[0]?.state).toBe('cancelled');
    expect(returned.tasks[0]?.toastVisible).toBe(false);
    expect(returned.badgeCount).toBe(0);

    const threw = planProgress({
      tasks: [
        {
          id: 'dl',
          options: { cancellable: true },
          operations: [{ type: 'requestCancel' }, { type: 'fail', message: 'aborted mid-write' }],
        },
      ],
    });
    expect(threw.tasks[0]?.state).toBe('failed');
    expect(threw.tasks[0]?.errorMessage).toBe('aborted mid-write');
  });

  test('cancel: non-cancellable and double-cancel refused by name', () => {
    const surface = planProgress({
      tasks: [
        { id: 'a', operations: [{ type: 'requestCancel' }] },
        {
          id: 'b',
          options: { cancellable: true },
          operations: [{ type: 'requestCancel' }, { type: 'requestCancel' }],
        },
      ],
    });
    expect(surface.tasks[0]?.cancellationRequested).toBe(false);
    expect(surface.tasks[1]?.cancellationRequested).toBe(true);
    expect(surface.refusals.map((r) => r.code)).toEqual([
      'not-cancellable',
      'cancellation-already-requested',
    ]);
  });

  test('complete: determinate reads 100, indeterminate stays null, later ops refused', () => {
    const surface = planProgress({
      tasks: [
        {
          id: 'a',
          operations: [
            { type: 'report', increment: 40 },
            { type: 'complete' },
            { type: 'report', increment: 10 },
          ],
        },
        { id: 'b', operations: [{ type: 'complete' }, { type: 'complete' }] },
      ],
    });
    expect(surface.tasks[0]?.state).toBe('completed');
    expect(surface.tasks[0]?.percent).toBe(100);
    expect(surface.tasks[1]?.percent).toBeNull();
    expect(surface.activeCount).toBe(0);
    expect(surface.refusals.map((r) => r.code)).toEqual(['progress-ended', 'progress-ended']);
  });

  test('aggregate: per-location counts, mean percent, labels, indicators', () => {
    const surface = planProgress({
      tasks: [
        {
          id: 'w1',
          options: { location: 'window', title: 'A' },
          operations: [{ type: 'report', increment: 20 }],
        },
        {
          id: 'w2',
          options: { location: 'window', title: 'B' },
          operations: [{ type: 'report', increment: 60 }],
        },
        {
          id: 'scm',
          options: { location: 'sourceControl', title: 'Sync' },
          operations: [{ type: 'report', message: 'fetching' }],
        },
        { id: 'done', options: { title: 'Old' }, operations: [{ type: 'complete' }] },
        { id: 'bad', operations: [{ type: 'fail' }] },
      ],
    });
    expect(surface.byLocation.window.active).toBe(2);
    expect(surface.byLocation.window.percent).toBe(40);
    expect(surface.byLocation.window.activeLabels).toEqual(['A', 'B']);
    expect(surface.sourceControlIndicatorVisible).toBe(true);
    expect(surface.byLocation.notification.completed).toBe(1);
    expect(surface.byLocation.notification.failed).toBe(1);
    expect(surface.byLocation.notification.percent).toBeNull();
    expect(surface.tasks.find((t) => t.id === 'bad')?.errorMessage).toBeNull();
  });

  test('tasks: duplicate and invalid ids refused and excluded', () => {
    const surface = planProgress({
      tasks: [{ id: 'x' }, { id: 'x' }, { id: '  ' }],
    });
    expect(surface.tasks.map((t) => t.id)).toEqual(['x']);
    expect(surface.refusals.map((r) => r.code)).toEqual(['duplicate-task-id', 'invalid-task-id']);
  });
});
