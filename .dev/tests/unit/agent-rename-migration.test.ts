import { describe, expect, test } from 'bun:test';
import { PANEL_IDS } from '@/lib/layout/panel-registry';
import { pruneSerializedLayout } from '@/lib/layout/prune-serialized-layout';

describe('chat -> agent rename migration', () => {
  test('panel id is agent', () => {
    expect(PANEL_IDS.filter((id) => id === 'agent' || (id as string) === 'chat')).toEqual([
      'agent',
    ]);
  });
  test('saved layout with legacy chat panel migrates to agent', () => {
    const layout = {
      grid: {
        root: {
          type: 'branch',
          data: [{ type: 'leaf', data: { views: ['chat'], activeView: 'chat' } }],
        },
      },
      panels: { chat: { contentComponent: 'chat' } },
    };
    const pruned = pruneSerializedLayout(layout) as unknown as {
      panels: Record<string, { contentComponent: string }>;
      grid: { root: { data: Array<{ data: { views: string[]; activeView: string } }> } };
    };
    expect(Object.keys(pruned.panels)).toEqual(['agent']);
    expect(pruned.panels.agent?.contentComponent).toBe('agent');
    expect(pruned.grid.root.data[0]?.data.views).toEqual(['agent']);
    expect(pruned.grid.root.data[0]?.data.activeView).toBe('agent');
  });
});
