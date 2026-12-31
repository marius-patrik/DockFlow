import type { ThemeColours } from '@dockflow/lib/document-types';
import { colourOf } from './colour-of';
import { DEFAULT_DOCUMENT_DESIGN } from './design-catalogue';
import { recordOf } from './record-of';

export function normalizeThemeColours(value: unknown): ThemeColours {
  const raw = recordOf(value);
  const base = DEFAULT_DOCUMENT_DESIGN.colours;
  return {
    text: colourOf(raw.text, base.text),
    background: colourOf(raw.background, base.background),
    accent1: colourOf(raw.accent1, base.accent1),
    accent2: colourOf(raw.accent2, base.accent2),
    accent3: colourOf(raw.accent3, base.accent3),
    accent4: colourOf(raw.accent4, base.accent4),
    accent5: colourOf(raw.accent5, base.accent5),
    accent6: colourOf(raw.accent6, base.accent6),
    hyperlink: colourOf(raw.hyperlink, base.hyperlink),
    followedHyperlink: colourOf(raw.followedHyperlink, base.followedHyperlink),
  };
}
