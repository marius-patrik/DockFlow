import type { SlideDeck } from '../slide-model';
import { ensureMasters } from './ensure-masters';
import { ensureNotesMaster } from './ensure-notes-master';

export function mastersSummary(deck: SlideDeck) {
  const withMasters = ensureMasters(deck);
  return {
    activeMasterId: withMasters.activeMasterId,
    masters: withMasters.masters.map((master) => ({
      id: master.id,
      name: master.name,
      preserve: master.preserve,
      themeName: master.theme.name,
      layoutCount: master.layouts.length,
      galleryLayoutCount: master.layouts.filter((l) => l.showInGallery).length,
      slideCount: withMasters.slides.filter(
        (s) =>
          s.masterId === master.id || (!s.masterId && withMasters.activeMasterId === master.id),
      ).length,
      unused: !withMasters.slides.some((s) => s.masterId === master.id),
    })),
    handoutSlidesPerPage: withMasters.handoutMaster.slidesPerPage,
    notesPlaceholderCount: ensureNotesMaster(withMasters).notesMaster.placeholders.length,
  };
}
