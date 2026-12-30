import { SLIDE_FONT_SIZE } from '../slide-font';
import { SLIDE_LAYOUTS } from '../slide-layouts';
import { newSlideId, type SlideMaster, type SlideTheme, slideMasterSchema } from '../slide-model';
import { bodyLevelStyles } from './body-level-styles';
import { builtInLayoutDef } from './built-in-layout-def';

export function makeMaster(theme: SlideTheme, name = 'Slide master'): SlideMaster {
  return slideMasterSchema.parse({
    id: newSlideId(),
    name,
    theme,
    backgroundFill: { kind: 'solid', color: theme.background },
    titleStyle: {
      fontFamily: theme.headingFont,
      fontSize: SLIDE_FONT_SIZE.title,
      color: theme.text,
      bold: true,
      listType: 'none',
    },
    bodyStyles: bodyLevelStyles(theme),
    defaultTextStyle: { fontFamily: theme.bodyFont, color: theme.text },
    defaultShapeStyle: { fill: theme.accent, lineColor: theme.accent },
    defaultLineStyle: { lineColor: theme.text },
    layouts: SLIDE_LAYOUTS.map((l) => builtInLayoutDef(l.id, theme)),
  });
}
