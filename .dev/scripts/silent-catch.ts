/**
 * Silent-catch / fire-and-forget scanner + gate (PLAN row 41, issue #206).
 *
 * A failure may be recovered from locally, but it is never silent: it is
 * either surfaced (reportCaughtError / console.* / a log/report/capture
 * call / rethrow) or it carries a reason comment at the site stating why
 * the failure is an expected, handled outcome. `ignoreCaughtError` with
 * its required reason is the call-site form of the same record.
 *
 * Findings (packages/**\/*.{ts,tsx} minus vendored hairline/react-bits
 * and checked-in db migrations):
 * - empty-catch: comment-free empty catch block.
 * - catch-fallback: catch block that only returns/assigns a constant
 *   fallback (`catch { return null }`) with no surfacing and no reason.
 * - promise-catch-empty: `.catch(() => undefined)` and friends, and the
 *   same shape as a `.then(ok, () => undefined)` rejection handler.
 * - void-fire-and-forget: `void someCall()` whose promise chain has no
 *   `.catch(...)` and no reason comment, so a rejection is unhandled.
 *
 * A reason comment is a comment inside the catch/handler block, on the
 * line above the site, or trailing on the site's line. Cleanup-only
 * catch blocks (clearTimeout, delete from a pending map, …) are
 * handling, not silence, and are not findings.
 *
 * Gate: GATED_SCOPES lists the scopes already triaged to zero; verify
 * runs `--gate`, which fails on any finding inside a gated scope and
 * reports the measured remainder across all of packages/. Each triage
 * tranche adds its scope here in the same change — the gated set only
 * grows, and there is no baseline count to pin.
 *
 * The scan is a small tokenizer (strings, comments, template literals
 * and regex literals are single tokens) plus brace matching, so sites
 * inside strings/comments never count. TypeScript 7 ships no JS
 * compiler API, and this gate needs no new dependency.
 *
 * Usage: bun .dev/scripts/silent-catch.ts [--gate] [--json] [path...]
 */
import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dir, '../..');

export type SilentCatchKind =
  'empty-catch' | 'catch-fallback' | 'promise-catch-empty' | 'void-fire-and-forget';

export interface SilentCatchFinding {
  file: string;
  line: number;
  kind: SilentCatchKind;
  snippet: string;
}

