export interface ScriptBuiltin {
  __builtin: (
    args: ScriptRuntimeValue[],
    kwargs: Record<string, ScriptRuntimeValue>,
  ) => ScriptRuntimeValue;
}
export interface ScriptClosure {
  __closure: {
    params: string[];
    defaults: Record<string, ScriptRuntimeValue>;
    body: Statement[];
    env: Environment;
    name: string;
  };
}
export interface ScriptClass {
  __class: { name: string; members: Record<string, ScriptRuntimeValue> };
}

/** Host object (e.g. a scene object wrapper) with named properties. */
export class ScriptFacade {
  constructor(
    readonly label: string,
    private readonly getter: (name: string) => ScriptRuntimeValue | undefined,
    private readonly setter?: (name: string, value: ScriptRuntimeValue) => boolean,
    private readonly indexer?: {
      get: (key: string) => ScriptRuntimeValue | undefined;
      set: (key: string, value: ScriptRuntimeValue) => void;
    },
  ) {}
  get(name: string): ScriptRuntimeValue | undefined {
    return this.getter(name);
  }
  set(name: string, value: ScriptRuntimeValue): boolean {
    return this.setter?.(name, value) ?? false;
  }
  indexGet(key: string): ScriptRuntimeValue | undefined {
    return this.indexer?.get(key);
  }
  indexSet(key: string, value: ScriptRuntimeValue): boolean {
    if (!this.indexer) return false;
    this.indexer.set(key, value);
    return true;
  }
}

export type ScriptRuntimeValue =
  | string
  | number
  | boolean
  | null
  | ScriptRuntimeValue[]
  | { [key: string]: ScriptRuntimeValue }
  | ScriptBuiltin
  | ScriptClosure
  | ScriptClass
  | ScriptFacade;

export function isScriptBuiltin(value: ScriptRuntimeValue): value is ScriptBuiltin {
  return typeof value === 'object' && value !== null && '__builtin' in value;
}
export function isScriptClosure(value: ScriptRuntimeValue): value is ScriptClosure {
  return typeof value === 'object' && value !== null && '__closure' in value;
}
export function isScriptClass(value: ScriptRuntimeValue): value is ScriptClass {
  return typeof value === 'object' && value !== null && '__class' in value;
}

export class ScriptError extends Error {
  constructor(
    message: string,
    readonly line: number,
  ) {
    super(line > 0 ? `line ${line}: ${message}` : message);
  }
}

export class Environment {
  readonly vars = new Map<string, ScriptRuntimeValue>();
  constructor(readonly parent: Environment | null = null) {}
  lookup(name: string): ScriptRuntimeValue | undefined {
    if (this.vars.has(name)) return this.vars.get(name);
    return this.parent?.lookup(name);
  }
  assign(name: string, value: ScriptRuntimeValue): void {
    if (this.vars.has(name) || !this.parent) this.vars.set(name, value);
    else if (this.parent.lookup(name) !== undefined) this.parent.assign(name, value);
    else this.vars.set(name, value);
  }
  define(name: string, value: ScriptRuntimeValue): void {
    this.vars.set(name, value);
  }
}

export interface Token {
  kind: 'name' | 'number' | 'string' | 'fstring' | 'op' | 'newline' | 'indent' | 'dedent' | 'eof';
  text: string;
  line: number;
}

export function stripComment(line: string): string {
  let quote = '';
  for (let i = 0; i < line.length; i++) {
    const ch = line[i] as string;
    if (quote) {
      if (ch === '\\') i++;
      else if (ch === quote) quote = '';
    } else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '#') return line.slice(0, i);
  }
  return line;
}

export function bracketDepth(line: string): number {
  let depth = 0;
  let quote = '';
  for (let i = 0; i < line.length; i++) {
    const ch = line[i] as string;
    if (quote) {
      if (ch === '\\') i++;
      else if (ch === quote) quote = '';
    } else if (ch === '"' || ch === "'") quote = ch;
    else if ('([{'.includes(ch)) depth++;
    else if (')]}'.includes(ch)) depth--;
  }
  return depth;
}

export const OPERATORS = [
  '**=',
  '//=',
  '==',
  '!=',
  '<=',
  '>=',
  '+=',
  '-=',
  '*=',
  '/=',
  '%=',
  '**',
  '//',
  '+',
  '-',
  '*',
  '/',
  '%',
  '<',
  '>',
  '=',
  '(',
  ')',
  '[',
  ']',
  '{',
  '}',
  ',',
  ':',
  '.',
  ';',
  '@',
];

