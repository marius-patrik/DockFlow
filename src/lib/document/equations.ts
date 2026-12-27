import { EQUATION_GALLERY, type EquationPreset, equationPreview } from './symbols';

/**
 * Equations engine (Word parity §16): structures, symbol galleries,
 * Math AutoCorrect, professional/linear formats, options, numbering,
 * user gallery, normal-text conversion, OMML/MathML interchange,
 * LaTeX input, insertion contexts and chemical/physics notation.
 * Pure and server-usable; contract docs/plans/document-equations.md.
 */

export type EquationStructureKind =
  | 'fraction'
  | 'script'
  | 'radical'
  | 'integral'
  | 'large-operator'
  | 'bracket'
  | 'function'
  | 'accent'
  | 'limit-log'
  | 'operator'
  | 'matrix';

export interface EquationStructure {
  id: string;
  kind: EquationStructureKind;
  label: string;
  template: string;
}

const structure = (
  kind: EquationStructureKind,
  id: string,
  label: string,
  template: string,
): EquationStructure => ({ id, kind, label, template });

export const EQUATION_STRUCTURES: EquationStructure[] = [
  structure('fraction', 'fraction-stacked', 'Stacked fraction', '\\frac{□}{□}'),
  structure('fraction', 'fraction-skewed', 'Skewed fraction', '□/□'),
  structure('fraction', 'fraction-linear', 'Linear fraction', '□/□'),
  structure('fraction', 'fraction-small', 'Small fraction', '\\sfrac{□}{□}'),
  structure('script', 'superscript', 'Superscript', '□^{□}'),
  structure('script', 'subscript', 'Subscript', '□_{□}'),
  structure('script', 'sub-superscript', 'Sub-superscript', '□_{□}^{□}'),
  structure('script', 'prescript', 'Left sub-superscript', '{}_{□}^{□}□'),
  structure('radical', 'sqrt', 'Square root', '\\sqrt{□}'),
  structure('radical', 'nth-root', 'Nth root', '\\sqrt[□]{□}'),
  structure('integral', 'integral', 'Integral', '\\int □ dx'),
  structure('integral', 'integral-definite', 'Definite integral', '\\int_{□}^{□} □ dx'),
  structure('integral', 'integral-contour', 'Contour integral', '\\oint □'),
  structure('integral', 'integral-double', 'Double integral', '\\iint □'),
  structure('large-operator', 'sum', 'Summation', '\\sum_{□}^{□} □'),
  structure('large-operator', 'product', 'Product', '\\prod_{□}^{□} □'),
  structure('large-operator', 'union', 'Union', '\\bigcup_{□}^{□} □'),
  structure('large-operator', 'intersection', 'Intersection', '\\bigcap_{□}^{□} □'),
  structure('bracket', 'parentheses', 'Parentheses', '(□)'),
  structure('bracket', 'square-brackets', 'Square brackets', '[□]'),
  structure('bracket', 'braces', 'Braces', '\\{□\\}'),
  structure('bracket', 'angle-brackets', 'Angle brackets', '\\langle □ \\rangle'),
  structure('bracket', 'absolute', 'Absolute value', '|□|'),
  structure('bracket', 'floor', 'Floor', '\\lfloor □ \\rfloor'),
  structure('bracket', 'ceil', 'Ceiling', '\\lceil □ \\rceil'),
  structure('function', 'sin', 'Sine', '\\sin(□)'),
  structure('function', 'cos', 'Cosine', '\\cos(□)'),
  structure('function', 'tan', 'Tangent', '\\tan(□)'),
  structure('function', 'log', 'Logarithm', '\\log_{□}(□)'),
  structure('function', 'ln', 'Natural log', '\\ln(□)'),
  structure('accent', 'hat', 'Hat', '\\hat{□}'),
  structure('accent', 'bar', 'Bar', '\\bar{□}'),
  structure('accent', 'dot', 'Dot', '\\dot{□}'),
  structure('accent', 'tilde', 'Tilde', '\\tilde{□}'),
  structure('accent', 'vector', 'Vector arrow', '\\vec{□}'),
  structure('limit-log', 'limit', 'Limit', '\\lim_{□ \\to □} □'),
  structure('limit-log', 'log-base', 'Log with base', '\\log_{□} □'),
  structure('limit-log', 'min', 'Minimum', '\\min_{□} □'),
  structure('limit-log', 'max', 'Maximum', '\\max_{□} □'),
  structure('operator', 'plus-minus', 'Plus-minus', '□ \\pm □'),
  structure('operator', 'times', 'Times', '□ \\times □'),
  structure('operator', 'divide', 'Divide', '□ \\div □'),
  structure('operator', 'equals', 'Equals', '□ = □'),
  structure('operator', 'approx', 'Approximately', '□ \\approx □'),
  structure('matrix', 'matrix-2x2', 'Matrix 2×2', '\\begin{matrix} □ & □ \\\\ □ & □ \\end{matrix}'),
  structure(
    'matrix',
    'matrix-3x3',
    'Matrix 3×3',
    '\\begin{matrix} □ & □ & □ \\\\ □ & □ & □ \\\\ □ & □ & □ \\end{matrix}',
  ),
  structure('matrix', 'cases', 'Cases', '\\begin{cases} □ & □ \\\\ □ & □ \\end{cases}'),
  structure(
    'matrix',
    'column-vector',
    'Column vector',
    '\\begin{matrix} □ \\\\ □ \\\\ □ \\end{matrix}',
  ),
];

