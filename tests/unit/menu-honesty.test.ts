import { describe, expect, test } from 'bun:test';
import { menuHonestyIssues } from '@/lib/menu/menu-honesty-issues';
import type { ToolbarAction } from '@/lib/toolbar';

type ItemOverrides = Omit<Partial<ToolbarAction>, 'onSelect'> & {
  onSelect?: (() => void) | undefined;
};

const item = (over: ItemOverrides): ToolbarAction => {
  const { onSelect, ...rest } = over;
  return {
    id: 'x',
    label: 'X',
    // An explicit `onSelect: undefined` means no action at all; only an
    // omitted onSelect gets the default handler.
    ...('onSelect' in over ? (onSelect !== undefined ? { onSelect } : {}) : { onSelect: () => {} }),
    ...rest,
  };
};

describe('menuHonestyIssues (UX §2 honest menus, TODO row 37)', () => {
  test('a menu where every item works or explains itself is clean', () => {
    const menu: ToolbarAction[] = [
      item({ id: 'file.save', label: 'Save', disabled: true, disabledReason: 'nothing to save' }),
      item({ id: 'file.open', label: 'Open' }),
      item({
        id: 'view.panels',
        label: 'Panels',
        onSelect: undefined,
        submenu: [item({ id: 'view.panel.files', label: 'Files' })],
      }),
    ];
    expect(menuHonestyIssues(menu)).toEqual([]);
  });

  test('disabled without a reason, enabled without an action, duplicates are named', () => {
    const menu: ToolbarAction[] = [
      item({ id: 'a', label: 'A', disabled: true }),
      item({ id: 'b', label: 'B', onSelect: undefined }),
      item({ id: 'a', label: 'A again' }),
      item({
        id: 'sub',
        label: 'Sub',
        onSelect: undefined,
        submenu: [item({ id: 'c', label: 'C', disabled: true, disabledReason: '  ' })],
      }),
    ];
    expect(menuHonestyIssues(menu).map((issue) => `${issue.id}:${issue.kind}`)).toEqual([
      'a:disabled-without-reason',
      'b:enabled-without-action',
      'a:duplicate-id',
      'c:disabled-without-reason',
    ]);
  });
});
