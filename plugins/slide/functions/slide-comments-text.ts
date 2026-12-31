import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { SLIDE_FONT_SIZE } from './slide-font';
import {
  makeSlideShape,
  newSlideId,
  type Slide,
  type SlideComment,
  type SlideDeck,
  type SlideShape,
} from './slide-model';

/** Slide §3.4 Comments + §3.5 Text engine (slice 13). Pure functions:
 * comment threads, WordArt styles, date/time + slide-number fields,
 * header/footer resolution, equation gallery/structures with
 * linear→professional conversion, symbol subsets, emoji search, OLE
 * verdicts. No profile special cases; styles are data. */

export const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/* ---------------- Comments ---------------- */

export interface NewComment {
  anchor: SlideComment['anchor'];
  shapeId?: string;
  rangeStart?: number;
  rangeEnd?: number;
  author: string;
  body: string;
  now?: string;
}

export function addComment(slide: Slide, input: NewComment): Slide {
  const body = input.body.trim();
  if (!body) return slide;
  const shape = slide.shapes.find((s) => s.id === input.shapeId);
  const anchor = input.anchor === 'slide' || !shape ? 'slide' : input.anchor;
  const start = Math.max(0, Math.min(input.rangeStart ?? 0, shape?.text.length ?? 0));
  const end = Math.max(start, Math.min(input.rangeEnd ?? start, shape?.text.length ?? 0));
  const comment: SlideComment = {
    id: newSlideId(),
    anchor,
    shapeId: anchor === 'slide' ? '' : (shape?.id ?? ''),
    rangeStart: anchor === 'textRange' ? start : 0,
    rangeEnd: anchor === 'textRange' ? end : 0,
    author: input.author.trim().slice(0, 200),
    body: body.slice(0, 4_000),
    createdAt: input.now ?? new Date().toISOString(),
    resolved: false,
    replies: [],
  };
  return { ...slide, comments: [...slide.comments, comment].slice(-500) };
}

export function replyToComment(
  slide: Slide,
  commentId: string,
  author: string,
  body: string,
  now?: string,
): Slide {
  if (!body.trim()) return slide;
  return {
    ...slide,
    comments: slide.comments.map((c) =>
      c.id === commentId
        ? {
            ...c,
            replies: [
              ...c.replies,
              {
                id: newSlideId(),
                author: author.trim().slice(0, 200),
                body: body.trim().slice(0, 4_000),
                createdAt: now ?? new Date().toISOString(),
              },
            ].slice(-200),
          }
        : c,
    ),
  };
}

export function setCommentResolved(slide: Slide, commentId: string, resolved: boolean): Slide {
  return {
    ...slide,
    comments: slide.comments.map((c) => (c.id === commentId ? { ...c, resolved } : c)),
  };
}

export function deleteComment(slide: Slide, commentId: string): Slide {
  return { ...slide, comments: slide.comments.filter((c) => c.id !== commentId) };
}

export function commentCounts(deck: SlideDeck): { open: number; resolved: number; total: number } {
  let open = 0;
  let resolved = 0;
  for (const slide of deck.slides) for (const c of slide.comments) c.resolved ? resolved++ : open++;
  return { open, resolved, total: open + resolved };
}

/** The anchored text excerpt for a text-range comment, '' otherwise. */
export function commentExcerpt(slide: Slide, comment: SlideComment): string {
  if (comment.anchor !== 'textRange') return '';
  const shape = slide.shapes.find((s) => s.id === comment.shapeId);
  return shape ? shape.text.slice(comment.rangeStart, comment.rangeEnd) : '';
}

/* ---------------- Text box / WordArt ---------------- */

export function makeTextBox(vertical: boolean, deck: SlideDeck): SlideShape {
  return makeSlideShape({
    kind: 'text',
    name: vertical ? 'Vertical text box' : 'Text box',
    x: 2,
    y: 2,
    w: vertical ? 1 : 4,
    h: vertical ? 4 : 1,
    text: 'Text',
    fontSize: SLIDE_FONT_SIZE.heading,
    color: deck.theme.text,
    fontFamily: deck.theme.bodyFont,
    textDirection: vertical ? 'stacked' : 'horizontal',
  });
}

export interface WordArtStyle {
  id: string;
  label: string;
  patch: Partial<SlideShape>;
}

