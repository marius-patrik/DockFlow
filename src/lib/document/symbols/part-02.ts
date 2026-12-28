import type { EquationPreset } from './part-01';

export const EQUATION_GALLERY: EquationPreset[] = [
  {
    id: 'quadratic',
    label: 'Quadratic formula',
    source: 'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}',
  },
  { id: 'fraction', label: 'Fraction', source: '\\frac{a}{b}' },
  { id: 'sqrt', label: 'Square root', source: '\\sqrt{x^2 + y^2}' },
  { id: 'integral', label: 'Integral', source: '\\int_a^b f(x) dx' },
  { id: 'sum', label: 'Summation', source: '\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}' },
  { id: 'product', label: 'Product', source: '\\prod_{i=1}^{n} a_i' },
  { id: 'limit', label: 'Limit', source: '\\lim_{x \\to \\infty} \\frac{1}{x} = 0' },
  { id: 'binomial', label: 'Binomial coefficient', source: '\\binom{n}{k} = \\frac{n!}{k!(n-k)!}' },
  { id: 'euler', label: "Euler's identity", source: 'e^{i\\pi} + 1 = 0' },
  { id: 'pythagoras', label: 'Pythagorean theorem', source: 'a^2 + b^2 = c^2' },
  { id: 'area-circle', label: 'Area of a circle', source: 'A = \\pi r^2' },
  {
    id: 'derivative',
    label: 'Derivative',
    source: "f'(x) = \\lim_{h \\to 0} \\frac{f(x+h) - f(x)}{h}",
  },
];

export const MATH_COMMANDS: Record<string, { preview: string; typst: string }> = {
  alpha: { preview: 'α', typst: 'alpha' },
  beta: { preview: 'β', typst: 'beta' },
  gamma: { preview: 'γ', typst: 'gamma' },
  delta: { preview: 'δ', typst: 'delta' },
  epsilon: { preview: 'ε', typst: 'epsilon' },
  theta: { preview: 'θ', typst: 'theta' },
  lambda: { preview: 'λ', typst: 'lambda' },
  mu: { preview: 'μ', typst: 'mu' },
  pi: { preview: 'π', typst: 'pi' },
  sigma: { preview: 'σ', typst: 'sigma' },
  tau: { preview: 'τ', typst: 'tau' },
  phi: { preview: 'φ', typst: 'phi' },
  omega: { preview: 'ω', typst: 'omega' },
  Delta: { preview: 'Δ', typst: 'Delta' },
  Sigma: { preview: 'Σ', typst: 'Sigma' },
  Omega: { preview: 'Ω', typst: 'Omega' },
  infty: { preview: '∞', typst: 'infinity' },
  times: { preview: '×', typst: 'times' },
  cdot: { preview: '·', typst: 'dot' },
  div: { preview: '÷', typst: 'div' },
  pm: { preview: '±', typst: 'plus.minus' },
  mp: { preview: '∓', typst: 'minus.plus' },
  leq: { preview: '≤', typst: 'lt.eq' },
  geq: { preview: '≥', typst: 'gt.eq' },
  neq: { preview: '≠', typst: 'eq.not' },
  approx: { preview: '≈', typst: 'approx' },
  equiv: { preview: '≡', typst: 'equiv' },
  to: { preview: '→', typst: 'arrow.r' },
  rightarrow: { preview: '→', typst: 'arrow.r' },
  leftarrow: { preview: '←', typst: 'arrow.l' },
  Rightarrow: { preview: '⇒', typst: 'arrow.r.double' },
  in: { preview: '∈', typst: 'in' },
  notin: { preview: '∉', typst: 'in.not' },
  subset: { preview: '⊂', typst: 'subset' },
  cup: { preview: '∪', typst: 'union' },
  cap: { preview: '∩', typst: 'sect' },
  forall: { preview: '∀', typst: 'forall' },
  exists: { preview: '∃', typst: 'exists' },
  emptyset: { preview: '∅', typst: 'nothing' },
  sum: { preview: '∑', typst: 'sum' },
  prod: { preview: '∏', typst: 'product' },
  int: { preview: '∫', typst: 'integral' },
  lim: { preview: 'lim', typst: 'lim' },
  sin: { preview: 'sin', typst: 'sin' },
  cos: { preview: 'cos', typst: 'cos' },
  tan: { preview: 'tan', typst: 'tan' },
  log: { preview: 'log', typst: 'log' },
  ln: { preview: 'ln', typst: 'ln' },
  left: { preview: '', typst: '' },
  right: { preview: '', typst: '' },
};