export interface MathSymbol {
  char: string;
  name: string;
  command: string;
}
export interface MathSymbolGallery {
  id: string;
  label: string;
  symbols: MathSymbol[];
}
const sym = (char: string, name: string, command: string): MathSymbol => ({ char, name, command });

export const MATH_SYMBOL_GALLERIES: MathSymbolGallery[] = [
  {
    id: 'basic-math',
    label: 'Basic math',
    symbols: [
      sym('±', 'Plus-minus', '\\pm'),
      sym('∞', 'Infinity', '\\infty'),
      sym('≠', 'Not equal', '\\neq'),
      sym('≤', 'Less or equal', '\\leq'),
      sym('≥', 'Greater or equal', '\\geq'),
      sym('×', 'Times', '\\times'),
      sym('÷', 'Divide', '\\div'),
      sym('√', 'Square root', '\\sqrt'),
      sym('∑', 'Summation', '\\sum'),
      sym('∏', 'Product', '\\prod'),
      sym('∫', 'Integral', '\\int'),
      sym('∂', 'Partial', '\\partial'),
      sym('∇', 'Nabla', '\\nabla'),
      sym('∈', 'Element of', '\\in'),
      sym('∉', 'Not element', '\\notin'),
      sym('⊂', 'Subset', '\\subset'),
      sym('∪', 'Union', '\\cup'),
      sym('∩', 'Intersection', '\\cap'),
      sym('∅', 'Empty set', '\\emptyset'),
      sym('∀', 'For all', '\\forall'),
      sym('∃', 'Exists', '\\exists'),
    ],
  },
  {
    id: 'greek',
    label: 'Greek letters',
    symbols: [
      ...'αβγδεζηθικλμνξπρστυφχψω'
        .split('')
        .map((c, i) =>
          sym(
            c,
            [
              'alpha',
              'beta',
              'gamma',
              'delta',
              'epsilon',
              'zeta',
              'eta',
              'theta',
              'iota',
              'kappa',
              'lambda',
              'mu',
              'nu',
              'xi',
              'pi',
              'rho',
              'sigma',
              'tau',
              'upsilon',
              'phi',
              'chi',
              'psi',
              'omega',
            ][i] ?? c,
            `\\${['alpha', 'beta', 'gamma', 'delta', 'epsilon', 'zeta', 'eta', 'theta', 'iota', 'kappa', 'lambda', 'mu', 'nu', 'xi', 'pi', 'rho', 'sigma', 'tau', 'upsilon', 'phi', 'chi', 'psi', 'omega'][i]}`,
          ),
        ),
      sym('Γ', 'Gamma', '\\Gamma'),
      sym('Δ', 'Delta', '\\Delta'),
      sym('Θ', 'Theta', '\\Theta'),
      sym('Λ', 'Lambda', '\\Lambda'),
      sym('Ξ', 'Xi', '\\Xi'),
      sym('Π', 'Pi', '\\Pi'),
      sym('Σ', 'Sigma', '\\Sigma'),
      sym('Φ', 'Phi', '\\Phi'),
      sym('Ψ', 'Psi', '\\Psi'),
      sym('Ω', 'Omega', '\\Omega'),
    ],
  },
  {
    id: 'letters',
    label: 'Letter-like symbols',
    symbols: [
      sym('ℝ', 'Real numbers', '\\mathbb{R}'),
      sym('ℤ', 'Integers', '\\mathbb{Z}'),
      sym('ℚ', 'Rationals', '\\mathbb{Q}'),
      sym('ℕ', 'Naturals', '\\mathbb{N}'),
      sym('ℂ', 'Complex', '\\mathbb{C}'),
      sym('ℏ', 'Reduced Planck', '\\hbar'),
      sym('ℓ', 'Script l', '\\ell'),
      sym('ℵ', 'Aleph', '\\aleph'),
      sym('ℜ', 'Real part', '\\Re'),
      sym('ℑ', 'Imaginary part', '\\Im'),
    ],
  },
  {
    id: 'operators',
    label: 'Operators',
    symbols: [
      sym('⊕', 'Direct sum', '\\oplus'),
      sym('⊗', 'Tensor product', '\\otimes'),
      sym('∘', 'Composition', '\\circ'),
      sym('·', 'Dot', '\\cdot'),
      sym('⋯', 'Midline ellipsis', '\\cdots'),
      sym('…', 'Ellipsis', '\\dots'),
      sym('∝', 'Proportional', '\\propto'),
      sym('≅', 'Congruent', '\\cong'),
      sym('≡', 'Identical', '\\equiv'),
      sym('⊥', 'Perpendicular', '\\perp'),
      sym('∥', 'Parallel', '\\parallel'),
      sym('∠', 'Angle', '\\angle'),
    ],
  },
  {
    id: 'arrows',
    label: 'Arrows',
    symbols: [
      sym('→', 'Right arrow', '\\to'),
      sym('←', 'Left arrow', '\\leftarrow'),
      sym('↔', 'Left-right arrow', '\\leftrightarrow'),
      sym('⇒', 'Implies', '\\Rightarrow'),
      sym('⇔', 'If and only if', '\\Leftrightarrow'),
      sym('↦', 'Maps to', '\\mapsto'),
      sym('↑', 'Up arrow', '\\uparrow'),
      sym('↓', 'Down arrow', '\\downarrow'),
      sym('⇌', 'Equilibrium', '\\rightleftharpoons'),
    ],
  },
  {
    id: 'negated-relations',
    label: 'Negated relations',
    symbols: [
      sym('≠', 'Not equal', '\\neq'),
      sym('≢', 'Not identical', '\\not\\equiv'),
      sym('∉', 'Not element', '\\notin'),
      sym('⊄', 'Not subset', '\\not\\subset'),
      sym('≮', 'Not less', '\\nless'),
      sym('≯', 'Not greater', '\\ngtr'),
      sym('≰', 'Not less or equal', '\\nleq'),
      sym('≱', 'Not greater or equal', '\\ngeq'),
    ],
  },
  {
    id: 'scripts',
    label: 'Scripts',
    symbols: [
      ...'⁰¹²³⁴⁵⁶⁷⁸⁹'.split('').map((c, i) => sym(c, `Superscript ${i}`, `^{${i}}`)),
      ...'₀₁₂₃₄₅₆₇₈₉'.split('').map((c, i) => sym(c, `Subscript ${i}`, `_{${i}}`)),
    ],
  },
  {
    id: 'geometry',
    label: 'Geometry',
    symbols: [
      sym('∠', 'Angle', '\\angle'),
      sym('∡', 'Measured angle', '\\measuredangle'),
      sym('△', 'Triangle', '\\triangle'),
      sym('□', 'Square', '\\square'),
      sym('○', 'Circle', '\\circ'),
      sym('⊥', 'Perpendicular', '\\perp'),
      sym('∥', 'Parallel', '\\parallel'),
      sym('≅', 'Congruent', '\\cong'),
      sym('∼', 'Similar', '\\sim'),
      sym('°', 'Degree', '^\\circ'),
    ],
  },
];

