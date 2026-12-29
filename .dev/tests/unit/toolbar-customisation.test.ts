import { describe, expect, test } from 'bun:test';
import { applyToolbarCustomisation } from '../../../packages/client/src/lib/toolbar-customisation/apply-toolbar-customisation';
import { moveToolbarAction } from '../../../packages/client/src/lib/toolbar-customisation/move-toolbar-action';
import { resolveToolbarCustomisation } from '../../../packages/client/src/lib/toolbar-customisation/resolve-toolbar-customisation';
import { toggleToolbarActionHidden } from '../../../packages/client/src/lib/toolbar-customisation/toggle-toolbar-action-hidden';

const actions = [{ id: 'save' }, { id: 'undo' }, { id: 'redo' }, { id: 'find' }];

describe('toolbar customisation (UX §20 Shell, TODO row 55)', () => {
  test('hidden actions drop out and ordered actions lead in stored order', () => {
    const next = applyToolbarCustomisation(actions, {
      order: ['find', 'save'],
      hidden: ['undo'],
    });
    expect(next.map((action) => action.id)).toEqual(['find', 'save', 'redo']);
  });

  test('a newly contributed action appears after the customised ones', () => {
    const next = applyToolbarCustomisation([...actions, { id: 'share' }], {
      order: ['redo', 'save', 'undo', 'find'],
      hidden: [],
    });
    expect(next.map((action) => action.id)).toEqual(['redo', 'save', 'undo', 'find', 'share']);
  });

  test('junk stored values resolve to no customisation', () => {
    expect(resolveToolbarCustomisation('nope')).toEqual({ order: [], hidden: [] });
    expect(resolveToolbarCustomisation({ order: ['save', 'save', 7, ''], hidden: null })).toEqual({
      order: ['save'],
      hidden: [],
    });
    expect(applyToolbarCustomisation(actions, resolveToolbarCustomisation(undefined))).toEqual(
      actions,
    );
  });

  test('toggle hides then shows the same action, order untouched', () => {
    const hidden = toggleToolbarActionHidden({ order: ['find'], hidden: [] }, 'undo');
    expect(hidden).toEqual({ order: ['find'], hidden: ['undo'] });
    expect(toggleToolbarActionHidden(hidden, 'undo')).toEqual({ order: ['find'], hidden: [] });
  });

  test('move swaps with the neighbour and stores the full visible order', () => {
    const visible = ['save', 'undo', 'redo'];
    expect(moveToolbarAction({ order: [], hidden: ['find'] }, visible, 'redo', -1)).toEqual({
      order: ['save', 'redo', 'undo'],
      hidden: ['find'],
    });
    expect(moveToolbarAction(null, visible, 'save', 1).order).toEqual(['undo', 'save', 'redo']);
  });

  test('move past either end keeps the stored customisation', () => {
    const current = { order: ['save'], hidden: [] };
    expect(moveToolbarAction(current, ['save', 'undo'], 'save', -1)).toEqual(current);
    expect(moveToolbarAction(current, ['save', 'undo'], 'undo', 1)).toEqual(current);
    expect(moveToolbarAction(current, ['save', 'undo'], 'missing', 1)).toEqual(current);
  });
});
