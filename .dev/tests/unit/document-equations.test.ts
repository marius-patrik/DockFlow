import { describe, expect, test } from 'bun:test';
import { applyMathAutoCorrect } from '../../../packages/client/src/lib/document/apply-math-auto-correct';
import { applyOperatorSpacing } from '../../../packages/client/src/lib/document/apply-operator-spacing';
import { convertEquationFormat } from '../../../packages/client/src/lib/document/convert-equation-format';
import { equationAllowedIn } from '../../../packages/client/src/lib/document/equation-allowed-in';
import { equationGalleryWithUser } from '../../../packages/client/src/lib/document/equation-gallery-with-user';
import { equationNumberLabel } from '../../../packages/client/src/lib/document/equation-number-label';
import { equationToMathMl } from '../../../packages/client/src/lib/document/equation-to-math-ml';
import { equationToNormalText } from '../../../packages/client/src/lib/document/equation-to-normal-text';
import { equationToOmml } from '../../../packages/client/src/lib/document/equation-to-omml';
import {
  EQUATION_STRUCTURES,
  MATH_SYMBOL_GALLERIES,
  NOTATION_PRESETS,
} from '../../../packages/client/src/lib/document/equations';
import { expandChemicalNotation } from '../../../packages/client/src/lib/document/expand-chemical-notation';
import { latexToEquation } from '../../../packages/client/src/lib/document/latex-to-equation';
import { mathMlToEquation } from '../../../packages/client/src/lib/document/math-ml-to-equation';
import { normalTextToEquation } from '../../../packages/client/src/lib/document/normal-text-to-equation';
import { normalizeEquationOptions } from '../../../packages/client/src/lib/document/normalize-equation-options';
import { numberEquations } from '../../../packages/client/src/lib/document/number-equations';
import { ommlToEquation } from '../../../packages/client/src/lib/document/omml-to-equation';
import { removeEquationFromGallery } from '../../../packages/client/src/lib/document/remove-equation-from-gallery';
import { saveEquationToGallery } from '../../../packages/client/src/lib/document/save-equation-to-gallery';
import { validateEquation } from '../../../packages/client/src/lib/document/validate-equation';

