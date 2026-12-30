import type { SlideComment, SlideShape } from './slide-model';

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

/* ---------------- Header & footer ---------------- */

export interface ResolvedHeaderFooter {
  dateText: string;
  footerText: string;
  slideNumberText: string;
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

/* ---------------- OLE object ---------------- */

export const OLE_PROGRAMS = [
  'Microsoft Excel Worksheet',
  'Microsoft Word Document',
  'Microsoft PowerPoint Slide',
  'Paintbrush Picture',
  'Media Clip',
  'Package',
];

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
