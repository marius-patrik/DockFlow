import type { SlideDeck } from '../slide-model';
import { ensureMasters } from './ensure-masters';
import { masterGraphicShapes } from './master-graphic-shapes';
import { propagateLayoutToSlide } from './propagate-layout-to-slide';

/** Apply a master to selected slides (or all): theme, background,
 * master graphics and layout placeholder styles propagate. */
export function applyMaster(
  deck: SlideDeck,
  masterId: string,
  slideIds: string[] | null,
): SlideDeck {
  const withMasters = ensureMasters(deck);
  const master = withMasters.masters.find((m) => m.id === masterId);
  if (!master) return withMasters;
  const graphics = masterGraphicShapes(master);
  return {
    ...withMasters,
    activeMasterId: masterId,
    slides: withMasters.slides.map((slide) => {
      if (slideIds && !slideIds.includes(slide.id)) return slide;
      const layout =
        master.layouts.find((l) => l.id === slide.layoutId) ??
        master.layouts.find((l) => l.builtIn === slide.layout);
      const styled = propagateLayoutToSlide(slide, master, layout);
      return {
        ...styled,
        masterId,
        layoutId: layout?.id ?? '',
        themeOverride: null,
        background: master.theme.background,
        backgroundFill: master.backgroundFill,
        shapes: [
          ...(slide.hideBackgroundGraphics ? [] : graphics.map((g) => ({ ...g }))),
          ...styled.shapes.filter((s) => !s.id.startsWith('master-')),
        ],
      };
    }),
  };
}