export const SUPERSCRIPTS: Record<string, string> = {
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
  n: 'ⁿ',
  i: 'ⁱ',
  x: 'ˣ',
};
export const SUBSCRIPTS: Record<string, string> = {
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
  i: 'ᵢ',
  n: 'ₙ',
  x: 'ₓ',
};

/** Read a `{…}` group (or single token) starting at `index`. */
export function readGroup(source: string, index: number): { text: string; next: number } {
  let i = index;
  while (source[i] === ' ') i += 1;
  if (source[i] !== '{') {
    return { text: source[i] ?? '', next: Math.min(i + 1, source.length) };
  }
  let depth = 0;
  const start = i + 1;
  for (; i < source.length; i += 1) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) return { text: source.slice(start, i), next: i + 1 };
    }
  }
  return { text: source.slice(start), next: source.length };
}

export function convertMath(source: string, mode: 'preview' | 'typst'): string {
  let out = '';
  let i = 0;
  while (i < source.length) {
    const char = source[i] ?? '';
    if (char === '\\') {
      const match = /^\\([A-Za-z]+)/.exec(source.slice(i));
      if (!match?.[1]) {
        i += 1;
        continue;
      }
      const command = match[1];
      i += match[0].length;
      if (command === 'frac' || command === 'binom') {
        const numerator = readGroup(source, i);
        const denominator = readGroup(source, numerator.next);
        i = denominator.next;
        const top = convertMath(numerator.text, mode);
        const bottom = convertMath(denominator.text, mode);
        out +=
          mode === 'preview'
            ? command === 'binom'
              ? `(${top} choose ${bottom})`
              : `(${top})/(${bottom})`
            : command === 'binom'
              ? `binom(${top}, ${bottom})`
              : `frac(${top}, ${bottom})`;
        continue;
      }
      if (command === 'sqrt') {
        let degree = '';
        if (source[i] === '[') {
          const close = source.indexOf(']', i);
          if (close > i) {
            degree = convertMath(source.slice(i + 1, close), mode);
            i = close + 1;
          }
        }
        const radicand = readGroup(source, i);
        i = radicand.next;
        const inner = convertMath(radicand.text, mode);
        out +=
          mode === 'preview'
            ? degree
              ? `${degree}√(${inner})`
              : `√(${inner})`
            : degree
              ? `root(${degree}, ${inner})`
              : `sqrt(${inner})`;
        continue;
      }
      const known = MATH_COMMANDS[command];
      const rendered = known ? known[mode] : command;
      // Typst math identifiers need separation from a preceding letter
      // (`i pi`, not `ipi`).
      if (mode === 'typst' && /[A-Za-z0-9]$/.test(out) && /^[A-Za-z]/.test(rendered)) out += ' ';
      out += rendered;
      if (mode === 'typst' && known?.typst && source[i] !== '^' && source[i] !== '_') out += ' ';
      continue;
    }
    if (char === '^' || char === '_') {
      const group = readGroup(source, i + 1);
      i = group.next;
      const inner = convertMath(group.text, mode);
      if (mode === 'typst') {
        out += group.text.length > 1 ? `${char}(${inner})` : `${char}${inner}`;
      } else {
        const map = char === '^' ? SUPERSCRIPTS : SUBSCRIPTS;
        out += [...inner].every((ch) => map[ch])
          ? [...inner].map((ch) => map[ch]).join('')
          : `${char}(${inner})`;
      }
      continue;
    }
    if (char === '{') {
      const group = readGroup(source, i);
      i = group.next;
      const inner = convertMath(group.text, mode);
      out += mode === 'typst' ? `(${inner})` : inner;
      continue;
    }
    if (char === '}') {
      i += 1;
      continue;
    }
    if (mode === 'typst' && (char === '#' || char === '$' || char === '@')) {
      i += 1;
      continue;
    }
    // Typst math reads a letter run as one identifier (`ac` is an
    // unknown variable); separate consecutive plain letters.
    if (mode === 'typst' && /[A-Za-z]/.test(char) && /[A-Za-z]$/.test(out)) out += ' ';
    out += char;
    i += 1;
  }
  return mode === 'typst' ? out.replace(/\s+/g, ' ').trim() : out;
}

export function equationPreview(source: string): string {
  return convertMath(source, 'preview');
}

export function equationTypst(source: string): string {
  return convertMath(source, 'typst');
}

/* ------------------------------------------------------------------ */
/* Ink equation recognition ($1-style template matching)               */
/* ------------------------------------------------------------------ */

export interface InkPoint {
  x: number;
  y: number;
}

export type InkStroke = InkPoint[];

export type TemplateStroke = Array<[number, number]>;