/** Scopes triaged to zero findings; the gate enforces exactly these. */
export const GATED_SCOPES: string[] = [
  'packages/client/src/lib/account-mirror/',
  'packages/client/src/lib/agent-attachments/',
  'packages/client/src/lib/agent-drafts/',
  'packages/client/src/lib/caught-error/',
  'packages/client/src/lib/clipboard/',
  'packages/client/src/lib/document/',
  'packages/client/src/lib/palette/',
  'packages/client/src/lib/backup/',
  'packages/client/src/lib/browser-permissions/',
  'packages/client/src/lib/coach-marks/',
  'packages/client/src/lib/deep-links/',
  'packages/client/src/lib/file-tree/',
  'packages/client/src/lib/os-notifications/',
  'packages/client/src/lib/panel-states/',
  'packages/client/src/lib/save-queue/',
  'packages/client/src/lib/switcher/',
  'packages/client/src/lib/sync-conflict/',
  'packages/client/src/lib/tasks/',
  'packages/client/src/lib/workspace-search/',
  'packages/client/src/lib/browser-engine/',
  'packages/client/src/lib/browser-reading-list/',
  'packages/client/src/lib/browser-url/',
  'packages/client/src/lib/browser-zoom/',
  'packages/client/src/lib/cad/',
  'packages/client/src/lib/code-profile/',
  'packages/client/src/lib/context-chips/',
  'packages/client/src/lib/diagram/',
  'packages/client/src/lib/form-recovery/',
  'packages/client/src/lib/help/',
  'packages/client/src/lib/illustrator/',
  'packages/client/src/lib/import-migrate/',
  'packages/client/src/lib/invite-link/',
  'packages/client/src/lib/keybinding-when/',
  'packages/client/src/lib/blender/',
  'packages/client/src/lib/document-collaboration-client/',
  'packages/client/src/lib/icon-pack/',
  'packages/client/src/lib/keychain-crypto/',
  'packages/client/src/lib/keychain-otp/',
  'packages/client/src/lib/kicad/',
  'packages/client/src/lib/language-pack/',
  'packages/client/src/lib/layout/',
  'packages/client/src/lib/native-update/',
  'packages/client/src/lib/number-format/',
  'packages/client/src/lib/panel-ux/',
  'packages/client/src/lib/personalised-start/',
  'packages/client/src/lib/remote-servers/',
  'packages/client/src/lib/sample-workspace/',
  'packages/client/src/lib/settings-history/',
  'packages/client/src/lib/slide-illustrations/',
  'packages/client/src/lib/snippets/',
  'packages/client/src/lib/surface-intro/',
  'packages/client/src/lib/tailscale/',
  'packages/client/src/lib/terminal-history/',
  'packages/client/src/lib/terminal-scrollback/',
  'packages/client/src/lib/theme-stack/',
  'packages/client/src/lib/version-history/',
  'packages/client/src/lib/workbench-options/',
  'packages/client/src/components/AuthControls/',
  'packages/client/src/components/GitHubBrowser/',
  'packages/client/src/components/ProfileStackEditor/',
  'packages/client/src/components/agent/',
  'packages/client/src/components/blender/',
  'packages/client/src/components/browser/',
  'packages/client/src/components/context-menu/',
  'packages/client/src/components/database/',
  'packages/client/src/components/flow/',
  'packages/client/src/components/github/',
  'packages/client/src/components/illustrator/',
  'packages/client/src/components/image/',
  'packages/client/src/components/keychain/',
  'packages/client/src/components/kicad/',
  'packages/client/src/components/pdf/',
  'packages/client/src/components/settings/',
  'packages/client/src/components/shell-elements/',
  'packages/client/src/components/slide/',
  'packages/client/src/components/source-control/',
  'packages/client/src/components/cad/',
  'packages/client/src/components/sheet/',
  'packages/client/src/components/video/',
  'packages/client/src/components/document/',
  'packages/client/src/components/music/',
];

const EXCLUDED = [
  'components/hairline/',
  'components/react-bits/',
  'src/db/migrations/',
  'node_modules/',
];

export function isGated(file: string): boolean {
  return GATED_SCOPES.some((scope) => file === scope || file.startsWith(scope));
}

interface Token {
  value: string;
  line: number; // 1-based
  start: number;
  end: number;
  kind: 'id' | 'string' | 'number' | 'punct';
}

interface CommentRange {
  start: number;
  end: number;
  startLine: number;
  endLine: number;
}

const MULTI_PUNCT = [
  '...',
  '===',
  '!==',
  '=>',
  '==',
  '!=',
  '<=',
  '>=',
  '&&',
  '||',
  '??',
  '?.',
  '++',
  '--',
  '+=',
  '-=',
  '*=',
  '/=',
  '%=',
  '**',
  '<<',
  '>>',
];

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

const SURFACING_NAME = /^(report|log|capture|warn|error|notify|toast)/i;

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

/** Constant-fallback expression over tokens[from..to): null, [], {ok:false}, … */
function isConstant(tokens: Token[], from: number, to: number): boolean {
  let i = from;
  const parse = (): boolean => {
    const t = tokens[i];
    if (!t || i >= to) return false;
    if (t.kind === 'string' || t.kind === 'number') {
      i += 1;
      return true;
    }
    if (t.kind === 'id') {
      if (['null', 'undefined', 'true', 'false', 'NaN'].includes(t.value)) {
        i += 1;
        return true;
      }
      return false;
    }
    if (t.value === '-' || t.value === '+' || t.value === 'void') {
      i += 1;
      return parse();
    }
    if (t.value === '(') {
      i += 1;
      if (!parse()) return false;
      if (tokens[i]?.value !== ')') return false;
      i += 1;
      return true;
    }
    if (t.value === '[') {
      i += 1;
      while (tokens[i]?.value !== ']') {
        if (!parse()) return false;
        if (tokens[i]?.value === ',') i += 1;
        else if (tokens[i]?.value !== ']') return false;
        if (i >= to) return false;
      }
      i += 1;
      return true;
    }
    if (t.value === '{') {
      i += 1;
      while (tokens[i]?.value !== '}') {
        // key (id/string/number) ':' constant — shorthand/spread is not constant
        const key = tokens[i];
        if (!key || (key.kind !== 'id' && key.kind !== 'string' && key.kind !== 'number')) {
          return false;
        }
        i += 1;
        if (tokens[i]?.value !== ':') return false;
        i += 1;
        if (!parse()) return false;
        if (tokens[i]?.value === ',') i += 1;
        else if (tokens[i]?.value !== '}') return false;
        if (i >= to) return false;
      }
      i += 1;
      return true;
    }
    return false;
  };
  if (!parse()) return false;
  // Trailing `as const` / `satisfies …` does not change constancy.
  if (tokens[i]?.value === 'as' || tokens[i]?.value === 'satisfies') return true;
  return i === to;
}