/* Math AutoCorrect ---------------------------------------------------- */

export interface MathAutoCorrectOptions {
  enabled: boolean;
  replacements: Record<string, string>;
}

export const MATH_AUTOCORRECT: Record<string, string> = {
  '\\alpha': 'α',
  '\\beta': 'β',
  '\\gamma': 'γ',
  '\\delta': 'δ',
  '\\epsilon': 'ε',
  '\\theta': 'θ',
  '\\lambda': 'λ',
  '\\mu': 'μ',
  '\\pi': 'π',
  '\\sigma': 'σ',
  '\\tau': 'τ',
  '\\phi': 'φ',
  '\\omega': 'ω',
  '\\Delta': 'Δ',
  '\\Sigma': 'Σ',
  '\\Omega': 'Ω',
  '\\infty': '∞',
  '\\pm': '±',
  '\\times': '×',
  '\\div': '÷',
  '\\leq': '≤',
  '\\geq': '≥',
  '\\neq': '≠',
  '\\approx': '≈',
  '\\sum': '∑',
  '\\prod': '∏',
  '\\int': '∫',
  '\\sqrt': '√',
  '\\partial': '∂',
  '\\nabla': '∇',
  '\\in': '∈',
  '\\subset': '⊂',
  '\\cup': '∪',
  '\\cap': '∩',
  '\\forall': '∀',
  '\\exists': '∃',
  '\\emptyset': '∅',
  '\\to': '→',
  '\\Rightarrow': '⇒',
  '->': '→',
  '<=': '≤',
  '>=': '≥',
  '!=': '≠',
  '+-': '±',
  '...': '…',
};