export const arc = (cx: number, cy: number, rx: number, ry: number, from: number, to: number) => {
  const points: Array<[number, number]> = [];
  for (let step = 0; step <= 12; step += 1) {
    const angle = from + ((to - from) * step) / 12;
    points.push([cx + rx * Math.cos(angle), cy + ry * Math.sin(angle)]);
  }
  return points;
};

export const INK_TEMPLATES: Array<{ symbol: string; strokes: TemplateStroke[] }> = [
  {
    symbol: '+',
    strokes: [
      [
        [0.5, 0],
        [0.5, 1],
      ],
      [
        [0, 0.5],
        [1, 0.5],
      ],
    ],
  },
  {
    symbol: '−',
    strokes: [
      [
        [0, 0.5],
        [1, 0.5],
      ],
    ],
  },
  {
    symbol: '=',
    strokes: [
      [
        [0, 0.3],
        [1, 0.3],
      ],
      [
        [0, 0.7],
        [1, 0.7],
      ],
    ],
  },
  {
    symbol: '×',
    strokes: [
      [
        [0, 0],
        [1, 1],
      ],
      [
        [1, 0],
        [0, 1],
      ],
    ],
  },
  {
    symbol: '÷',
    strokes: [
      [
        [0, 0.5],
        [1, 0.5],
      ],
      [
        [0.48, 0.18],
        [0.52, 0.22],
      ],
      [
        [0.48, 0.78],
        [0.52, 0.82],
      ],
    ],
  },
  {
    symbol: '√',
    strokes: [
      [
        [0, 0.55],
        [0.25, 0.55],
        [0.45, 1],
        [0.7, 0],
        [1, 0],
      ],
    ],
  },
  {
    symbol: 'π',
    strokes: [
      [
        [0.1, 0.2],
        [0.9, 0.2],
      ],
      [
        [0.3, 0.2],
        [0.3, 1],
      ],
      [
        [0.7, 0.2],
        [0.7, 1],
      ],
    ],
  },
  {
    symbol: '∞',
    strokes: [
      Array.from({ length: 25 }, (_, step) => {
        const t = (step / 24) * Math.PI * 2;
        return [0.5 + 0.45 * Math.sin(t), 0.5 + 0.3 * Math.sin(t) * Math.cos(t)] as [
          number,
          number,
        ];
      }),
    ],
  },
  {
    symbol: '∑',
    strokes: [
      [
        [0.85, 0.05],
        [0.2, 0.05],
        [0.55, 0.5],
        [0.2, 0.95],
        [0.85, 0.95],
      ],
    ],
  },
  {
    symbol: '∫',
    strokes: [
      [
        [0.65, 0.05],
        [0.45, 0.1],
        [0.5, 0.35],
        [0.45, 0.65],
        [0.5, 0.9],
        [0.35, 0.95],
      ],
    ],
  },
  { symbol: '(', strokes: [arc(0.65, 0.5, 0.35, 0.5, -Math.PI / 2.4, Math.PI / 2.4).reverse()] },
  { symbol: ')', strokes: [arc(0.35, 0.5, 0.35, 0.5, -Math.PI / 2.4, Math.PI / 2.4)] },
  {
    symbol: 'α',
    strokes: [
      arc(0.4, 0.6, 0.3, 0.35, 0.6, Math.PI * 2.2),
      [
        [0.68, 0.3],
        [0.85, 0.95],
      ],
    ],
  },
  {
    symbol: 'β',
    strokes: [
      [
        [0.3, 0],
        [0.3, 1],
      ],
      arc(0.3, 0.25, 0.3, 0.25, -Math.PI / 2, Math.PI / 2),
      arc(0.3, 0.72, 0.35, 0.28, -Math.PI / 2, Math.PI / 2),
    ],
  },
  { symbol: '0', strokes: [arc(0.5, 0.5, 0.35, 0.5, 0, Math.PI * 2)] },
  {
    symbol: '1',
    strokes: [
      [
        [0.35, 0.25],
        [0.55, 0],
        [0.55, 1],
      ],
    ],
  },
  {
    symbol: '2',
    strokes: [[...arc(0.5, 0.3, 0.32, 0.3, Math.PI, Math.PI * 2.15), [0.18, 0.95], [0.85, 0.95]]],
  },
  {
    symbol: '3',
    strokes: [
      arc(0.45, 0.25, 0.3, 0.25, -Math.PI / 2, Math.PI / 1.6),
      arc(0.45, 0.72, 0.32, 0.28, -Math.PI / 1.8, Math.PI / 2),
    ],
  },
  {
    symbol: '4',
    strokes: [
      [
        [0.65, 1],
        [0.65, 0],
        [0.1, 0.65],
        [0.9, 0.65],
      ],
    ],
  },
  {
    symbol: '5',
    strokes: [
      [
        [0.8, 0.05],
        [0.25, 0.05],
        [0.25, 0.45],
        ...arc(0.45, 0.7, 0.32, 0.3, -Math.PI / 2.2, Math.PI / 1.4),
      ],
    ],
  },
  {
    symbol: '7',
    strokes: [
      [
        [0.1, 0.05],
        [0.9, 0.05],
        [0.4, 1],
      ],
    ],
  },
  {
    symbol: '8',
    strokes: [
      arc(0.5, 0.27, 0.26, 0.27, 0, Math.PI * 2),
      arc(0.5, 0.72, 0.32, 0.28, 0, Math.PI * 2),
    ],
  },
  {
    symbol: 'x',
    strokes: [
      [
        [0.1, 0.1],
        [0.9, 0.9],
      ],
      [
        [0.9, 0.1],
        [0.1, 0.9],
      ],
    ],
  },
  {
    symbol: '/',
    strokes: [
      [
        [0.8, 0],
        [0.2, 1],
      ],
    ],
  },
  {
    symbol: '<',
    strokes: [
      [
        [0.85, 0.1],
        [0.15, 0.5],
        [0.85, 0.9],
      ],
    ],
  },
  {
    symbol: '>',
    strokes: [
      [
        [0.15, 0.1],
        [0.85, 0.5],
        [0.15, 0.9],
      ],
    ],
  },
];

