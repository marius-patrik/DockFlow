import { DOCUMENT_STYLES, type DocumentStyle, normalizeCustomStyles } from '../styles';
import type { StyleDocDefaults } from './style-set-types';
import { wordStyleId } from './word-style-id';

export interface ParsedStylesXml {
  styles: DocumentStyle[];
  docDefaults: StyleDocDefaults;
  latentNames: string[];
}

function attr(tag: string, name: string): string | null {
  const match = new RegExp(`${name}="([^"]*)"`).exec(tag);
  return match ? (match[1] ?? null) : null;
}

function unescapeXml(value: string): string {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&gt;/g, '>')
    .replace(/&lt;/g, '<')
    .replace(/&amp;/g, '&');
}

function slugify(name: string): string {
  return (
    name
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'style'
  );
}

const BY_WORD_ID = new Map(DOCUMENT_STYLES.map((style) => [wordStyleId(style), style]));
const BY_NAME = new Map(DOCUMENT_STYLES.map((style) => [style.name.toLowerCase(), style]));

/**
 * Read a WordprocessingML `word/styles.xml` part back into style
 * definitions: docDefaults, latentStyles exceptions, and each
 * style's type/basedOn/next/link/uiPriority/qFormat/semiHidden/
 * unhideWhenUsed plus its paragraph/run properties. Known Word
 * styles map to their catalogue ids; unknown styles become user
 * styles. Junk input yields empty results, never a throw.
 */
