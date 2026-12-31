import {
  type CommentRange,
  MULTI_PUNCT,
  type SilentCatchFinding,
  type SilentCatchKind,
  SURFACING_NAME,
  type Token,
} from './silent-catch';
import { isConstant } from './silent-catch-is-constant';
import { statementIsConstantFallback } from './silent-catch-statement-is-constant-fallback';
import { statements } from './silent-catch-statements';

function tokenize(text: string): { tokens: Token[]; comments: CommentRange[] } {
  const tokens: Token[] = [];
  const comments: CommentRange[] = [];
  let i = 0;
  let line = 1;
  const advance = (to: number): void => {
    for (; i < to; i += 1) if (text[i] === '\n') line += 1;
  };
  const prevValue = (): string => tokens[tokens.length - 1]?.value ?? '';
  // A `/` opens a regex literal only where a value cannot precede it.
  const regexAllowed = (): boolean => {
    const p = tokens[tokens.length - 1];
    if (!p) return true;
    if (p.kind === 'number' || p.kind === 'string') return false;
    if (p.kind === 'id') {
      return [
        'return',
        'typeof',
        'case',
        'in',
        'of',
        'new',
        'delete',
        'void',
        'instanceof',
        'yield',
        'await',
        'else',
        'do',
      ].includes(p.value);
    }
    return ![')', ']', '}'].includes(p.value);
  };

  while (i < text.length) {
    const ch = text[i] ?? '';
    if (ch === '\n') {
      line += 1;
      i += 1;
      continue;
    }
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    const start = i;
    const startLine = line;
    if (ch === '/' && text[i + 1] === '/') {
      let end = text.indexOf('\n', i);
      if (end === -1) end = text.length;
      comments.push({ start, end, startLine, endLine: startLine });
      advance(end);
      continue;
    }
    if (ch === '/' && text[i + 1] === '*') {
      let end = text.indexOf('*/', i + 2);
      end = end === -1 ? text.length : end + 2;
      advance(end);
      comments.push({ start, end, startLine, endLine: line });
      continue;
    }
    if (ch === "'" || ch === '"') {
      let j = i + 1;
      while (j < text.length && text[j] !== ch && text[j] !== '\n') {
        if (text[j] === '\\') j += 1;
        j += 1;
      }
      advance(Math.min(j + 1, text.length));
      tokens.push({ value: 'STRING', line: startLine, start, end: i, kind: 'string' });
      continue;
    }
    if (ch === '`') {
      // Template literal: one token; `${}` interpolations stay inside
      // it (a catch/void written inside an interpolation is not a
      // statement site this gate judges).
      let j = i + 1;
      let depth = 0;
      while (j < text.length) {
        if (text[j] === '\\') j += 2;
        else if (text[j] === '$' && text[j + 1] === '{') {
          depth += 1;
          j += 2;
        } else if (text[j] === '}' && depth > 0) {
          depth -= 1;
          j += 1;
        } else if (text[j] === '`' && depth === 0) {
          j += 1;
          break;
        } else j += 1;
      }
      advance(j);
      tokens.push({ value: 'STRING', line: startLine, start, end: i, kind: 'string' });
      continue;
    }
    if (ch === '/' && regexAllowed() && text[i + 1] !== '=') {
      let j = i + 1;
      let inClass = false;
      let closed = false;
      while (j < text.length && text[j] !== '\n') {
        if (text[j] === '\\') j += 1;
        else if (text[j] === '[') inClass = true;
        else if (text[j] === ']') inClass = false;
        else if (text[j] === '/' && !inClass) {
          closed = true;
          j += 1;
          break;
        }
        j += 1;
      }
      if (closed) {
        while (j < text.length && /[a-z]/i.test(text[j] ?? '')) j += 1;
        advance(j);
        tokens.push({ value: 'STRING', line: startLine, start, end: i, kind: 'string' });
        continue;
      }
    }
    if (/[A-Za-z_$]/.test(ch)) {
      let j = i + 1;
      while (j < text.length && /[A-Za-z0-9_$]/.test(text[j] ?? '')) j += 1;
      const value = text.slice(i, j);
      advance(j);
      tokens.push({ value, line: startLine, start, end: i, kind: 'id' });
      continue;
    }
    if (/[0-9]/.test(ch)) {
      let j = i + 1;
      while (j < text.length && /[A-Za-z0-9_.]/.test(text[j] ?? '')) j += 1;
      advance(j);
      tokens.push({ value: 'NUMBER', line: startLine, start, end: i, kind: 'number' });
      continue;
    }
    const multi = MULTI_PUNCT.find((p) => text.startsWith(p, i));
    const value = multi ?? ch;
    advance(i + value.length);
    tokens.push({ value, line: startLine, start, end: i, kind: 'punct' });
    void prevValue;
  }
  return { tokens, comments };
}

