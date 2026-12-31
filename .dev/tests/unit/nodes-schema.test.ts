import { describe, expect, test } from 'bun:test';
import { getTableColumns } from 'drizzle-orm';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { nodes, validateNodeInput } from '../../../packages/server/src/db/nodes-schema';
import { musicPlaylistItems, videoPlaylistItems } from '../../../packages/server/src/db/schema';
import { isUuidv7 } from '../../../packages/server/src/db/uuidv7';

/** DB slice 6 (issue #298, TODO row 119): nodes identity + playlist joins. */
describe('nodes identity table', () => {
  test('uuidv7 PK generated app-side, owner/parent/kind/version/trash columns', () => {
    const cols = getTableColumns(nodes);
    expect(cols.id.name).toBe('id');
    expect(cols.ownerId.name).toBe('owner_id');
    expect(cols.parentId.name).toBe('parent_id');
    expect(cols.kind.name).toBe('kind');
    expect(cols.version.name).toBe('version');
    expect(cols.deletedAt.name).toBe('deleted_at');
    const generated = cols.id.defaultFn?.();
    expect(typeof generated).toBe('string');
    expect(isUuidv7(generated as string)).toBe(true);
  });

  test('checks: kind non-empty, version >= 1, not own parent', () => {
    const names = getTableConfig(nodes).checks.map((c) => c.name);
    expect(names).toContain('nodes_kind_nonempty');
    expect(names).toContain('nodes_version_positive');
    expect(names).toContain('nodes_not_own_parent');
  });

  test('validateNodeInput is fail-closed and trims', () => {
    expect(validateNodeInput({ ownerId: ' u1 ', kind: 'document' })).toEqual({
      ownerId: 'u1',
      kind: 'document',
      name: '',
    });
    expect(() => validateNodeInput({ ownerId: ' ', kind: 'document' })).toThrow();
    expect(() => validateNodeInput({ ownerId: 'u1', kind: 'Document' })).toThrow();
    expect(() => validateNodeInput({ ownerId: 'u1', kind: '' })).toThrow();
  });
});

describe('playlist join tables', () => {
  test('music: playlist/track/order_key with order-key check', () => {
    const cols = getTableColumns(musicPlaylistItems);
    expect(cols.playlistId.name).toBe('playlist_id');
    expect(cols.trackId.name).toBe('track_id');
    expect(cols.orderKey.name).toBe('order_key');
    expect(getTableConfig(musicPlaylistItems).checks.map((c) => c.name)).toContain(
      'music_playlist_items_order_key_shape',
    );
  });

  test('video: playlist/item/order_key with order-key check', () => {
    const cols = getTableColumns(videoPlaylistItems);
    expect(cols.playlistId.name).toBe('playlist_id');
    expect(cols.itemId.name).toBe('item_id');
    expect(getTableConfig(videoPlaylistItems).checks.map((c) => c.name)).toContain(
      'video_playlist_items_order_key_shape',
    );
  });
});
