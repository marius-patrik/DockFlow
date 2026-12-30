import { describe, expect, test } from 'bun:test';
import { createPanelHistory } from '@/lib/create-panel-history';
import { navigatePanelHistory } from '@/lib/navigate-panel-history';
import { PANEL_HISTORY_CAP } from '@/lib/panel-history';
import { recordPanelActivation } from '@/lib/record-panel-activation';

describe('panel history', () => {
  test('back/forward walk activations; ends return null', () => {
    let history = createPanelHistory();
    for (const id of ['files', 'editor:a.ts', 'terminal']) {
      history = recordPanelActivation(history, id);
    }
    let result = navigatePanelHistory(history, -1);
    expect(result.panelId).toBe('editor:a.ts');
    result = navigatePanelHistory(result.history, -1);
    expect(result.panelId).toBe('files');
    expect(navigatePanelHistory(result.history, -1).panelId).toBeNull();
    result = navigatePanelHistory(result.history, 1);
    expect(result.panelId).toBe('editor:a.ts');
    result = navigatePanelHistory(result.history, 1);
    expect(result.panelId).toBe('terminal');
    expect(navigatePanelHistory(result.history, 1).panelId).toBeNull();
  });

  test('fresh activation truncates forward; duplicates and null ignored', () => {
    let history = createPanelHistory();
    history = recordPanelActivation(history, 'files');
    history = recordPanelActivation(history, 'files');
    history = recordPanelActivation(history, null);
    expect(history.entries).toEqual(['files']);
    history = recordPanelActivation(history, 'git');
    history = navigatePanelHistory(history, -1).history;
    history = recordPanelActivation(history, 'search');
    expect(history.entries).toEqual(['files', 'search']);
    expect(navigatePanelHistory(history, 1).panelId).toBeNull();
  });

  test('history is capped', () => {
    let history = createPanelHistory();
    for (let i = 0; i < PANEL_HISTORY_CAP + 25; i++) {
      history = recordPanelActivation(history, `panel-${i}`);
    }
    expect(history.entries.length).toBe(PANEL_HISTORY_CAP);
    expect(history.entries[history.index]).toBe(`panel-${PANEL_HISTORY_CAP + 24}`);
  });
});
