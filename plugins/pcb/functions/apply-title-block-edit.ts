import { normalizeTitleBlockFields } from './normalize-title-block-fields';
import type { TitleBlockEdit } from './project-home';
import { normalizePageSetup, type PageSetup } from './schematic-graphics';

/** Merge an edit into a page setup, normalised (unknown paper → A4). */
export function applyTitleBlockEdit(setup: PageSetup, edit: TitleBlockEdit): PageSetup {
  return normalizePageSetup({
    paper: edit.paper ?? setup.paper,
    portrait: edit.portrait ?? setup.portrait,
    marginsMm: edit.marginsMm ?? setup.marginsMm,
    titleBlock: normalizeTitleBlockFields({ ...setup.titleBlock, ...edit.titleBlock }),
  });
}
