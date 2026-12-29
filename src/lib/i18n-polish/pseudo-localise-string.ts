/**
 * Pseudo-localisation for the long-translation layout test (UX §19):
 * every string grows by roughly 40% (German-length), letters gain
 * diacritics so hard-coded English stands out, and the result is
 * bracketed so clipped text is visible at a glance. Interpolation
 * placeholders (`{{count}}`) and markup-ish `<0>…</0>` tags pass
 * through untouched, so a pseudo-localised bundle still renders.
 */
const ACCENTS = new Map(
  'aà bƀ cç dð eè fƒ gĝ hĥ iì jĵ kķ lľ mṁ nñ oò pṗ qɋ rŕ sš tţ uù vṽ wŵ xẋ yỳ zž AÀ BƁ CÇ DÐ EÈ FƑ GĜ HĤ IÌ JĴ KĶ LĽ MṀ NÑ OÒ PṖ QɊ RŔ SŠ TŢ UÙ VṼ WŴ XẊ YỲ ZŽ'
    .split(' ')
    .map((pair) => [pair[0] as string, pair.slice(1)]),
);

const PLACEHOLDER = /(\{\{[^}]+\}\}|<\/?\d+>)/g;

export function pseudoLocaliseString(value: string): string {
  if (!value) return value;
  const body = value
    .split(PLACEHOLDER)
    .map((part) =>
      part.startsWith('{{') || /^<\/?\d+>$/.test(part)
        ? part
        : [...part].map((char) => ACCENTS.get(char) ?? char).join(''),
    )
    .join('');
  // Pad with a visible filler proportional to the source length so
  // short labels (the ones that blow out toolbars) grow the most in
  // relative terms, mirroring real long translations.
  const pad = '·'.repeat(Math.max(2, Math.ceil(value.length * 0.4)));
  return `⟦${body} ${pad}⟧`;
}
