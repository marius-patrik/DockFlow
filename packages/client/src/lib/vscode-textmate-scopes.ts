/**
 * VS Code TextMate token-colour resolution (parity §17, PLAN row
 * 50): given a theme's `tokenColors` rules and a token's scope
 * stack (outermost first, as TextMate grammars produce it), decide
 * the foreground / background / fontStyle VS Code would paint.
 *
 * Selector grammar follows VS Code themes: comma-separated
 * alternatives, whitespace descendant chains (`source.ts string`),
 * and ` - ` exclusions (`string - string.quoted.double`). An atom
 * matches a scope when it equals it or is a dotted prefix of it
 * (`string` matches `string.quoted.double.ts`).
 *
 * Ranking follows TextMate: a match deeper in the stack wins,
 * then more dotted segments on the deepest atom, then the same
 * for each ancestor atom, then a longer chain; equal scores fall
 * to the later rule. Properties cascade independently, so a
 * specific rule setting only `fontStyle` inherits the foreground
 * of a less specific one, and an explicit empty `fontStyle`
 * resets styles inherited from broader rules. A rule with no
 * `scope` is the global default and ranks below every match.
 *
 * Pure and fail-closed: a malformed selector, a non-hex colour or
 * an unknown fontStyle token is named in `issues` and that
 * selector/property is skipped, never guessed. Semantic tokens
 * (separate slice) and painting Monaco from the result remain.
 */

export interface TextmateTokenRule {
  name?: string | undefined;
  scope?: string | string[] | undefined;
  settings: {
    foreground?: string | undefined;
    background?: string | undefined;
    fontStyle?: string | undefined;
  };
}

export interface TextmateIssue {
  code: 'invalid-selector' | 'invalid-colour' | 'invalid-font-style' | 'invalid-scope-stack';
  detail: string;
}

export type TextmateFontStyle = 'italic' | 'bold' | 'underline' | 'strikethrough';

export interface ResolvedTokenStyle {
  foreground: string | null;
  background: string | null;
  fontStyle: TextmateFontStyle[];
  /** Index of the rule that supplied each property, or null. */
  sources: {
    foreground: number | null;
    background: number | null;
    fontStyle: number | null;
  };
  /** Matching rules, weakest first, with their rank score. */
  matched: { ruleIndex: number; selector: string; score: number[] }[];
  issues: TextmateIssue[];
}

const ATOM = /^[A-Za-z0-9][A-Za-z0-9_-]*(?:\.[A-Za-z0-9][A-Za-z0-9_-]*)*$/;
const HEX = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const FONT_STYLES: TextmateFontStyle[] = ['italic', 'bold', 'underline', 'strikethrough'];

interface SelectorAlternative {
  /** Descendant chain, outermost atom first. */
  chain: string[];
  /** Exclusion chains; any match vetoes the alternative. */
  exclusions: string[][];
  raw: string;
}

/** Parse one `scope` value into alternatives, naming bad atoms. */
export function parseScopeSelector(scope: string | string[]): {
  alternatives: SelectorAlternative[];
  issues: TextmateIssue[];
} {
  const issues: TextmateIssue[] = [];
  const alternatives: SelectorAlternative[] = [];
  const parts = (Array.isArray(scope) ? scope : [scope]).flatMap((entry) => entry.split(','));
  for (const part of parts) {
    const raw = part.trim();
    if (!raw) {
      issues.push({ code: 'invalid-selector', detail: 'empty selector alternative' });
      continue;
    }
    const [positive, ...excluded] = raw.split(/\s+-\s+/);
    const chain = (positive ?? '').trim().split(/\s+/).filter(Boolean);
    const exclusions = excluded.map((entry) => entry.trim().split(/\s+/).filter(Boolean));
    const atoms = [...chain, ...exclusions.flat()];
    const bad = atoms.find((atom) => !ATOM.test(atom));
    if (chain.length === 0 || bad !== undefined || exclusions.some((entry) => entry.length === 0)) {
      issues.push({
        code: 'invalid-selector',
        detail: `selector "${raw}"${bad ? ` has invalid scope atom "${bad}"` : ' is malformed'}`,
      });
      continue;
    }
    alternatives.push({ chain, exclusions, raw });
  }
  return { alternatives, issues };
}

const atomMatches = (atom: string, scope: string): boolean =>
  scope === atom || scope.startsWith(`${atom}.`);

const segments = (atom: string): number => atom.split('.').length;

/**
 * Best (deepest) placement of a descendant chain in the stack, as
 * a rank tuple, or null when the chain does not match. Atoms must
 * match at strictly increasing stack positions; the last atom is
 * placed as deep as possible, then each ancestor before it.
 */
function chainScore(chain: string[], stack: string[]): number[] | null {
  const positions: number[] = new Array(chain.length).fill(-1);
  let limit = stack.length;
  for (let i = chain.length - 1; i >= 0; i--) {
    const atom = chain[i] as string;
    let found = -1;
    for (let depth = limit - 1; depth >= 0; depth--) {
      if (atomMatches(atom, stack[depth] as string)) {
        found = depth;
        break;
      }
    }
    if (found === -1) return null;
    positions[i] = found;
    limit = found;
  }
  // Deepest atom first: its depth, then its segment count, then
  // each ancestor's depth and segments, then chain length.
  const score: number[] = [];
  for (let i = chain.length - 1; i >= 0; i--) {
    score.push(positions[i] as number, segments(chain[i] as string));
  }
  score.push(chain.length);
  return score;
}

