import { VIDEO_MENU_ITEMS, type VideoMenuItem } from './video-menus';

export function searchMenuItems(query: string): VideoMenuItem[] {
  const folded = query.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  if (!folded) return VIDEO_MENU_ITEMS;
  return VIDEO_MENU_ITEMS.filter((menuItem) =>
    `${menuItem.menu} ${menuItem.label} ${menuItem.commandId}`
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .includes(folded),
  );
}
