import type { DecryptedItem } from '@dockflow/plugin-keychain/functions/keychain-types';
import type { ItemDraft } from './item-editor';

export function draftFromItem(item: DecryptedItem): ItemDraft {
  return {
    id: item.record.id,
    type: item.record.type,
    title: item.record.title,
    username: item.record.username,
    urls: [...item.record.urls],
    folder: item.record.folder,
    tags: [...item.record.tags],
    favourite: item.record.favourite,
    payload: structuredClone(item.payload),
    isNew: false,
  };
}
