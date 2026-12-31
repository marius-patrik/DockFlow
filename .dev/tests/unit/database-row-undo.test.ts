import { describe, expect, test } from 'bun:test';
import { rowSnapshot } from '@dockflow/plugin-database/functions/row-snapshot';
import { inverseRowValues } from '../../../plugins/database/functions/row-undo';

describe('database row undo', () => {
  test('edit undo restores exactly the changed keys', () => {
    expect(inverseRowValues({ id: 1, name: 'a', note: null }, { name: 'b' })).toEqual({
      name: 'a',
    });
  });
  test('delete undo re-inserts the known-column snapshot', () => {
    expect(rowSnapshot({ id: 1, name: 'a', extra: 'x' }, ['id', 'name'])).toEqual({
      id: 1,
      name: 'a',
    });
  });
});