export const WORDART_STYLES: WordArtStyle[] = [
  { id: 'fill-accent', label: 'Fill — accent', patch: { color: '#2563eb', bold: true } },
  {
    id: 'fill-gradient',
    label: 'Fill — gradient',
    patch: { color: '#7c3aed', bold: true, textGlow: true },
  },
  { id: 'outline', label: 'Outline', patch: { color: '#111111', textOutline: true, bold: true } },
  { id: 'shadow', label: 'Shadow', patch: { color: '#111827', textShadow: true, bold: true } },
  { id: 'glow', label: 'Glow', patch: { color: '#0ea5e9', textGlow: true, bold: true } },
  {
    id: 'reflection',
    label: 'Reflection',
    patch: { color: '#334155', textReflection: true, bold: true },
  },
  {
    id: 'bevel',
    label: 'Bevel',
    patch: { color: '#475569', textShadow: true, textOutline: true, bold: true },
  },
  {
    id: 'arch',
    label: 'Arch transform',
    patch: { color: '#b45309', bold: true, textRotation3d: -12 },
  },
  {
    id: 'wave',
    label: 'Wave transform',
    patch: { color: '#047857', bold: true, italic: true, textRotation3d: 8 },
  },
  { id: 'slant', label: 'Slant transform', patch: { color: '#be123c', bold: true, italic: true } },
  { id: 'gold', label: 'Gold fill', patch: { color: '#d4af37', textShadow: true, bold: true } },
  {
    id: 'neon',
    label: 'Neon',
    patch: { color: '#22d3ee', textGlow: true, bold: true, caps: 'all' },
  },
];

export function applyWordArt(shape: SlideShape, styleId: string): SlideShape {
  const style = WORDART_STYLES.find((s) => s.id === styleId);
  if (!style) return shape;
  return {
    ...shape,
    ...style.patch,
    wordArtStyle: style.id,
    fontSize: Math.max(shape.fontSize, 40),
  };
}

export function makeWordArtShape(styleId: string, deck: SlideDeck): SlideShape {
  const base = makeTextBox(false, deck);
  return applyWordArt({ ...base, name: 'WordArt', text: 'Your text here', w: 6, h: 1.4 }, styleId);
}

/* ---------------- Fields: date/time, slide number ---------------- */