/** Matching bracket index for every bracket token, one stack pass. */
function bracketMatches(tokens: Token[]): Map<number, number> {
  const pairs: Record<string, string> = { '(': ')', '[': ']', '{': '}' };
  const closers = new Set(Object.values(pairs));
  const matches = new Map<number, number>();
  const stack: number[] = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const v = tokens[i]?.value ?? '';
    if (pairs[v]) stack.push(i);
    else if (closers.has(v)) {
      const open = stack.pop();
      if (open !== undefined && pairs[tokens[open]?.value ?? ''] === v) {
        matches.set(open, i);
        matches.set(i, open);
      }
    }
  }
  return matches;
}

/** True when the token range surfaces the failure: throw or a log call. */
function surfaces(tokens: Token[], from: number, to: number): boolean {
  for (let i = from; i < to; i += 1) {
    const t = tokens[i];
    if (!t || t.kind !== 'id') continue;
    if (t.value === 'throw') return true;
    if (t.value === 'ignoreCaughtError') return true;
    if (SURFACING_NAME.test(t.value) && tokens[i + 1]?.value === '(') return true;
    if (t.value === 'console' && tokens[i + 1]?.value === '.') return true;
  }
  return false;
}

/** Block (inner token range) is empty or constant-fallback-only. */
function blockIsSilent(tokens: Token[], from: number, to: number): 'empty' | 'fallback' | null {
  if (from >= to) return 'empty';
  const stmts = statements(tokens, from, to);
  if (stmts.length === 0) return 'empty';
  return stmts.every(([a, b]) => statementIsConstantFallback(tokens, a, b)) ? 'fallback' : null;
}

