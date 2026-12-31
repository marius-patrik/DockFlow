/** Equation structures and math symbol galleries
 * (see equations.ts for the equations engine). */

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
