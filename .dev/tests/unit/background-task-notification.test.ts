import { describe, expect, test } from 'bun:test';
import { buildBackgroundTaskToast } from '@/lib/background-notifications/build-background-task-toast';
import { resolveBackgroundTaskNotifications } from '@/lib/background-notifications/resolve-background-task-notifications';

const job = {
  id: 'job-1',
  label: 'Convert clip.mp4',
  status: 'done',
  panelId: 'video',
  detail: 'video-output/clip.mp4',
};

describe('resolveBackgroundTaskNotifications', () => {
  test('active to done away from the panel notifies transiently with its deep link', () => {
    expect(
      resolveBackgroundTaskNotifications({
        previous: new Map([['job-1', 'running']]),
        current: [job],
        documentHidden: false,
        activePanelId: 'files',
      }),
    ).toEqual([
      {
        id: 'job-1',
        label: 'Convert clip.mp4',
        panelId: 'video',
        detail: 'video-output/clip.mp4',
        outcome: 'done',
        type: 'success',
        timeoutMs: 8000,
      },
    ]);
  });

  test('active to failed in a hidden window waits for the user', () => {
    const [notification] = resolveBackgroundTaskNotifications({
      previous: new Map([['job-1', 'queued']]),
      current: [{ ...job, status: 'failed', detail: 'ffmpeg exited 1' }],
      documentHidden: true,
      activePanelId: 'video',
    });
    expect(notification).toMatchObject({
      outcome: 'failed',
      type: 'error',
      timeoutMs: undefined,
      panelId: 'video',
    });
  });

  test('watching the panel, first sighting, and cancellation stay quiet', () => {
    const watching = resolveBackgroundTaskNotifications({
      previous: new Map([['job-1', 'running']]),
      current: [job],
      documentHidden: false,
      activePanelId: 'video',
    });
    const firstSighting = resolveBackgroundTaskNotifications({
      previous: new Map(),
      current: [job],
      documentHidden: true,
      activePanelId: null,
    });
    const cancelled = resolveBackgroundTaskNotifications({
      previous: new Map([['job-1', 'running']]),
      current: [{ ...job, status: 'cancelled' }],
      documentHidden: true,
      activePanelId: null,
    });
    expect(watching).toEqual([]);
    expect(firstSighting).toEqual([]);
    expect(cancelled).toEqual([]);
  });
});

describe('buildBackgroundTaskToast', () => {
  test('toast carries the panel deep link and an open action', () => {
    let opened = 0;
    const toast = buildBackgroundTaskToast({
      notification: {
        id: 'job-1',
        label: 'Convert clip.mp4',
        panelId: 'video',
        detail: 'video-output/clip.mp4',
        outcome: 'done',
        type: 'success',
        timeoutMs: 8000,
      },
      doneTitle: 'Video job finished',
      failedTitle: 'Video job failed',
      openLabel: 'Open video',
      onOpen: () => {
        opened++;
      },
    });
    expect(toast).toMatchObject({
      type: 'success',
      timeout: 8000,
      title: 'Video job finished',
      description: 'Convert clip.mp4 — video-output/clip.mp4',
      data: { panelId: 'video' },
    });
    toast.actionProps.onClick();
    expect(opened).toBe(1);
  });
});
