import type { SlideDeck, SlideTheme } from '../slide-model';
import { mapMaster } from './map-master';
import { propagateMaster } from './propagate-master';

export function applyMasterTheme(deck: SlideDeck, masterId: string, theme: SlideTheme): SlideDeck {
  const next = mapMaster(deck, masterId, (master) => ({
    ...master,
    theme,
    backgroundFill: { ...master.backgroundFill, kind: 'solid' as const, color: theme.background },
    titleStyle: { ...master.titleStyle, fontFamily: theme.headingFont, color: theme.text },
    bodyStyles: master.bodyStyles.map((s) => ({
      ...s,
      fontFamily: theme.bodyFont,
      color: theme.text,
    })),
  }));
  return propagateMaster(next, masterId);
}
