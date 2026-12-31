import { describe, expect, test } from 'bun:test';
import { cyclePanelDockState } from '@dockflow/plugin-vector/functions/illustrator/cycle-panel-dock-state';
import { deleteCustomWorkspace } from '@dockflow/plugin-vector/functions/illustrator/delete-custom-workspace';
import { editCustomToolbar } from '@dockflow/plugin-vector/functions/illustrator/edit-custom-toolbar';
import { resetWorkspace } from '@dockflow/plugin-vector/functions/illustrator/reset-workspace';
import { saveCustomWorkspace } from '@dockflow/plugin-vector/functions/illustrator/save-custom-workspace';
import { WORKSPACE_PRESETS } from '@dockflow/plugin-vector/functions/illustrator/workspace';

describe('illustrator workspace engine', () => {
  test('reset returns the named preset, unknown ids fall back to Essentials', () => {
    expect(resetWorkspace('painting').label).toBe('Painting');
    expect(resetWorkspace('no-such-workspace')).toBe(WORKSPACE_PRESETS[0]!);
  });

  test('panel dock state cycles docked -> floating -> collapsed-icons -> docked', () => {
    expect(cyclePanelDockState('docked')).toBe('floating');
    expect(cyclePanelDockState('floating')).toBe('collapsed-icons');
    expect(cyclePanelDockState('collapsed-icons')).toBe('docked');
  });

  test('custom toolbar editing adds once, removes and reorders with clamping', () => {
    expect(editCustomToolbar(['pen'], { add: 'brush' })).toEqual(['pen', 'brush']);
    expect(editCustomToolbar(['pen'], { add: 'pen' })).toEqual(['pen']);
    expect(editCustomToolbar(['pen', 'brush'], { remove: 'pen' })).toEqual(['brush']);
    expect(editCustomToolbar(['pen', 'brush', 'zoom'], { move: { id: 'zoom', to: 0 } })).toEqual([
      'zoom',
      'pen',
      'brush',
    ]);
    expect(editCustomToolbar(['pen', 'brush'], { move: { id: 'pen', to: 99 } })).toEqual([
      'brush',
      'pen',
    ]);
  });

  test('custom workspaces save by slug and delete by id', () => {
    const saved = saveCustomWorkspace([], WORKSPACE_PRESETS[0]!, 'My Layout!', {}, ['pen']);
    expect(saved[0]?.id).toBe('custom-my-layout-');
    expect(deleteCustomWorkspace(saved, saved[0]!.id)).toEqual([]);
  });
});
