/**
 * Structured theme-var editors (styling §A/§X,
 * .agents/notes/requirements/styling-structured-editors.md): pure parse/serialise
 * contracts for the value shapes the registry's text/font/shadow
 * variables carry. Every shape keeps a raw-text escape in the editor,
 * so nothing CSS accepts becomes inexpressible.
 */

export type ThemeVarEditorKind =
  | 'color'
  | 'length'
  | 'number'
  | 'shadow'
  | 'font-stack'
  | 'enum'
  | 'easing'
  | 'font-features'
  | 'filter'
  | 'length-expression'
  | 'free-text';

export interface ThemeVarClassification {
  kind: ThemeVarEditorKind;
  /** Keyword options for `enum` vars. */
  options?: string[];
}

export interface ShadowLayer {
  inset: boolean;
  /** Lengths in px; serialised bare `0` for zero, `Npx` otherwise. */
  x: number;
  y: number;
  blur: number;
  spread: number;
  color: string;
}

export type LengthExpression =
  | { kind: 'number-unit'; amount: number; unit: string }
  | { kind: 'var'; name: string; fallback?: string }
  | { kind: 'calc-var-multiplier'; name: string; multiplier: number }
  | { kind: 'keyword'; keyword: string }
  | { kind: 'raw'; raw: string };

export interface EasingCurve {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface FilterValue {
  fn: string;
  amount: number;
  unit: string;
}