export const DATE_FORMATS: { id: string; label: string; options: Intl.DateTimeFormatOptions }[] = [
  {
    id: 'dmy',
    label: '27/12/2026',
    options: { day: '2-digit', month: '2-digit', year: 'numeric' },
  },
  {
    id: 'mdy',
    label: '12/27/2026',
    options: { month: '2-digit', day: '2-digit', year: 'numeric' },
  },
  {
    id: 'long',
    label: 'Sunday, 27 December 2026',
    options: { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' },
  },
  {
    id: 'medium',
    label: '27 Dec 2026',
    options: { day: 'numeric', month: 'short', year: 'numeric' },
  },
  { id: 'time', label: '23:15', options: { hour: '2-digit', minute: '2-digit' } },
  {
    id: 'datetime',
    label: '27/12/2026 23:15',
    options: {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    },
  },
];

export function formatFieldDate(
  date: Date,
  formatId: string,
  language: string,
  calendar: SlideShape['fieldCalendar'],
): string {
  const format = DATE_FORMATS.find((f) => f.id === formatId) ?? DATE_FORMATS[0];
  try {
    return new Intl.DateTimeFormat(language || 'en', {
      ...format?.options,
      calendar,
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat('en', format?.options).format(date);
  }
}

/** Live text for a field shape; fixed date fields keep their stored text. */
export function renderField(
  shape: SlideShape,
  slideIndex: number,
  slideTotal: number,
  now = new Date(),
): string {
  switch (shape.fieldKind) {
    case 'slideNumber':
      return String(slideIndex + 1);
    case 'slideTotal':
      return String(slideTotal);
    case 'dateTime':
      return shape.fieldAutoUpdate
        ? formatFieldDate(now, shape.fieldFormat, shape.fieldLanguage, shape.fieldCalendar)
        : shape.text;
    default:
      return shape.text;
  }
}

export function makeFieldShape(
  kind: 'dateTime' | 'slideNumber',
  deck: SlideDeck,
  opts: {
    format?: string;
    language?: string;
    calendar?: SlideShape['fieldCalendar'];
    autoUpdate?: boolean;
  } = {},
): SlideShape {
  const shape = makeSlideShape({
    kind: 'text',
    name: kind === 'dateTime' ? 'Date field' : 'Slide number',
    x: kind === 'dateTime' ? 0.7 : deck.widthIn - 1.7,
    y: deck.heightIn - 0.6,
    w: kind === 'dateTime' ? 3 : 1,
    h: 0.4,
    fontSize: SLIDE_FONT_SIZE.caption,
    color: deck.theme.text,
    fontFamily: deck.theme.bodyFont,
    align: kind === 'dateTime' ? 'left' : 'right',
    fieldKind: kind,
    fieldFormat: opts.format ?? 'dmy',
    fieldLanguage: opts.language ?? 'en',
    fieldCalendar: opts.calendar ?? 'gregory',
    fieldAutoUpdate: opts.autoUpdate ?? true,
  });
  return { ...shape, text: renderField(shape, 0, deck.slides.length) };
}

/* ---------------- Header & footer ---------------- */

export interface ResolvedHeaderFooter {
  dateText: string;
  footerText: string;
  slideNumberText: string;
}

/** What shows on a slide; empty strings render nothing. Title slide is
 * index 0 when don't-show-on-title is set. */
export function resolveHeaderFooter(
  deck: SlideDeck,
  slideIndex: number,
  now = new Date(),
): ResolvedHeaderFooter {
  const hf = deck.headerFooter;
  const suppressed = hf.dontShowOnTitle && slideIndex === 0;
  if (suppressed) return { dateText: '', footerText: '', slideNumberText: '' };
  return {
    dateText: hf.slideDateTime
      ? hf.slideDateAutoUpdate
        ? formatFieldDate(now, hf.slideDateFormat, hf.slideDateLanguage, 'gregory')
        : hf.slideDateFixedText
      : '',
    footerText: hf.slideFooter ? hf.slideFooterText : '',
    slideNumberText: hf.slideNumber ? String(slideIndex + 1) : '',
  };
}

/* ---------------- Equations ---------------- */

export const EQUATION_GALLERY: { id: string; label: string; linear: string }[] = [
  { id: 'area-circle', label: 'Area of a circle', linear: 'A = πr^2' },
  { id: 'binomial', label: 'Binomial theorem', linear: '(x+a)^n = Σ_(k=0)^n (n¦k) x^k a^(n-k)' },
  {
    id: 'expansion',
    label: 'Expansion of a sum',
    linear: '(1+x)^n = 1 + nx/1! + n(n-1)x^2/2! + …',
  },
  {
    id: 'fourier',
    label: 'Fourier series',
    linear: 'f(x) = a_0 + Σ_(n=1)^∞ (a_n cos(nx) + b_n sin(nx))',
  },
  { id: 'pythagorean', label: 'Pythagorean theorem', linear: 'a^2 + b^2 = c^2' },
  { id: 'quadratic', label: 'Quadratic formula', linear: 'x = (-b ± √(b^2-4ac))/2a' },
  { id: 'taylor', label: 'Taylor series', linear: 'e^x = 1 + x/1! + x^2/2! + x^3/3! + …' },
  { id: 'trig', label: 'Trig identity', linear: 'sin^2θ + cos^2θ = 1' },
  { id: 'euler', label: "Euler's identity", linear: 'e^(iπ) + 1 = 0' },
];

export const EQUATION_STRUCTURES: { id: string; label: string; template: string }[] = [
  { id: 'fraction', label: 'Fraction', template: '(a)/(b)' },
  { id: 'script', label: 'Sub/superscript', template: 'x_i^2' },
  { id: 'radical', label: 'Radical', template: '√(x)' },
  { id: 'integral', label: 'Integral', template: '∫_(a)^(b) f(x) dx' },
  { id: 'sum', label: 'Summation', template: 'Σ_(i=1)^(n) x_i' },
  { id: 'product', label: 'Product', template: '∏_(i=1)^(n) x_i' },
  { id: 'limit', label: 'Limit', template: 'lim_(x→∞) f(x)' },
  { id: 'matrix', label: 'Matrix', template: '[a b; c d]' },
  { id: 'accent', label: 'Accent', template: 'x̂ + x̄ + ẋ' },
  { id: 'brackets', label: 'Brackets', template: '⟨x⟩ {y} [z]' },
  { id: 'function', label: 'Function', template: 'sin(θ) + log(x)' },
  { id: 'operator', label: 'Operators', template: 'a ≤ b ≠ c ≈ d → ∞' },
];

export const SUPER: Record<string, string> = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
  '+': '⁺',
  '-': '⁻',
  '=': '⁼',
  '(': '⁽',
  ')': '⁾',
  a: 'ᵃ',
  b: 'ᵇ',
  c: 'ᶜ',
  d: 'ᵈ',
  e: 'ᵉ',
  f: 'ᶠ',
  g: 'ᵍ',
  h: 'ʰ',
  i: 'ⁱ',
  j: 'ʲ',
  k: 'ᵏ',
  l: 'ˡ',
  m: 'ᵐ',
  n: 'ⁿ',
  o: 'ᵒ',
  p: 'ᵖ',
  r: 'ʳ',
  s: 'ˢ',
  t: 'ᵗ',
  u: 'ᵘ',
  v: 'ᵛ',
  w: 'ʷ',
  x: 'ˣ',
  y: 'ʸ',
  z: 'ᶻ',
};
export const SUB: Record<string, string> = {
  '0': '₀',
  '1': '₁',
  '2': '₂',
  '3': '₃',
  '4': '₄',
  '5': '₅',
  '6': '₆',
  '7': '₇',
  '8': '₈',
  '9': '₉',
  '+': '₊',
  '-': '₋',
  '=': '₌',
  '(': '₍',
  ')': '₎',
  a: 'ₐ',
  e: 'ₑ',
  h: 'ₕ',
  i: 'ᵢ',
  j: 'ⱼ',
  k: 'ₖ',
  l: 'ₗ',
  m: 'ₘ',
  n: 'ₙ',
  o: 'ₒ',
  p: 'ₚ',
  r: 'ᵣ',
  s: 'ₛ',
  t: 'ₜ',
  u: 'ᵤ',
  v: 'ᵥ',
  x: 'ₓ',
};
export const GREEK: Record<string, string> = {
  alpha: 'α',
  beta: 'β',
  gamma: 'γ',
  delta: 'δ',
  epsilon: 'ε',
  zeta: 'ζ',
  eta: 'η',
  theta: 'θ',
  lambda: 'λ',
  mu: 'μ',
  nu: 'ν',
  xi: 'ξ',
  pi: 'π',
  rho: 'ρ',
  sigma: 'σ',
  tau: 'τ',
  phi: 'φ',
  chi: 'χ',
  psi: 'ψ',
  omega: 'ω',
  Gamma: 'Γ',
  Delta: 'Δ',
  Theta: 'Θ',
  Lambda: 'Λ',
  Pi: 'Π',
  Sigma: 'Σ',
  Phi: 'Φ',
  Psi: 'Ψ',
  Omega: 'Ω',
};

/** Linear format → professional (Unicode math) rendering. Handles
 * ^/_ scripts (single char or parenthesised), Greek names, and
 * fraction slash. Unknown script characters stay in ^(…) form. */
export function linearToProfessional(linear: string): string {
  let out = linear.replace(/\\([A-Za-z]+)/g, (m, name: string) => GREEK[name] ?? m);
  const script = (map: Record<string, string>, marker: string) =>
    new RegExp(`\\${marker}(?:\\(([^)]*)\\)|(\\S))`, 'g');
  const convert =
    (map: Record<string, string>) => (_m: string, paren?: string, single?: string) => {
      const body = paren ?? single ?? '';
      const mapped = [...body].map((ch) => map[ch]);
      return mapped.every(Boolean)
        ? mapped.join('')
        : `^(${body})`.replace('^', map === SUB ? '_' : '^');
    };
  out = out.replace(script(SUPER, '^'), convert(SUPER));
  out = out.replace(script(SUB, '_'), convert(SUB));
  return out.replace(/\s*\/\s*/g, ' ⁄ ');
}

export function makeEquationShape(linear: string, deck: SlideDeck): SlideShape {
  return makeSlideShape({
    kind: 'text',
    name: 'Equation',
    x: 3,
    y: 3,
    w: 6,
    h: 1,
    align: 'center',
    fontSize: SLIDE_FONT_SIZE.subtitle,
    fontFamily: 'Cambria Math',
    color: deck.theme.text,
    equationLinear: linear,
    text: linearToProfessional(linear),
  });
}

/* ---------------- OLE object ---------------- */

export const OLE_PROGRAMS = [
  'Microsoft Excel Worksheet',
  'Microsoft Word Document',
  'Microsoft PowerPoint Slide',
  'Paintbrush Picture',
  'Media Clip',
  'Package',
];

export function oleVerdict(shape: SlideShape): { ok: boolean; note: string } {
  if (!shape.oleProgram && !shape.oleSource) return { ok: false, note: 'No OLE object recorded.' };
  return {
    ok: true,
    note: 'Recorded only — OLE objects are never executed in Dockflow (security).',
  };
}

export function makeOleShape(
  program: string,
  source: string,
  displayAsIcon: boolean,
  deck: SlideDeck,
): SlideShape {
  return makeSlideShape({
    kind: 'text',
    name: program || 'Object',
    x: 4,
    y: 2.5,
    w: 4,
    h: 1.6,
    align: 'center',
    valign: 'middle',
    fontSize: SLIDE_FONT_SIZE.small,
    color: deck.theme.text,
    fill: '#f1f5f9',
    lineColor: '#94a3b8',
    text: displayAsIcon ? `▣ ${program || source}` : program || source,
    oleProgram: program,
    oleSource: source,
    oleDisplayAsIcon: displayAsIcon,
  });
}

/* ---------------- Symbols + emoji ---------------- */

export const SYMBOL_SUBSETS: { id: string; label: string; chars: string }[] = [
  {
    id: 'latin',
    label: 'Latin-1 supplement',
    chars: 'ÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖ×ØÙÚÛÜÝÞßàáâãäåæçèéêëìíîïðñòóôõö÷øùúûüýþÿ',
  },
  { id: 'greek', label: 'Greek', chars: 'ΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩαβγδεζηθικλμνξοπρστυφχψω' },
  {
    id: 'math',
    label: 'Mathematical operators',
    chars: '∀∁∂∃∄∅∆∇∈∉∊∋∌∍∎∏∐∑−∕∖∗∘∙√∛∜∝∞∟∠∡∢∣∤∥∦∧∨∩∪∫∬∭∮∯∰∱∲∳',
  },
  { id: 'relations', label: 'Relations', chars: '≈≠≡≤≥≪≫⊂⊃⊆⊇⊄⊅⊕⊗⊥⋅⋄⋆⋇⋈⋉⋊⋋⋌⋍⋎⋏⋐⋑⋒⋓' },
  {
    id: 'arrows',
    label: 'Arrows',
    chars: '←↑→↓↔↕↖↗↘↙↚↛↜↝↞↟↠↡↢↣↤↥↦↧↨↩↪↫↬↭↮↯↰↱↲↳↴↵↶↷↸↹↺↻⇐⇑⇒⇓⇔⇕⇖⇗⇘⇙⇚⇛',
  },
  { id: 'currency', label: 'Currency', chars: '¢£¤¥ƒ֏؋৲৳૱௹฿₠₡₢₣₤₥₦₧₨₩₪₫€₭₮₯₰₱₲₳₴₵₶₷₸₹₺₻₼₽₾₿' },
  {
    id: 'punctuation',
    label: 'Punctuation',
    chars: '¡¿«»‹›«»„“”‚‘’†‡•…‰‱′″‴‹›※‼‽‾‿⁀⁁⁂⁃⁄⁅⁆⁇⁈⁉⁊⁋⁌⁍⁎⁏⁐⁑⁒⁓⁔⁕⁖⁗⁘⁙⁚⁛⁜⁝⁞',
  },
  {
    id: 'shapes',
    label: 'Geometric shapes',
    chars: '■□▢▣▤▥▦▧▨▩▪▫▬▭▮▯▰▱▲△▴▵▶▷▸▹►▻▼▽▾▿◀◁◂◃◄◅◆◇◈◉◊○◌◍◎●◐◑◒◓◔◕◖◗◘◙◚◛◜◝◞◟◠◡◢◣◤◥◦◧◨◩◪◫◬◭◮◯',
  },
  {
    id: 'dingbats',
    label: 'Dingbats',
    chars: '✀✁✂✃✄✅✆✇✈✉✊✋✌✍✎✏✐✑✒✔✕✖✗✘✙✚✛✜✝✞✟✠✡✢✣✤✥✦✧✨✩✪✫✬✭✮✯✰✱✲✳✴✵✶✷✸✹✺✻✼✽✾✿❀❁❂❃❄❅❆❇❈❉❊❋',
  },
];

export const SYMBOL_FONTS = [
  '(normal text)',
  'Symbol',
  'Wingdings',
  'Webdings',
  'Cambria Math',
  'Segoe UI Symbol',
];

export function symbolFromCode(code: string): string {
  const trimmed = code.trim().replace(/^U\+/i, '');
  const value = Number.parseInt(trimmed, 16);
  if (!trimmed || Number.isNaN(value) || value < 0 || value > 0x10ffff) return '';
  try {
    return String.fromCodePoint(value);
  } catch (error) {
    ignoreCaughtError(
      'render symbol from code',
      error,
      'an out-of-range code point renders as empty',
    );
    return '';
  }
}

export function charCodeOf(char: string): string {
  const point = char.codePointAt(0);
  return point === undefined ? '' : point.toString(16).toUpperCase().padStart(4, '0');
}

export function pushRecentSymbol(recents: string[], char: string): string[] {
  if (!char) return recents;
  return [char, ...recents.filter((c) => c !== char)].slice(0, 24);
}

export const EMOJI_CATEGORIES: { id: string; label: string; items: [string, string][] }[] = [
  {
    id: 'smileys',
    label: 'Smileys',
    items: [
      ['😀', 'grinning'],
      ['😂', 'joy laugh'],
      ['🙂', 'smile'],
      ['😉', 'wink'],
      ['😍', 'heart eyes love'],
      ['🤔', 'thinking'],
      ['👍', 'thumbs up yes'],
      ['👏', 'clap applause'],
      ['🙏', 'thanks please'],
      ['💪', 'strong muscle'],
    ],
  },
  {
    id: 'objects',
    label: 'Objects',
    items: [
      ['📌', 'pin'],
      ['📎', 'paperclip'],
      ['✏️', 'pencil edit'],
      ['📊', 'chart graph'],
      ['💡', 'idea light'],
      ['🔥', 'fire hot'],
      ['⭐', 'star'],
      ['✅', 'check done'],
      ['❌', 'cross no'],
      ['⚠️', 'warning'],
    ],
  },
  {
    id: 'symbols',
    label: 'Symbols',
    items: [
      ['➡️', 'arrow right next'],
      ['⬆️', 'arrow up'],
      ['🔴', 'red circle'],
      ['🟢', 'green circle'],
      ['🔵', 'blue circle'],
      ['💯', 'hundred percent'],
      ['🎯', 'target goal'],
      ['🚀', 'rocket launch'],
      ['📈', 'growth up'],
      ['📉', 'decline down'],
    ],
  },
  {
    id: 'nature',
    label: 'Nature',
    items: [
      ['🌍', 'earth world'],
      ['☀️', 'sun'],
      ['🌙', 'moon night'],
      ['🌱', 'seedling growth'],
      ['🌳', 'tree'],
      ['💧', 'water drop'],
      ['❄️', 'snow cold'],
      ['⚡', 'lightning energy'],
      ['🌈', 'rainbow'],
      ['🍀', 'clover luck'],
    ],
  },
];

export function searchEmoji(query: string): { char: string; name: string; category: string }[] {
  const q = fold(query.trim());
  const all = EMOJI_CATEGORIES.flatMap((c) =>
    c.items.map(([char, name]) => ({ char, name, category: c.id })),
  );
  return q ? all.filter((e) => fold(e.name).includes(q) || e.char === query.trim()) : all;
}

export function commentsTextCatalogue() {
  return {
    wordArt: WORDART_STYLES.map(({ id, label }) => ({ id, label })),
    dateFormats: DATE_FORMATS.map(({ id, label }) => ({ id, label })),
    equations: EQUATION_GALLERY,
    structures: EQUATION_STRUCTURES,
    symbolSubsets: SYMBOL_SUBSETS.map(({ id, label }) => ({ id, label })),
    symbolFonts: SYMBOL_FONTS,
    emojiCategories: EMOJI_CATEGORIES.map(({ id, label }) => ({ id, label })),
    olePrograms: OLE_PROGRAMS,
    inkEquation: 'status-only' as const,
  };
}