export const INK_SAMPLES = 64;

export function resampleStrokes(strokes: InkStroke[]): InkPoint[] {
  const segments: Array<{ from: InkPoint; to: InkPoint; length: number }> = [];
  let total = 0;
  for (const stroke of strokes) {
    for (let i = 1; i < stroke.length; i += 1) {
      const from = stroke[i - 1] as InkPoint;
      const to = stroke[i] as InkPoint;
      const length = Math.hypot(to.x - from.x, to.y - from.y);
      if (length > 0) {
        segments.push({ from, to, length });
        total += length;
      }
    }
  }
  if (total === 0) return [];
  const step = total / (INK_SAMPLES - 1);
  const points: InkPoint[] = [];
  let carry = 0;
  for (const segment of segments) {
    let travelled = carry;
    while (travelled < segment.length && points.length < INK_SAMPLES) {
      const ratio = travelled / segment.length;
      points.push({
        x: segment.from.x + (segment.to.x - segment.from.x) * ratio,
        y: segment.from.y + (segment.to.y - segment.from.y) * ratio,
      });
      travelled += step;
    }
    carry = travelled - segment.length;
  }
  const lastStroke = strokes[strokes.length - 1];
  const last = lastStroke?.[lastStroke.length - 1];
  while (points.length < INK_SAMPLES && last) points.push({ ...last });
  return points.slice(0, INK_SAMPLES);
}

export function normalizeInk(points: InkPoint[]): InkPoint[] {
  if (!points.length) return points;
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const width = Math.max(...xs) - Math.min(...xs);
  const height = Math.max(...ys) - Math.min(...ys);
  const scale = Math.max(width, height) || 1;
  const cx = points.reduce((sum, point) => sum + point.x, 0) / points.length;
  const cy = points.reduce((sum, point) => sum + point.y, 0) / points.length;
  return points.map((point) => ({ x: (point.x - cx) / scale, y: (point.y - cy) / scale }));
}

export const templateClouds = INK_TEMPLATES.map((template) => ({
  symbol: template.symbol,
  points: normalizeInk(
    resampleStrokes(template.strokes.map((stroke) => stroke.map(([x, y]) => ({ x, y })))),
  ),
}));

export interface InkCandidate {
  symbol: string;
  /** 0–1, higher is a closer match. */
  score: number;
}

export function recognizeInkEquation(strokes: InkStroke[]): InkCandidate[] {
  const clean = (Array.isArray(strokes) ? strokes : [])
    .filter((stroke) => Array.isArray(stroke))
    .map((stroke) =>
      stroke
        .filter((point) => point && Number.isFinite(point.x) && Number.isFinite(point.y))
        .slice(0, 2000),
    )
    .filter((stroke) => stroke.length > 0)
    .slice(0, 16);
  const points = normalizeInk(resampleStrokes(clean));
  if (!points.length) return [];
  return templateClouds
    .map((template) => {
      let distance = 0;
      for (let i = 0; i < INK_SAMPLES; i += 1) {
        const a = points[i] as InkPoint;
        const b = template.points[i] as InkPoint;
        distance += Math.hypot(a.x - b.x, a.y - b.y);
      }
      distance /= INK_SAMPLES;
      return { symbol: template.symbol, score: Math.max(0, 1 - distance / 0.45) };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
}
