import { type DocumentStyle, normalizeCustomStyles } from '../styles';
import type { DocumentStyleSet, StyleDocDefaults } from './style-set-types';

function slugify(name: string): string {
  const slug = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return slug || 'set';
}

/** Capture the document's current styles as a new named style set. */
export function saveAsStyleSet(
  name: string,
  custom: DocumentStyle[],
  suffix: string,
): DocumentStyleSet {
  const overrides = normalizeCustomStyles(custom);
  const normal = overrides.find((style) => style.id === 'normal');
  const docDefaults: StyleDocDefaults = {
    fontFamily: normal?.character.format?.fontFamily ?? null,
    fontSizePt: normal?.character.format?.fontSizePt ?? null,
    lineSpacingMultiple: normal?.paragraph.lineSpacingMultiple ?? null,
    spaceAfterPt: normal?.paragraph.spaceAfterPt ?? null,
    color: normal?.character.color ?? null,
  };
  const cleanSuffix =
    suffix
      .replace(/[^a-z0-9]/gi, '')
      .toLowerCase()
      .slice(0, 8) || '1';
  return {
    id: `user-set-${slugify(name)}-${cleanSuffix}`,
    name: name.trim().slice(0, 80) || 'My style set',
    description: '',
    docDefaults,
    overrides,
    custom: true,
  };
}
