import { describe, expect, test } from 'bun:test';
import { resolveAgentNotification } from '@dockflow/plugin-agent/functions/agent-notifications/resolve-agent-notification';

describe('resolveAgentNotification', () => {
  test('completion away from the panel notifies transiently', () => {
    expect(
      resolveAgentNotification({ kind: 'complete', documentHidden: false, panelActive: false }),
    ).toEqual({ type: 'success', timeoutMs: 8000 });
    expect(
      resolveAgentNotification({ kind: 'complete', documentHidden: true, panelActive: true }),
    ).toEqual({ type: 'success', timeoutMs: 8000 });
  });

  test('permission away from the panel waits for the user', () => {
    expect(
      resolveAgentNotification({ kind: 'permission', documentHidden: true, panelActive: false }),
    ).toEqual({ type: 'warning', timeoutMs: undefined });
  });

  test('watching the panel is its own notification', () => {
    expect(
      resolveAgentNotification({ kind: 'complete', documentHidden: false, panelActive: true }),
    ).toBeNull();
    expect(
      resolveAgentNotification({ kind: 'permission', documentHidden: false, panelActive: true }),
    ).toBeNull();
  });
});