const compareScores = (a: number[], b: number[]): number => {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const delta = (a[i] ?? -1) - (b[i] ?? -1);
    if (delta !== 0) return delta;
  }
  return 0;
};

/**
 * Rank of one selector against a scope stack: the best matching
 * alternative's score, or null when nothing matches (including an
 * exclusion veto). Exported for picker/audit surfaces that need
 * to explain why a rule won.
 */
export function matchScopeSelector(
  scope: string | string[],
  scopeStack: string[],
): { score: number[]; selector: string } | null {
  const { alternatives } = parseScopeSelector(scope);
  let best: { score: number[]; selector: string } | null = null;
  for (const alternative of alternatives) {
    if (alternative.exclusions.some((chain) => chainScore(chain, scopeStack) !== null)) continue;
    const score = chainScore(alternative.chain, scopeStack);
    if (score && (!best || compareScores(score, best.score) > 0)) {
      best = { score, selector: alternative.raw };
    }
  }
  return best;
}

function parseFontStyle(
  raw: string,
  ruleIndex: number,
  issues: TextmateIssue[],
): TextmateFontStyle[] | null {
  const tokens = raw.trim().split(/\s+/).filter(Boolean);
  const styles: TextmateFontStyle[] = [];
  for (const token of tokens) {
    if ((FONT_STYLES as string[]).includes(token)) {
      if (!styles.includes(token as TextmateFontStyle)) styles.push(token as TextmateFontStyle);
    } else {
      issues.push({
        code: 'invalid-font-style',
        detail: `rule ${ruleIndex} fontStyle token "${token}" is not italic/bold/underline/strikethrough`,
      });
      return null;
    }
  }
  return styles;
}

/** Resolve the style VS Code paints for a token in `scopeStack`. */
export function resolveTokenStyle(
  rules: TextmateTokenRule[],
  scopeStack: string[],
): ResolvedTokenStyle {
  const issues: TextmateIssue[] = [];
  const stack = scopeStack.map((scope) => scope.trim()).filter(Boolean);
  for (const scope of stack) {
    if (!ATOM.test(scope)) {
      issues.push({
        code: 'invalid-scope-stack',
        detail: `scope "${scope}" is not a dotted scope`,
      });
    }
  }
  const usableStack = stack.filter((scope) => ATOM.test(scope));

  interface Candidate {
    ruleIndex: number;
    selector: string;
    /** Global (scope-less) rules rank below every real match. */
    score: number[] | null;
  }
  const candidates: Candidate[] = [];
  rules.forEach((rule, ruleIndex) => {
    if (rule.scope === undefined || (typeof rule.scope === 'string' && !rule.scope.trim())) {
      candidates.push({ ruleIndex, selector: '', score: null });
      return;
    }
    const parsed = parseScopeSelector(rule.scope);
    issues.push(
      ...parsed.issues.map((issue) => ({ ...issue, detail: `rule ${ruleIndex}: ${issue.detail}` })),
    );
    const match = matchScopeSelector(rule.scope, usableStack);
    if (match) candidates.push({ ruleIndex, selector: match.selector, score: match.score });
  });

  candidates.sort((a, b) => {
    if (a.score === null && b.score === null) return a.ruleIndex - b.ruleIndex;
    if (a.score === null) return -1;
    if (b.score === null) return 1;
    return compareScores(a.score, b.score) || a.ruleIndex - b.ruleIndex;
  });

  const resolved: ResolvedTokenStyle = {
    foreground: null,
    background: null,
    fontStyle: [],
    sources: { foreground: null, background: null, fontStyle: null },
    matched: candidates
      .filter((candidate) => candidate.score !== null)
      .map((candidate) => ({
        ruleIndex: candidate.ruleIndex,
        selector: candidate.selector,
        score: candidate.score as number[],
      })),
    issues,
  };

  for (const candidate of candidates) {
    const rule = rules[candidate.ruleIndex] as TextmateTokenRule;
    for (const property of ['foreground', 'background'] as const) {
      const value = rule.settings[property];
      if (value === undefined) continue;
      if (HEX.test(value.trim())) {
        resolved[property] = value.trim();
        resolved.sources[property] = candidate.ruleIndex;
      } else {
        issues.push({
          code: 'invalid-colour',
          detail: `rule ${candidate.ruleIndex} ${property} "${value}" is not a hex colour`,
        });
      }
    }
    if (rule.settings.fontStyle !== undefined) {
      const styles = parseFontStyle(rule.settings.fontStyle, candidate.ruleIndex, issues);
      if (styles !== null) {
        resolved.fontStyle = styles;
        resolved.sources.fontStyle = candidate.ruleIndex;
      }
    }
  }
  return resolved;
}