export function tokenizeLine(text: string, line: number, out: Token[]): void {
  let i = 0;
  while (i < text.length) {
    const ch = text[i] as string;
    if (ch === ' ' || ch === '\t' || ch === '\r') {
      i++;
      continue;
    }
    const rest = text.slice(i);
    const fstring = /^f(["'])/.exec(rest);
    if (fstring || ch === '"' || ch === "'") {
      const quote = (fstring ? fstring[1] : ch) as string;
      const start = i + (fstring ? 2 : 1);
      let j = start;
      let value = '';
      while (j < text.length && text[j] !== quote) {
        if (text[j] === '\\' && j + 1 < text.length) {
          const esc = text[j + 1] as string;
          value += esc === 'n' ? '\n' : esc === 't' ? '\t' : esc;
          j += 2;
        } else {
          value += text[j];
          j++;
        }
      }
      if (j >= text.length) throw new ScriptError('unterminated string', line);
      out.push({ kind: fstring ? 'fstring' : 'string', text: value, line });
      i = j + 1;
      continue;
    }
    const number = /^\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(rest);
    if (number) {
      out.push({ kind: 'number', text: number[0], line });
      i += number[0].length;
      continue;
    }
    const name = /^[A-Za-z_][A-Za-z0-9_]*/.exec(rest);
    if (name) {
      out.push({ kind: 'name', text: name[0], line });
      i += name[0].length;
      continue;
    }
    const op = OPERATORS.find((candidate) => rest.startsWith(candidate));
    if (!op) throw new ScriptError(`unexpected character ${ch}`, line);
    out.push({ kind: 'op', text: op, line });
    i += op.length;
  }
}

export function tokenize(source: string): Token[] {
  const out: Token[] = [];
  const indents = [0];
  const rawLines = source.split('\n');
  let pending = '';
  let pendingLine = 1;
  let pendingIndent = 0;
  const flush = () => {
    if (!pending.trim()) return;
    const indent = pendingIndent;
    if (indent > (indents[indents.length - 1] as number)) {
      indents.push(indent);
      out.push({ kind: 'indent', text: '', line: pendingLine });
    } else {
      while (indent < (indents[indents.length - 1] as number)) {
        indents.pop();
        out.push({ kind: 'dedent', text: '', line: pendingLine });
      }
    }
    tokenizeLine(pending, pendingLine, out);
    out.push({ kind: 'newline', text: '', line: pendingLine });
    pending = '';
  };
  rawLines.forEach((raw, index) => {
    const stripped = stripComment(raw);
    if (!pending && !stripped.trim()) return;
    if (!pending) {
      pendingLine = index + 1;
      pendingIndent = /^[ ]*/.exec(stripped.replace(/\t/g, '    '))?.[0].length ?? 0;
    }
    pending += (pending ? ' ' : '') + stripped.trim();
    if (bracketDepth(pending) <= 0 && !pending.endsWith('\\')) flush();
    else pending = pending.replace(/\\$/, '');
  });
  flush();
  while (indents.length > 1) {
    indents.pop();
    out.push({ kind: 'dedent', text: '', line: rawLines.length });
  }
  out.push({ kind: 'eof', text: '', line: rawLines.length });
  return out;
}

export type Expression =
  | { kind: 'literal'; value: ScriptRuntimeValue; line: number }
  | { kind: 'fstring'; parts: (string | Expression)[]; line: number }
  | { kind: 'name'; name: string; line: number }
  | { kind: 'list'; items: Expression[]; line: number }
  | { kind: 'dict'; entries: [Expression, Expression][]; line: number }
  | { kind: 'attr'; object: Expression; name: string; line: number }
  | { kind: 'index'; object: Expression; index: Expression; line: number }
  | {
      kind: 'slice';
      object: Expression;
      from: Expression | null;
      to: Expression | null;
      line: number;
    }
  | {
      kind: 'call';
      callee: Expression;
      args: Expression[];
      kwargs: [string, Expression][];
      line: number;
    }
  | { kind: 'binary'; op: string; left: Expression; right: Expression; line: number }
  | { kind: 'unary'; op: string; value: Expression; line: number }
  | {
      kind: 'conditional';
      test: Expression;
      whenTrue: Expression;
      otherwise: Expression;
      line: number;
    }
  | {
      kind: 'comprehension';
      item: Expression;
      variable: string;
      iterable: Expression;
      test: Expression | null;
      line: number;
    }
  | { kind: 'lambda'; params: string[]; body: Expression; line: number };

export type Statement =
  | { kind: 'expression'; value: Expression; line: number }
  | { kind: 'assign'; targets: Expression[]; value: Expression; line: number }
  | { kind: 'augment'; target: Expression; op: string; value: Expression; line: number }
  | {
      kind: 'if';
      branches: [Expression, Statement[]][];
      otherwise: Statement[];
      line: number;
    }
  | { kind: 'for'; variable: string; iterable: Expression; body: Statement[]; line: number }
  | { kind: 'while'; test: Expression; body: Statement[]; line: number }
  | {
      kind: 'def';
      name: string;
      params: string[];
      defaults: [string, Expression][];
      body: Statement[];
      line: number;
    }
  | { kind: 'class'; name: string; body: Statement[]; line: number }
  | { kind: 'return'; value: Expression | null; line: number }
  | { kind: 'import'; module: string; alias: string; names: string[]; line: number }
  | { kind: 'pass' | 'break' | 'continue'; line: number };