/** Split a block's inner tokens into top-level statements. */
function statements(tokens: Token[], from: number, to: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  let start = from;
  let depth = 0;
  for (let i = from; i < to; i += 1) {
    const v = tokens[i]?.value ?? '';
    if (['(', '[', '{'].includes(v)) depth += 1;
    else if ([')', ']', '}'].includes(v)) depth -= 1;
    else if (v === ';' && depth === 0) {
      if (i > start) out.push([start, i]);
      start = i + 1;
    }
  }
  if (to > start) out.push([start, to]);
  return out;
}

function statementIsConstantFallback(tokens: Token[], from: number, to: number): boolean {
  const first = tokens[from]?.value;
  if (first === 'return') {
    return from + 1 === to || isConstant(tokens, from + 1, to);
  }
  // assignment of a constant: x = null, state.value = []
  let depth = 0;
  for (let i = from; i < to; i += 1) {
    const v = tokens[i]?.value ?? '';
    if (['(', '[', '{'].includes(v)) depth += 1;
    else if ([')', ']', '}'].includes(v)) depth -= 1;
    else if (depth === 0 && ['=', '+=', '-=', '*=', '/=', '%='].includes(v)) {
      return isConstant(tokens, i + 1, to);
    }
  }
  return isConstant(tokens, from, to);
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

export function scanTree(paths?: string[]): SilentCatchFinding[] {
  const files = (
    paths && paths.length > 0
      ? paths.flatMap((p) =>
          p.endsWith('.ts') || p.endsWith('.tsx')
            ? [p]
            : globSync(`${p.replace(/\/$/, '')}/**/*.{ts,tsx}`, { cwd: root }),
        )
      : globSync('packages/**/*.{ts,tsx}', { cwd: root })
  ).filter((f) => !EXCLUDED.some((x) => f.includes(x)) && !f.endsWith('.d.ts'));
  return files.flatMap((f) => scanSource(f, readFileSync(path.join(root, f), 'utf8')));
}

export function summarize(findings: SilentCatchFinding[]): Record<SilentCatchKind, number> {
  const counts: Record<SilentCatchKind, number> = {
    'empty-catch': 0,
    'catch-fallback': 0,
    'promise-catch-empty': 0,
    'void-fire-and-forget': 0,
  };
  for (const f of findings) counts[f.kind] += 1;
  return counts;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const gate = args.includes('--gate');
  const json = args.includes('--json');
  const paths = args.filter((a) => !a.startsWith('--'));
  // The gate scans only the triaged scopes (fast, zero required); a
  // bare run measures the whole remainder across packages/.
  const findings = scanTree(paths.length > 0 ? paths : gate ? GATED_SCOPES : undefined);
  const gated = findings.filter((f) => isGated(f.file));
  if (json) {
    console.log(JSON.stringify({ counts: summarize(findings), gated, findings }, null, 2));
  } else {
    const counts = summarize(findings);
    for (const [kind, n] of Object.entries(counts)) {
      console.log(`${kind}: ${n}`);
    }
    console.log(`total: ${findings.length} (gated scopes: ${GATED_SCOPES.length})`);
    for (const f of gate ? gated : findings) {
      console.log(`${f.file}:${f.line} ${f.kind} ${f.snippet}`);
    }
  }
  if (gate && gated.length > 0) {
    console.log(`FAIL silent-catch gate: ${gated.length} finding(s) in gated scopes`);
    process.exit(1);
  }
  if (gate) console.log('ok silent-catch gate: gated scopes clean');
}
