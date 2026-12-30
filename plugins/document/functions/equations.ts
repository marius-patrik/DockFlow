export { EQUATION_STRUCTURES, MATH_SYMBOL_GALLERIES } from './equations-galleries';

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

export type EquationFormat = 'professional' | 'linear';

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

export interface EquationNumberingOptions {
  position: 'left' | 'right' | 'none';
  chapterBased: boolean;
  chapter: number;
  startAt: number;
}

export const GLYPH_TO_COMMAND: Record<string, string> = Object.fromEntries(
  Object.entries(MATH_AUTOCORRECT)
    .filter(([key]) => key.startsWith('\\'))
    .map(([key, glyph]) => [glyph, key]),
);

export const EQUATION_CONTEXTS = [
  'body',
  'table',
  'text-box',
  'header',
  'footer',
  'footnote',
] as const;

export type EquationContext = (typeof EQUATION_CONTEXTS)[number];

export const KNOWN_COMMANDS = new Set([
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
export { applyMathAutoCorrect } from './apply-math-auto-correct';
export { convertEquationFormat } from './convert-equation-format';
export { equationNumberLabel } from './equation-number-label';
export { equationToNormalText } from './equation-to-normal-text';
export { normalizeEquationGallery } from './normalize-equation-gallery';
export { saveEquationToGallery } from './save-equation-to-gallery';
