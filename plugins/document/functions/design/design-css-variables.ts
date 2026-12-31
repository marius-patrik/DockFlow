import type { DocumentDesign } from '@dockflow/lib/document-types';
import { EFFECTS_SETS } from './design-catalogue';

/** CSS variables the editor page surface + galleries consume. */
export function designCssVariables(design: DocumentDesign): Record<string, string> {
  const effects = EFFECTS_SETS.find((set) => set.id === design.effects) ?? EFFECTS_SETS[1]!;
  return {
    '--doc-text': design.colours.text,
    '--doc-background': design.colours.background,
    '--doc-accent': design.colours.accent1,
    '--doc-accent2': design.colours.accent2,
    '--doc-accent3': design.colours.accent3,
    '--doc-hyperlink': design.colours.hyperlink,
    '--doc-heading-font': design.fonts.heading,
    '--doc-body-font': design.fonts.body,
    '--doc-heading-shadow': effects.headingShadow,
    '--doc-space-after': `${design.defaults.spaceAfterPt}pt`,
    '--doc-line-spacing': String(design.defaults.lineSpacing),
  };
}
