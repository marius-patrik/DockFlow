import { normalizeParagraphFormat } from '@dockflow/lib/document/normalize-paragraph-format';
import {
  EMPTY_PARAGRAPH_FORMAT,
  type ParagraphFormat,
} from '@dockflow/lib/document/paragraph-format';
import { documentStyle } from '@dockflow/lib/document/styles/document-style';
import {
  type DocumentStyle,
  type DocumentStyleKind,
  STYLES_BY_ID,
  type StyleTextAlign,
} from '@dockflow/lib/document/styles/document-styles';
import { isUserStyleId } from '@dockflow/lib/document/styles/is-user-style-id';
import { normalizeStyleCharacter } from '@dockflow/lib/document/styles/normalize-style-character';
import { pickKnown } from '@dockflow/lib/document/styles/pick-known';
import { recordOf } from '@dockflow/lib/document/styles/record-of';
import { styleCatalogue } from '@dockflow/lib/document/styles/style-catalogue';
import { SHORTCUT_RE } from '@dockflow/lib/document/styles/style-shortcut-types';

/**
 * Validate user style definitions from storage / organizer / Typst
 * marker. Built-in ids are kept as overrides; new ids must be
 * `user-*`. Based-on/next must resolve inside the merged catalogue
 * (same kind, never self) or fall back to Normal / the style itself.
 */
export function normalizeCustomStyles(input: unknown): DocumentStyle[] {
  if (!Array.isArray(input)) return [];
  const styles: DocumentStyle[] = [];
  const seen = new Set<string>();
  for (const entry of input.slice(0, 200)) {
    const raw = recordOf(entry);
    const id = typeof raw.id === 'string' ? raw.id : '';
    const builtin = STYLES_BY_ID.get(id);
    if ((!builtin && !isUserStyleId(id)) || seen.has(id)) continue;
    const kind: DocumentStyleKind =
      raw.kind === 'character' ? 'character' : (builtin?.kind ?? 'paragraph');
    if (builtin && builtin.kind !== kind) continue;
    const name =
      typeof raw.name === 'string' && raw.name.trim()
        ? raw.name.trim().slice(0, 80)
        : (builtin?.name ?? id);
    seen.add(id);
    styles.push({
      id,
      name,
      kind,
      basedOn: typeof raw.basedOn === 'string' ? raw.basedOn : (builtin?.basedOn ?? null),
      next: typeof raw.next === 'string' ? raw.next : (builtin?.next ?? null),
      quickStyle: typeof raw.quickStyle === 'boolean' ? raw.quickStyle : true,
      recommended: typeof raw.recommended === 'boolean' ? raw.recommended : true,
      textAlign: (['left', 'center', 'right', 'justify'] as const).includes(
        raw.textAlign as StyleTextAlign,
      )
        ? (raw.textAlign as StyleTextAlign)
        : null,
      paragraph:
        kind === 'paragraph'
          ? pickKnown(recordOf(raw.paragraph), EMPTY_PARAGRAPH_FORMAT, (value) =>
              normalizeParagraphFormat(value as Partial<ParagraphFormat>),
            )
          : {},
      character: normalizeStyleCharacter(raw.character),
      shortcut:
        typeof raw.shortcut === 'string' && SHORTCUT_RE.test(raw.shortcut) ? raw.shortcut : null,
      hidden: raw.hidden === true,
      priority:
        typeof raw.priority === 'number' && Number.isFinite(raw.priority)
          ? Math.min(1000, Math.max(0, Math.round(raw.priority)))
          : 100,
      custom: true,
      linkedId: typeof raw.linkedId === 'string' ? raw.linkedId : (builtin?.linkedId ?? null),
      latent: typeof raw.latent === 'boolean' ? raw.latent : (builtin?.latent ?? false),
      unhideWhenUsed:
        typeof raw.unhideWhenUsed === 'boolean'
          ? raw.unhideWhenUsed
          : (builtin?.unhideWhenUsed ?? false),
    });
  }
  const catalogue = styleCatalogue(styles);
  for (const style of styles) {
    const basedOn = documentStyle(style.basedOn, catalogue);
    style.basedOn =
      basedOn && basedOn.kind === style.kind && basedOn.id !== style.id
        ? basedOn.id
        : style.kind === 'paragraph' && style.id !== 'normal'
          ? 'normal'
          : null;
    const linked = documentStyle(style.linkedId, catalogue);
    style.linkedId = linked && linked.kind !== style.kind ? linked.id : null;
    const next = documentStyle(style.next, catalogue);
    style.next =
      next && next.kind === 'paragraph' ? next.id : style.kind === 'paragraph' ? 'normal' : null;
  }
  return styles;
}