export function normalizeMathAutoCorrectOptions(value: unknown): MathAutoCorrectOptions {
  const raw = (value ?? {}) as Partial<MathAutoCorrectOptions>;
  const replacements: Record<string, string> = {};
  if (raw.replacements && typeof raw.replacements === 'object') {
    for (const [key, entry] of Object.entries(raw.replacements).slice(0, 200)) {
      if (key.length <= 32 && typeof entry === 'string' && entry.length <= 32) {
        replacements[key] = entry;
      }
    }
  }
  return { enabled: raw.enabled !== false, replacements };
}

export function applyMathAutoCorrect(source: string, options?: unknown): string {
  const normalized = normalizeMathAutoCorrectOptions(options);
  if (!normalized.enabled) return source;
  const table = { ...MATH_AUTOCORRECT, ...normalized.replacements };
  // \frac keeps its structure (Word expands it to a fraction box);
  // every other known command becomes its glyph.
  let out = source.replace(/\\[A-Za-z]+/g, (command) =>
    command === '\\frac' ? command : (table[command] ?? command),
  );
  // \sqrt{…} stays structural too when it has an argument.
  out = out.replace(/√(?=\{)/g, '\\sqrt');
  for (const key of ['->', '<=', '>=', '!=', '+-', '...']) {
    if (table[key]) out = out.split(key).join(table[key]);
  }
  return out;
}

/* Formats, options, numbering ---------------------------------------- */

export type EquationFormat = 'professional' | 'linear';
export function equationLinear(source: string): string {
  return latexToEquation(source).replace(/\s+/g, ' ').trim();
}
export function equationProfessional(source: string): string {
  return equationPreview(equationLinear(source));
}
export function convertEquationFormat(source: string, format: EquationFormat): string {
  return format === 'linear' ? equationLinear(source) : equationProfessional(source);
}

export interface EquationOptions {
  justification: 'left' | 'center' | 'right' | 'centered-group';
  lineBreaking: 'allow' | 'before-operator' | 'after-operator' | 'never';
  operatorSpacing: 'tight' | 'normal' | 'wide';
}
export const DEFAULT_EQUATION_OPTIONS: EquationOptions = {
  justification: 'center',
  lineBreaking: 'before-operator',
  operatorSpacing: 'normal',
};
export function normalizeEquationOptions(value: unknown): EquationOptions {
  const raw = (value ?? {}) as Partial<EquationOptions>;
  const pick = <T extends string>(entry: unknown, allowed: T[], fallback: T): T =>
    allowed.includes(entry as T) ? (entry as T) : fallback;
  return {
    justification: pick(raw.justification, ['left', 'center', 'right', 'centered-group'], 'center'),
    lineBreaking: pick(
      raw.lineBreaking,
      ['allow', 'before-operator', 'after-operator', 'never'],
      'before-operator',
    ),
    operatorSpacing: pick(raw.operatorSpacing, ['tight', 'normal', 'wide'], 'normal'),
  };
}
export function applyOperatorSpacing(
  source: string,
  spacing: EquationOptions['operatorSpacing'],
): string {
  const pad = spacing === 'tight' ? '' : spacing === 'wide' ? '  ' : ' ';
  return source
    .replace(/\s*([=+\-<>])\s*/g, `${pad}$1${pad}`)
    .replace(/[ ]{3,}/g, '  ')
    .trim();
}

export interface EquationNumberingOptions {
  position: 'left' | 'right' | 'none';
  chapterBased: boolean;
  chapter: number;
  startAt: number;
}
export function normalizeEquationNumbering(value: unknown): EquationNumberingOptions {
  const raw = (value ?? {}) as Partial<EquationNumberingOptions>;
  return {
    position: raw.position === 'left' || raw.position === 'none' ? raw.position : 'right',
    chapterBased: raw.chapterBased === true,
    chapter: Math.max(1, Math.min(999, Math.trunc(Number(raw.chapter) || 1))),
    startAt: Math.max(1, Math.min(9999, Math.trunc(Number(raw.startAt) || 1))),
  };
}
/** SEQ Equation semantics: chapter prefix resets the sequence. */
export function equationNumberLabel(index: number, options?: unknown): string {
  const numbering = normalizeEquationNumbering(options);
  if (numbering.position === 'none') return '';
  const sequence = numbering.startAt + Math.max(0, Math.trunc(index));
  return numbering.chapterBased ? `(${numbering.chapter}.${sequence})` : `(${sequence})`;
}
export function numberEquations(
  sources: string[],
  options?: unknown,
): Array<{ source: string; label: string; position: EquationNumberingOptions['position'] }> {
  const numbering = normalizeEquationNumbering(options);
  return sources.slice(0, 1000).map((source, index) => ({
    source,
    label: equationNumberLabel(index, numbering),
    position: numbering.position,
  }));
}

/* User gallery -------------------------------------------------------- */

export function normalizeEquationGallery(value: unknown): EquationPreset[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const gallery: EquationPreset[] = [];
  for (const entry of value) {
    const raw = (entry ?? {}) as Partial<EquationPreset>;
    const source = typeof raw.source === 'string' ? raw.source.slice(0, 500).trim() : '';
    if (!source || seen.has(source)) continue;
    seen.add(source);
    gallery.push({
      id: typeof raw.id === 'string' && raw.id ? raw.id.slice(0, 64) : `user-${gallery.length + 1}`,
      label:
        typeof raw.label === 'string' && raw.label
          ? raw.label.slice(0, 80)
          : equationPreview(source),
      source,
    });
    if (gallery.length >= 100) break;
  }
  return gallery;
}
export function saveEquationToGallery(
  gallery: unknown,
  label: string,
  source: string,
): EquationPreset[] {
  const current = normalizeEquationGallery(gallery);
  const trimmed = source.trim().slice(0, 500);
  if (!trimmed || current.some((entry) => entry.source === trimmed)) return current;
  return normalizeEquationGallery([
    ...current,
    {
      id: `user-${current.length + 1}-${trimmed.length}`,
      label: label.trim() || equationPreview(trimmed),
      source: trimmed,
    },
  ]);
}
export function removeEquationFromGallery(gallery: unknown, id: string): EquationPreset[] {
  return normalizeEquationGallery(gallery).filter((entry) => entry.id !== id);
}
export function equationGalleryWithUser(userGallery: unknown): EquationPreset[] {
  return [...EQUATION_GALLERY, ...normalizeEquationGallery(userGallery)];
}

/* Normal text --------------------------------------------------------- */

const GLYPH_TO_COMMAND: Record<string, string> = Object.fromEntries(
  Object.entries(MATH_AUTOCORRECT)
    .filter(([key]) => key.startsWith('\\'))
    .map(([key, glyph]) => [glyph, key]),
);
export function equationToNormalText(source: string): string {
  return equationProfessional(source);
}
export function normalTextToEquation(text: string): string {
  if (text.includes('\\')) return equationLinear(text);
  return [...text].map((char) => GLYPH_TO_COMMAND[char] ?? char).join('');
}

/* LaTeX input --------------------------------------------------------- */

export function latexToEquation(latex: string): string {
  return latex
    .trim()
    .replace(/^\$\$?|\$\$?$/g, '')
    .replace(/^\\\[|\\\]$/g, '')
    .replace(/\\[dt]frac/g, '\\frac')
    .replace(/\\sfrac/g, '\\frac')
    .replace(/\\left\s*/g, '')
    .replace(/\\right\s*/g, '')
    .replace(/\\(?:,|;|:|!|quad|qquad|displaystyle|limits)\b/g, ' ')
    .replace(/\\text\{([^{}]*)\}/g, '$1')
    .replace(/\\ce\{([^{}]*)\}/g, (_match, inner: string) => expandChemicalNotation(inner))
    .trim();
}

/* OMML / MathML interchange ------------------------------------------ */

const escapeXml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const unescapeXml = (text: string) =>
  text
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');

function readBraceGroup(source: string, index: number): { text: string; next: number } {
  let i = index;
  while (source[i] === ' ') i += 1;
  if (source[i] !== '{') return { text: source[i] ?? '', next: Math.min(i + 1, source.length) };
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

/** Linear source -> OMML body (recursive over frac/sqrt/scripts). */
function ommlBody(source: string): string {
  let out = '';
  let i = 0;
  let run = '';
  const flush = () => {
    if (run) out += `<m:r><m:t>${escapeXml(equationPreview(run))}</m:t></m:r>`;
    run = '';
  };
  while (i < source.length) {
    if (source.startsWith('\\frac', i)) {
      flush();
      const num = readBraceGroup(source, i + 5);
      const den = readBraceGroup(source, num.next);
      out += `<m:f><m:num>${ommlBody(num.text)}</m:num><m:den>${ommlBody(den.text)}</m:den></m:f>`;
      i = den.next;
    } else if (source.startsWith('\\sqrt', i)) {
      flush();
      const body = readBraceGroup(source, i + 5);
      out += `<m:rad><m:deg/><m:e>${ommlBody(body.text)}</m:e></m:rad>`;
      i = body.next;
    } else if (source[i] === '^' || source[i] === '_') {
      const script = readBraceGroup(source, i + 1);
      const base = run.slice(-1);
      run = run.slice(0, -1);
      flush();
      const tag = source[i] === '^' ? 'm:sSup' : 'm:sSub';
      const scriptTag = source[i] === '^' ? 'm:sup' : 'm:sub';
      out += `<${tag}><m:e>${ommlBody(base)}</m:e><${scriptTag}>${ommlBody(script.text)}</${scriptTag}></${tag}>`;
      i = script.next;
    } else {
      run += source[i];
      i += 1;
    }
  }
  flush();
  return out;
}
export function equationToOmml(source: string): string {
  return `<m:oMath xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math">${ommlBody(equationLinear(source))}</m:oMath>`;
}
export function ommlToEquation(xml: string): string {
  let out = xml.slice(0, 100_000);
  // Iteratively collapse innermost structures back to linear source.
  for (let pass = 0; pass < 20; pass += 1) {
    const before = out;
    out = out
      .replace(
        /<m:f>(?:<m:fPr>.*?<\/m:fPr>)?<m:num>(.*?)<\/m:num><m:den>(.*?)<\/m:den><\/m:f>/gs,
        (_m, a, b) => `\\frac{${stripOmmlRuns(a)}}{${stripOmmlRuns(b)}}`,
      )
      .replace(
        /<m:rad>(?:<m:radPr>.*?<\/m:radPr>)?<m:deg\/><m:e>(.*?)<\/m:e><\/m:rad>/gs,
        (_m, a) => `\\sqrt{${stripOmmlRuns(a)}}`,
      )
      .replace(
        /<m:sSup>(?:<m:sSupPr>.*?<\/m:sSupPr>)?<m:e>(.*?)<\/m:e><m:sup>(.*?)<\/m:sup><\/m:sSup>/gs,
        (_m, a, b) => `${stripOmmlRuns(a)}^{${stripOmmlRuns(b)}}`,
      )
      .replace(
        /<m:sSub>(?:<m:sSubPr>.*?<\/m:sSubPr>)?<m:e>(.*?)<\/m:e><m:sub>(.*?)<\/m:sub><\/m:sSub>/gs,
        (_m, a, b) => `${stripOmmlRuns(a)}_{${stripOmmlRuns(b)}}`,
      );
    if (out === before) break;
  }
  return normalTextToEquation(stripOmmlRuns(out)).replace(/\s+/g, ' ').trim();
}
function stripOmmlRuns(xml: string): string {
  return unescapeXml(xml.replace(/<m:t[^>]*>(.*?)<\/m:t>/gs, '$1').replace(/<[^>]+>/g, ''));
}

function mathMlBody(source: string): string {
  let out = '';
  let i = 0;
  let run = '';
  const flush = () => {
    if (run.trim()) out += `<mtext>${escapeXml(equationPreview(run.trim()))}</mtext>`;
    run = '';
  };
  while (i < source.length) {
    if (source.startsWith('\\frac', i)) {
      flush();
      const num = readBraceGroup(source, i + 5);
      const den = readBraceGroup(source, num.next);
      out += `<mfrac><mrow>${mathMlBody(num.text)}</mrow><mrow>${mathMlBody(den.text)}</mrow></mfrac>`;
      i = den.next;
    } else if (source.startsWith('\\sqrt', i)) {
      flush();
      const body = readBraceGroup(source, i + 5);
      out += `<msqrt><mrow>${mathMlBody(body.text)}</mrow></msqrt>`;
      i = body.next;
    } else if (source[i] === '^' || source[i] === '_') {
      const script = readBraceGroup(source, i + 1);
      const base = run.trim().slice(-1);
      run = run.trim().slice(0, -1);
      flush();
      const tag = source[i] === '^' ? 'msup' : 'msub';
      out += `<${tag}><mrow>${mathMlBody(base)}</mrow><mrow>${mathMlBody(script.text)}</mrow></${tag}>`;
      i = script.next;
    } else {
      run += source[i];
      i += 1;
    }
  }
  flush();
  return out;
}
export function equationToMathMl(source: string, display = false): string {
  return `<math xmlns="http://www.w3.org/1998/Math/MathML"${display ? ' display="block"' : ''}><mrow>${mathMlBody(equationLinear(source))}</mrow></math>`;
}
export function mathMlToEquation(xml: string): string {
  let out = xml.slice(0, 100_000);
  for (let pass = 0; pass < 20; pass += 1) {
    const before = out;
    out = out
      .replace(
        /<mfrac><mrow>(.*?)<\/mrow><mrow>(.*?)<\/mrow><\/mfrac>/gs,
        (_m, a, b) => `\\frac{${stripMathMl(a)}}{${stripMathMl(b)}}`,
      )
      .replace(/<msqrt><mrow>(.*?)<\/mrow><\/msqrt>/gs, (_m, a) => `\\sqrt{${stripMathMl(a)}}`)
      .replace(
        /<msup><mrow>(.*?)<\/mrow><mrow>(.*?)<\/mrow><\/msup>/gs,
        (_m, a, b) => `${stripMathMl(a)}^{${stripMathMl(b)}}`,
      )
      .replace(
        /<msub><mrow>(.*?)<\/mrow><mrow>(.*?)<\/mrow><\/msub>/gs,
        (_m, a, b) => `${stripMathMl(a)}_{${stripMathMl(b)}}`,
      );
    if (out === before) break;
  }
  return normalTextToEquation(stripMathMl(out)).replace(/\s+/g, ' ').trim();
}
function stripMathMl(xml: string): string {
  return unescapeXml(xml.replace(/<[^>]+>/g, ''));
}

/* Contexts, validation, notation ------------------------------------- */

export const EQUATION_CONTEXTS = [
  'body',
  'table',
  'text-box',
  'header',
  'footer',
  'footnote',
] as const;
export type EquationContext = (typeof EQUATION_CONTEXTS)[number];
export function equationAllowedIn(context: string): boolean {
  return (EQUATION_CONTEXTS as readonly string[]).includes(context);
}

const KNOWN_COMMANDS = new Set([
  ...Object.keys(MATH_AUTOCORRECT).map((key) => key.slice(1)),
  'frac',
  'sfrac',
  'binom',
  'hat',
  'bar',
  'dot',
  'tilde',
  'vec',
  'lim',
  'sin',
  'cos',
  'tan',
  'log',
  'ln',
  'min',
  'max',
  'langle',
  'rangle',
  'lfloor',
  'rfloor',
  'lceil',
  'rceil',
  'bigcup',
  'bigcap',
  'oint',
  'iint',
  'begin',
  'end',
  'ce',
  'mathbb',
  'hbar',
  'ell',
  'aleph',
  'Re',
  'Im',
  'oplus',
  'otimes',
  'circ',
  'cdot',
  'cdots',
  'dots',
  'propto',
  'cong',
  'equiv',
  'perp',
  'parallel',
  'angle',
  'measuredangle',
  'triangle',
  'square',
  'sim',
  'leftarrow',
  'leftrightarrow',
  'Leftrightarrow',
  'mapsto',
  'uparrow',
  'downarrow',
  'rightleftharpoons',
  'nless',
  'ngtr',
  'nleq',
  'ngeq',
  'not',
  'Gamma',
  'Theta',
  'Lambda',
  'Xi',
  'Pi',
  'Phi',
  'Psi',
  'zeta',
  'eta',
  'iota',
  'kappa',
  'nu',
  'xi',
  'rho',
  'upsilon',
  'chi',
  'psi',
]);

export interface EquationValidation {
  ok: boolean;
  errors: string[];
  unknownCommands: string[];
  context: EquationContext;
}
export function validateEquation(source: string, context: string = 'body'): EquationValidation {
  const errors: string[] = [];
  const trimmed = source.trim();
  if (!trimmed) errors.push('empty');
  if (source.length > 500) errors.push('too-long');
  let depth = 0;
  for (const char of source) {
    if (char === '{') depth += 1;
    else if (char === '}') depth -= 1;
    if (depth < 0) break;
  }
  if (depth !== 0) errors.push('unbalanced-braces');
  if (!equationAllowedIn(context)) errors.push('unknown-context');
  const unknownCommands = [
    ...new Set(
      [...source.matchAll(/\\([A-Za-z]+)/g)]
        .map((match) => match[1] ?? '')
        .filter((c) => c && !KNOWN_COMMANDS.has(c)),
    ),
  ];
  return {
    ok: errors.length === 0,
    errors,
    unknownCommands,
    context: equationAllowedIn(context) ? (context as EquationContext) : 'body',
  };
}

/** mhchem-flavoured: H2SO4 -> H_{2}SO_{4}, -> arrow, charges kept. */
export function expandChemicalNotation(source: string): string {
  return source
    .replace(/->/g, '\\to')
    .replace(/<=>/g, '\\rightleftharpoons')
    .replace(/([A-Za-z)\]])(\d+)/g, '$1_{$2}')
    .replace(/\^([+-]|\d+[+-])/g, '^{$1}');
}

