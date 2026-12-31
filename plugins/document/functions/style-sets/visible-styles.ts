import type { DocumentStyle } from '../styles';

export type StyleListFilter = 'recommended' | 'gallery' | 'all' | 'in-use';

/**
 * The one visibility + ordering rule for the Styles pane and gallery:
 * restricted (`hidden`) styles show only in All; latent styles stay
 * out of Recommended/gallery until used (then `unhideWhenUsed`
 * surfaces them in Recommended, and in the gallery when the style is
 * also show-in-gallery); ordering is uiPriority, then name.
 */
export function visibleStyles(
  catalogue: DocumentStyle[],
  filter: StyleListFilter,
  inUse: ReadonlySet<string>,
): DocumentStyle[] {
  return catalogue
    .filter((style) => {
      if (filter === 'all') return true;
      if (style.hidden) return false;
      const used = inUse.has(style.id);
      if (filter === 'in-use') return used;
      const latentHidden = style.latent && !(used && style.unhideWhenUsed);
      if (latentHidden) return false;
      if (filter === 'gallery') return style.quickStyle;
      return style.recommended || (style.latent && used);
    })
    .sort((a, b) => a.priority - b.priority || a.name.localeCompare(b.name));
}