export function parseStylesXml(xml: string): ParsedStylesXml {
  const empty: ParsedStylesXml = {
    styles: [],
    docDefaults: {
      fontFamily: null,
      fontSizePt: null,
      lineSpacingMultiple: null,
      spaceAfterPt: null,
      color: null,
    },
    latentNames: [],
  };
  if (typeof xml !== 'string' || !xml.includes('<w:styles')) return empty;

  const defaultsBlock = /<w:docDefaults>([\s\S]*?)<\/w:docDefaults>/.exec(xml)?.[1] ?? '';
  const docDefaults: StyleDocDefaults = {
    fontFamily: attr(defaultsBlock, 'w:ascii'),
    fontSizePt: (() => {
      const sz = /<w:sz w:val="(\d+)"/.exec(defaultsBlock);
      return sz ? Number(sz[1]) / 2 : null;
    })(),
    lineSpacingMultiple: (() => {
      const line = /w:line="(\d+)"/.exec(defaultsBlock);
      return line ? Number(line[1]) / 240 : null;
    })(),
    spaceAfterPt: (() => {
      const after = /w:after="(\d+)"/.exec(defaultsBlock);
      return after ? Number(after[1]) / 20 : null;
    })(),
    color: (() => {
      const color = /<w:color w:val="([0-9A-Fa-f]{6})"/.exec(defaultsBlock);
      return color ? `#${color[1]!.toLowerCase()}` : null;
    })(),
  };

  const latentNames: string[] = [];
  for (const match of xml.matchAll(/<w:lsdException ([^/>]*)\/>/g)) {
    const name = attr(match[1] ?? '', 'w:name');
    if (name) latentNames.push(unescapeXml(name));
  }
  const latentSet = new Set(latentNames.map((name) => name.toLowerCase()));

  const rawStyles: Array<Record<string, unknown>> = [];
  const wordIdToId = new Map<string, string>();
  const blocks = [...xml.matchAll(/<w:style ([^>]*)>([\s\S]*?)<\/w:style>/g)];
  for (const [, attrs, body] of blocks) {
    const wordId = attr(attrs ?? '', 'w:styleId') ?? '';
    const name = unescapeXml(attr(body ?? '', 'w:val') ?? wordId);
    const known = BY_WORD_ID.get(wordId) ?? BY_NAME.get(name.toLowerCase());
    const id = known?.id ?? (wordId.startsWith('user-') ? wordId : `user-${slugify(name)}-xml`);
    wordIdToId.set(wordId, id);
  }
  const resolveRef = (body: string, tag: string): string | null => {
    const match = new RegExp(`<w:${tag} w:val="([^"]*)"`).exec(body);
    if (!match) return null;
    return wordIdToId.get(match[1] ?? '') ?? BY_WORD_ID.get(match[1] ?? '')?.id ?? null;
  };

  for (const [, attrs, body] of blocks) {
    const wordId = attr(attrs ?? '', 'w:styleId') ?? '';
    const kind = attr(attrs ?? '', 'w:type') === 'character' ? 'character' : 'paragraph';
    const name = unescapeXml(/<w:name w:val="([^"]*)"/.exec(body ?? '')?.[1] ?? wordId);
    const id = wordIdToId.get(wordId) ?? `user-${slugify(name)}-xml`;
    const spacing = /<w:spacing ([^/>]*)\/>/.exec(body ?? '')?.[1] ?? '';
    const ind = /<w:ind ([^/>]*)\/>/.exec(body ?? '')?.[1] ?? '';
    const jc = /<w:jc w:val="([^"]*)"/.exec(body ?? '')?.[1];
    const outline = /<w:outlineLvl w:val="(\d+)"/.exec(body ?? '');
    const sz = /<w:sz w:val="(\d+)"/.exec(body ?? '');
    const color = /<w:color w:val="([0-9A-Fa-f]{6})"/.exec(body ?? '');
    const priority = /<w:uiPriority w:val="(\d+)"/.exec(body ?? '');
    const latent = body!.includes('<w:semiHidden/>') || latentSet.has(name.toLowerCase());
    rawStyles.push({
      id,
      name,
      kind,
      basedOn: resolveRef(body ?? '', 'basedOn'),
      next: resolveRef(body ?? '', 'next'),
      linkedId: resolveRef(body ?? '', 'link'),
      quickStyle: body!.includes('<w:qFormat/>'),
      recommended: !latent,
      hidden: false,
      latent,
      unhideWhenUsed: body!.includes('<w:unhideWhenUsed/>'),
      priority: priority ? Number(priority[1]) : 100,
      textAlign:
        jc === 'both' ? 'justify' : jc === 'center' || jc === 'right' || jc === 'left' ? jc : null,
      paragraph:
        kind === 'paragraph'
          ? {
              ...(attr(spacing, 'w:before')
                ? { spaceBeforePt: Number(attr(spacing, 'w:before')) / 20 }
                : {}),
              ...(attr(spacing, 'w:after')
                ? { spaceAfterPt: Number(attr(spacing, 'w:after')) / 20 }
                : {}),
              ...(attr(spacing, 'w:line')
                ? {
                    lineSpacingMode: 'multiple',
                    lineSpacingMultiple: Number(attr(spacing, 'w:line')) / 240,
                  }
                : {}),
              ...(attr(ind, 'w:left')
                ? { indentLeftCm: Number((Number(attr(ind, 'w:left')) / 567).toFixed(2)) }
                : {}),
              ...(attr(ind, 'w:right')
                ? { indentRightCm: Number((Number(attr(ind, 'w:right')) / 567).toFixed(2)) }
                : {}),
              ...(attr(ind, 'w:firstLine')
                ? {
                    firstLineIndentCm: Number((Number(attr(ind, 'w:firstLine')) / 567).toFixed(2)),
                  }
                : {}),
              ...(attr(ind, 'w:hanging')
                ? {
                    firstLineIndentCm: -Number((Number(attr(ind, 'w:hanging')) / 567).toFixed(2)),
                  }
                : {}),
              ...(body!.includes('<w:keepNext/>') ? { keepWithNext: true } : {}),
              ...(body!.includes('<w:keepLines/>') ? { keepLines: true } : {}),
              ...(body!.includes('<w:pageBreakBefore/>') ? { pageBreakBefore: true } : {}),
              ...(outline ? { outlineLevel: Number(outline[1]) + 1 } : {}),
            }
          : {},
      character: {
        ...(body!.includes('<w:b/>') ? { bold: true } : {}),
        ...(body!.includes('<w:i/>') ? { italic: true } : {}),
        ...(body!.includes('<w:caps/>') ? { allCaps: true } : {}),
        ...(body!.includes('<w:smallCaps/>') ? { smallCaps: true } : {}),
        ...(body!.includes('<w:u ') ? { underline: true } : {}),
        ...(color ? { color: `#${color[1]!.toLowerCase()}` } : {}),
        format: {
          ...(attr(body ?? '', 'w:ascii') ? { fontFamily: attr(body ?? '', 'w:ascii') } : {}),
          ...(sz ? { fontSizePt: Number(sz[1]) / 2 } : {}),
        },
      },
    });
  }
  return { styles: normalizeCustomStyles(rawStyles), docDefaults, latentNames };
}