export interface NotationPreset {
  id: string;
  label: string;
  domain: 'chemical' | 'physics';
  source: string;
}
export const NOTATION_PRESETS: NotationPreset[] = [
  {
    id: 'chem-water',
    label: 'Water formation',
    domain: 'chemical',
    source: '2H_{2} + O_{2} \\to 2H_{2}O',
  },
  { id: 'chem-acid', label: 'Sulfuric acid', domain: 'chemical', source: 'H_{2}SO_{4}' },
  {
    id: 'chem-equilibrium',
    label: 'Equilibrium',
    domain: 'chemical',
    source: 'N_{2} + 3H_{2} \\rightleftharpoons 2NH_{3}',
  },
  {
    id: 'chem-ion',
    label: 'Ion charge',
    domain: 'chemical',
    source: 'Ca^{2+} + CO_{3}^{2-} \\to CaCO_{3}',
  },
  { id: 'phys-vector', label: 'Vector force', domain: 'physics', source: '\\vec{F} = m\\vec{a}' },
  {
    id: 'phys-partial',
    label: 'Partial derivative',
    domain: 'physics',
    source: '\\frac{\\partial f}{\\partial x}',
  },
  {
    id: 'phys-braket',
    label: 'Bra-ket',
    domain: 'physics',
    source: '\\langle \\psi | \\hat{H} | \\psi \\rangle',
  },
  { id: 'phys-energy', label: 'Mass-energy', domain: 'physics', source: 'E = mc^{2}' },
  {
    id: 'phys-schrodinger',
    label: 'Schrödinger',
    domain: 'physics',
    source: 'i\\hbar \\frac{\\partial}{\\partial t} \\psi = \\hat{H}\\psi',
  },
];

export function equationsCatalogue() {
  return {
    structures: EQUATION_STRUCTURES,
    structureKinds: [...new Set(EQUATION_STRUCTURES.map((entry) => entry.kind))],
    symbolGalleries: MATH_SYMBOL_GALLERIES,
    gallery: EQUATION_GALLERY,
    notationPresets: NOTATION_PRESETS,
    contexts: EQUATION_CONTEXTS,
    options: DEFAULT_EQUATION_OPTIONS,
    autoCorrect: MATH_AUTOCORRECT,
  };
}