export function scanSource(file: string, text: string): SilentCatchFinding[] {
  const { tokens, comments } = tokenize(text);
  const matches = bracketMatches(tokens);
  const matchToken = (_t: Token[], open: number): number => matches.get(open) ?? -1;
  const lines = text.split('\n');
  const findings: SilentCatchFinding[] = [];
  const add = (line: number, kind: SilentCatchKind): void => {
    findings.push({
      file,
      line,
      kind,
      snippet: (lines[line - 1] ?? '').trim().slice(0, 120),
    });
  };
  const commentLines = new Set<number>();
  for (const c of comments) {
    commentLines.add(c.startLine);
    commentLines.add(c.endLine);
  }
  /** Reason comment inside [start,end) offsets, above, or trailing on `line`. */
  const reasoned = (line: number, start: number, end: number): boolean => {
    if (commentLines.has(line) || commentLines.has(line - 1)) return true;
    // comments are in source order: binary-search the first inside range
    let lo = 0;
    let hi = comments.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if ((comments[mid]?.start ?? 0) < start) lo = mid + 1;
      else hi = mid;
    }
    const c = comments[lo];
    return c !== undefined && c.end <= end;
  };

  for (let i = 0; i < tokens.length; i += 1) {
    const t = tokens[i];
    if (!t || t.kind !== 'id') continue;
    const prev = tokens[i - 1]?.value;
    const next = tokens[i + 1]?.value;

    // catch clause: `catch {}` / `catch (e) {}` (not `.catch(`)
    if (t.value === 'catch' && prev !== '.' && prev !== '?.') {
      let brace = i + 1;
      if (next === '(') {
        const close = matchToken(tokens, i + 1);
        if (close === -1) continue;
        brace = close + 1;
      }
      if (tokens[brace]?.value !== '{') continue;
      const close = matchToken(tokens, brace);
      if (close === -1) continue;
      if (surfaces(tokens, brace + 1, close)) continue;
      const silent = blockIsSilent(tokens, brace + 1, close);
      if (!silent) continue;
      if (reasoned(t.line, t.start, tokens[close]?.end ?? t.end)) continue;
      add(t.line, silent === 'empty' ? 'empty-catch' : 'catch-fallback');
      continue;
    }

    // .catch(handler) / .then(ok, handler)
    if (
      (t.value === 'catch' || t.value === 'then') &&
      (prev === '.' || prev === '?.') &&
      next === '('
    ) {
      const close = matchToken(tokens, i + 1);
      if (close === -1) continue;
      // top-level argument ranges
      const args: Array<[number, number]> = [];
      let start = i + 2;
      let depth = 0;
      for (let j = i + 2; j < close; j += 1) {
        const v = tokens[j]?.value ?? '';
        if (['(', '[', '{'].includes(v)) depth += 1;
        else if ([')', ']', '}'].includes(v)) depth -= 1;
        else if (v === ',' && depth === 0) {
          args.push([start, j]);
          start = j + 1;
        }
      }
      args.push([start, close]);
      const handler = t.value === 'catch' ? args[0] : args[1];
      if (!handler) continue;
      const [hFrom, hTo] = handler;
      if (hFrom >= hTo) continue;
      // arrow / function handler only; a named handler is judged at its definition
      let arrow = -1;
      let d = 0;
      for (let j = hFrom; j < hTo; j += 1) {
        const v = tokens[j]?.value ?? '';
        if (['(', '[', '{'].includes(v)) d += 1;
        else if ([')', ']', '}'].includes(v)) d -= 1;
        else if (v === '=>' && d === 0) arrow = j;
      }
      let bodyFrom = -1;
      if (arrow !== -1) bodyFrom = arrow + 1;
      else if (tokens[hFrom]?.value === 'function') {
        let brace = -1;
        for (let j = hFrom + 1; j < hTo; j += 1) {
          if (tokens[j]?.value === '{') {
            brace = j;
            break;
          }
        }
        if (brace !== -1) bodyFrom = brace;
      }
      if (bodyFrom === -1 || bodyFrom >= hTo) continue;
      if (surfaces(tokens, bodyFrom, hTo)) continue;
      let silent = false;
      if (tokens[bodyFrom]?.value === '{') {
        const bodyClose = matchToken(tokens, bodyFrom);
        if (bodyClose === -1 || bodyClose > hTo) continue;
        silent = blockIsSilent(tokens, bodyFrom + 1, bodyClose) !== null;
      } else {
        silent = isConstant(tokens, bodyFrom, hTo);
      }
      if (!silent) continue;
      const handlerLine = tokens[hFrom]?.line ?? t.line;
      const startOffset = tokens[hFrom]?.start ?? t.start;
      const endOffset = tokens[hTo - 1]?.end ?? t.end;
      if (
        reasoned(t.line, startOffset, endOffset) ||
        reasoned(handlerLine, startOffset, endOffset)
      ) {
        continue;
      }
      add(t.line, 'promise-catch-empty');
      continue;
    }

    // void fire-and-forget at statement position
    if (
      t.value === 'void' &&
      next !== '{' &&
      next !== '|' && // `field: void | {…}` is a type union, not a statement
      next !== '&' &&
      next !== '=>' && // `): void {` / `: void =>` are types
      (prev === undefined || [';', '{', '}', ':', 'return'].includes(prev))
    ) {
      // expression runs to the statement end: `;` at depth 0, the
      // enclosing `}`, or a fresh line that cannot continue it
      let end = i + 1;
      let depth = 0;
      while (end < tokens.length) {
        const v = tokens[end]?.value ?? '';
        if (depth === 0 && (v === ';' || v === '}')) break;
        if (['(', '[', '{'].includes(v)) depth += 1;
        else if ([')', ']', '}'].includes(v)) depth -= 1;
        end += 1;
        if (depth === 0 && end < tokens.length) {
          const last = tokens[end - 1];
          const upcoming = tokens[end];
          if (
            last &&
            upcoming &&
            upcoming.line > last.line &&
            !['.', '?.', '(', '['].includes(upcoming.value) &&
            !['.', '?.', ',', '&&', '||', '??', '?', ':', '=', '=>'].includes(last.value)
          ) {
            break;
          }
        }
      }
      const from = i + 1;
      if (from >= end) continue;
      // only a call can float a promise; `void identifier` is a use-mark
      let hasCall = false;
      let hasCatch = false;
      for (let j = from; j < end; j += 1) {
        if (tokens[j]?.value === '(') hasCall = true;
        if (
          tokens[j]?.value === 'catch' &&
          (tokens[j - 1]?.value === '.' || tokens[j - 1]?.value === '?.')
        ) {
          hasCatch = true;
        }
      }
      if (!hasCall || hasCatch) continue;
      if (tokens[from]?.value === 'fireAndForget') continue;
      if (surfaces(tokens, from, end)) continue;
      if (reasoned(t.line, t.start, t.end)) continue;
      add(t.line, 'void-fire-and-forget');
    }
  }
  return findings.sort((a, b) => a.line - b.line);
}