describe('document equations (§16)', () => {
  test('structures cover every Word kind with placeholders', () => {
    const kinds = new Set(EQUATION_STRUCTURES.map((entry) => entry.kind));
    expect(kinds.size).toBe(11);
    for (const entry of EQUATION_STRUCTURES) expect(entry.template).toContain('□');
    expect(EQUATION_STRUCTURES.filter((e) => e.kind === 'fraction').length).toBe(4);
    expect(EQUATION_STRUCTURES.filter((e) => e.kind === 'matrix').map((e) => e.id)).toEqual([
      'matrix-2x2',
      'matrix-3x3',
      'cases',
      'column-vector',
    ]);
  });

  test('symbol galleries cover the eight Word groups', () => {
    expect(MATH_SYMBOL_GALLERIES.map((g) => g.id)).toEqual([
      'basic-math',
      'greek',
      'letters',
      'operators',
      'arrows',
      'negated-relations',
      'scripts',
      'geometry',
    ]);
    expect(MATH_SYMBOL_GALLERIES.map((gallery) => [gallery.id, gallery.symbols.length])).toEqual([
      ['basic-math', 21],
      ['greek', 33],
      ['letters', 10],
      ['operators', 12],
      ['arrows', 9],
      ['negated-relations', 8],
      ['scripts', 20],
      ['geometry', 10],
    ]);
  });

  test('math autocorrect expands commands, keeps frac structure, honours options', () => {
    expect(applyMathAutoCorrect('\\alpha + \\beta -> \\infty')).toBe('α + β → ∞');
    expect(applyMathAutoCorrect('\\frac{a}{b} <= c')).toBe('\\frac{a}{b} ≤ c');
    expect(applyMathAutoCorrect('\\alpha', { enabled: false })).toBe('\\alpha');
    expect(applyMathAutoCorrect('\\alpha', { replacements: { '\\alpha': 'A' } })).toBe('A');
    expect(applyMathAutoCorrect('x +- y ...')).toBe('x ± y …');
  });

  test('professional vs linear toggle', () => {
    expect(convertEquationFormat('\\frac{a}{b}', 'professional')).toBe('(a)/(b)');
    expect(convertEquationFormat('$\\dfrac{a}{b}$', 'linear')).toBe('\\frac{a}{b}');
  });

  test('options junk-repair and operator spacing', () => {
    expect(normalizeEquationOptions({ justification: 'bogus' }).justification).toBe('center');
    expect(normalizeEquationOptions({ justification: 'centered-group' }).justification).toBe(
      'centered-group',
    );
    expect(applyOperatorSpacing('a=b+c', 'normal')).toBe('a = b + c');
    expect(applyOperatorSpacing('a = b', 'tight')).toBe('a=b');
  });

  test('numbering plain, chapter-based SEQ, position none', () => {
    expect(equationNumberLabel(0)).toBe('(1)');
    expect(equationNumberLabel(2, { chapterBased: true, chapter: 3 })).toBe('(3.3)');
    expect(equationNumberLabel(0, { position: 'none' })).toBe('');
    expect(numberEquations(['a', 'b'], { position: 'left' }).map((e) => e.label)).toEqual([
      '(1)',
      '(2)',
    ]);
  });

  test('user gallery save dedupe remove and merge with built-ins', () => {
    let gallery = saveEquationToGallery([], 'Mine', 'x^2');
    gallery = saveEquationToGallery(gallery, 'Dup', 'x^2');
    expect(gallery).toHaveLength(1);
    expect(equationGalleryWithUser(gallery).length).toBeGreaterThan(gallery.length);
    expect(removeEquationFromGallery(gallery, gallery[0]?.id ?? '')).toHaveLength(0);
    expect(saveEquationToGallery('junk', '', '  ')).toHaveLength(0);
  });

  test('normal text conversion both ways', () => {
    expect(equationToNormalText('\\alpha^2')).toContain('α');
    expect(normalTextToEquation('α + β')).toBe('\\alpha + \\beta');
    expect(normalTextToEquation('\\alpha')).toBe('\\alpha');
  });

  test('OMML and MathML round-trip fractions/scripts/roots', () => {
    const source = '\\frac{a}{b} + x^{2}';
    const omml = equationToOmml(source);
    expect(omml).toContain('<m:oMath');
    expect(omml).toContain('<m:f>');
    expect(ommlToEquation(omml)).toContain('\\frac{a}{b}');
    expect(ommlToEquation(omml)).toContain('x^{2}');
    const mathMl = equationToMathMl('\\sqrt{x} + y_{1}', true);
    expect(mathMl).toContain('display="block"');
    expect(mathMlToEquation(mathMl)).toContain('\\sqrt{x}');
    expect(mathMlToEquation(mathMl)).toContain('y_{1}');
    expect(equationToOmml('a < b & c')).toContain('a &lt; b &amp; c');
  });

  test('LaTeX input conversion', () => {
    expect(latexToEquation('\\[\\dfrac{a}{b} \\left( x \\right)\\]')).toBe('\\frac{a}{b} ( x )');
    expect(latexToEquation('$\\text{speed} = \\frac{d}{t}$')).toContain('speed');
  });

  test('contexts and validation', () => {
    for (const context of ['body', 'table', 'text-box', 'header', 'footer', 'footnote']) {
      expect(equationAllowedIn(context)).toBe(true);
      expect(validateEquation('x^2', context).ok).toBe(true);
    }
    expect(validateEquation('').ok).toBe(false);
    expect(validateEquation('\\frac{a}{b').errors).toContain('unbalanced-braces');
    expect(validateEquation('\\bogus{x}').unknownCommands).toEqual(['bogus']);
    expect(validateEquation('x', 'sidebar').ok).toBe(false);
  });

  test('chemical and physics notation', () => {
    expect(expandChemicalNotation('H2SO4')).toBe('H_{2}SO_{4}');
    expect(expandChemicalNotation('2H2 + O2 -> 2H2O')).toContain('\\to');
    expect(NOTATION_PRESETS.some((p) => p.domain === 'chemical')).toBe(true);
    expect(NOTATION_PRESETS.some((p) => p.domain === 'physics')).toBe(true);
    for (const preset of NOTATION_PRESETS)
      expect(validateEquation(preset.source).unknownCommands).toEqual([]);
  });
});
