/** Sandboxed Python-subset interpreter (slice 36, §18): pure, shared.
 * Scripts see only numbers, strings, booleans, null, arrays, plain
 * records, script closures and host facades (the `bpy` object built
 * in scripting.ts). No host globals are reachable; every run is
 * bounded by a step cap, an output cap and a wall-clock deadline. */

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

interface Token {
  kind: 'name' | 'number' | 'string' | 'fstring' | 'op' | 'newline' | 'indent' | 'dedent' | 'eof';
  text: string;
  line: number;
}

function stripComment(line: string): string {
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

function bracketDepth(line: string): number {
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

const OPERATORS = [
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

function tokenizeLine(text: string, line: number, out: Token[]): void {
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

function tokenize(source: string): Token[] {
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

type Expression =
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

type Statement =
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

class Parser {
  private pos = 0;
  constructor(private readonly tokens: Token[]) {}
  peek(): Token {
    return this.tokens[this.pos] as Token;
  }
  next(): Token {
    return this.tokens[this.pos++] as Token;
  }
  atOp(text: string): boolean {
    const token = this.peek();
    return token.kind === 'op' && token.text === text;
  }
  atName(text: string): boolean {
    const token = this.peek();
    return token.kind === 'name' && token.text === text;
  }
  expectOp(text: string): void {
    if (!this.atOp(text))
      throw new ScriptError(
        `expected ${text}, found ${this.peek().text || this.peek().kind}`,
        this.peek().line,
      );
    this.next();
  }
  expectName(): Token {
    const token = this.next();
    if (token.kind !== 'name') throw new ScriptError('expected a name', token.line);
    return token;
  }

  parseProgram(): Statement[] {
    const body = this.parseBlock('eof');
    return body;
  }

  parseBlock(end: Token['kind']): Statement[] {
    const body: Statement[] = [];
    while (
      this.peek().kind !== end &&
      this.peek().kind !== 'eof' &&
      this.peek().kind !== 'dedent'
    ) {
      if (this.peek().kind === 'newline') {
        this.next();
        continue;
      }
      body.push(...this.parseStatement());
    }
    return body;
  }

  parseSuite(): Statement[] {
    if (this.peek().kind === 'newline') {
      this.next();
      if (this.peek().kind !== 'indent')
        throw new ScriptError('expected an indented block', this.peek().line);
      this.next();
      const body = this.parseBlock('dedent');
      if (this.peek().kind === 'dedent') this.next();
      return body;
    }
    return this.parseStatement();
  }

  parseStatement(): Statement[] {
    if (this.atOp('@')) {
      while (this.peek().kind !== 'newline' && this.peek().kind !== 'eof') this.next();
      this.endLine();
      return this.parseStatement();
    }
    const token = this.peek();
    if (token.kind === 'name') {
      if (token.text === 'if') return [this.parseIf()];
      if (token.text === 'for') {
        this.next();
        const variable = this.expectName().text;
        if (!this.atName('in')) throw new ScriptError('expected in', this.peek().line);
        this.next();
        const iterable = this.parseExpression();
        this.expectOp(':');
        return [{ kind: 'for', variable, iterable, body: this.parseSuite(), line: token.line }];
      }
      if (token.text === 'while') {
        this.next();
        const test = this.parseExpression();
        this.expectOp(':');
        return [{ kind: 'while', test, body: this.parseSuite(), line: token.line }];
      }
      if (token.text === 'def') {
        this.next();
        const name = this.expectName().text;
        this.expectOp('(');
        const params: string[] = [];
        const defaults: [string, Expression][] = [];
        while (!this.atOp(')')) {
          const param = this.expectName().text;
          params.push(param);
          if (this.atOp('=')) {
            this.next();
            defaults.push([param, this.parseExpression()]);
          }
          if (!this.atOp(',')) break;
          this.next();
        }
        this.expectOp(')');
        this.expectOp(':');
        return [{ kind: 'def', name, params, defaults, body: this.parseSuite(), line: token.line }];
      }
      if (token.text === 'class') {
        this.next();
        const name = this.expectName().text;
        if (this.atOp('(')) {
          let depth = 0;
          do {
            const current = this.next();
            if (current.text === '(') depth++;
            if (current.text === ')') depth--;
          } while (depth > 0 && this.peek().kind !== 'eof');
        }
        this.expectOp(':');
        return [{ kind: 'class', name, body: this.parseSuite(), line: token.line }];
      }
      if (token.text === 'return') {
        this.next();
        const value =
          this.peek().kind === 'newline' || this.peek().kind === 'eof'
            ? null
            : this.parseExpression();
        this.endLine();
        return [{ kind: 'return', value, line: token.line }];
      }
      if (token.text === 'import' || token.text === 'from') {
        const from = token.text === 'from';
        this.next();
        let module = this.expectName().text;
        while (this.atOp('.')) {
          this.next();
          module += `.${this.expectName().text}`;
        }
        const names: string[] = [];
        let alias = module.split('.')[0] as string;
        if (from) {
          if (!this.atName('import')) throw new ScriptError('expected import', this.peek().line);
          this.next();
          if (this.atOp('(')) this.next();
          while (this.peek().kind === 'name') {
            names.push(this.next().text);
            if (!this.atOp(',')) break;
            this.next();
          }
          if (this.atOp(')')) this.next();
        } else if (this.atName('as')) {
          this.next();
          alias = this.expectName().text;
        }
        this.endLine();
        return [{ kind: 'import', module, alias, names, line: token.line }];
      }
      if (token.text === 'pass' || token.text === 'break' || token.text === 'continue') {
        this.next();
        this.endLine();
        return [{ kind: token.text, line: token.line }];
      }
    }
    const first = this.parseExpression();
    const targets = [first];
    while (this.atOp(',')) {
      this.next();
      if (this.peek().kind === 'newline' || this.atOp('=')) break;
      targets.push(this.parseExpression());
    }
    const augment = ['+=', '-=', '*=', '/=', '%=', '**=', '//='].find((op) => this.atOp(op));
    if (augment) {
      this.next();
      const value = this.parseExpression();
      this.endLine();
      return [
        { kind: 'augment', target: first, op: augment.slice(0, -1), value, line: token.line },
      ];
    }
    if (this.atOp('=')) {
      this.next();
      const value = this.parseExpression();
      const values = [value];
      while (this.atOp(',')) {
        this.next();
        if (this.peek().kind === 'newline') break;
        values.push(this.parseExpression());
      }
      this.endLine();
      return [
        {
          kind: 'assign',
          targets,
          value:
            values.length > 1
              ? { kind: 'list', items: values, line: token.line }
              : (values[0] as Expression),
          line: token.line,
        },
      ];
    }
    this.endLine();
    return [
      {
        kind: 'expression',
        value: targets.length > 1 ? { kind: 'list', items: targets, line: token.line } : first,
        line: token.line,
      },
    ];
  }

  parseIf(): Statement {
    const token = this.next();
    const branches: [Expression, Statement[]][] = [];
    const test = this.parseExpression();
    this.expectOp(':');
    branches.push([test, this.parseSuite()]);
    let otherwise: Statement[] = [];
    while (this.atName('elif')) {
      this.next();
      const branchTest = this.parseExpression();
      this.expectOp(':');
      branches.push([branchTest, this.parseSuite()]);
    }
    if (this.atName('else')) {
      this.next();
      this.expectOp(':');
      otherwise = this.parseSuite();
    }
    return { kind: 'if', branches, otherwise, line: token.line };
  }

  endLine(): void {
    if (this.atOp(';')) {
      this.next();
      return;
    }
    if (this.peek().kind === 'newline') this.next();
  }

  parseExpression(): Expression {
    if (this.atName('lambda')) {
      const token = this.next();
      const params: string[] = [];
      while (this.peek().kind === 'name') {
        params.push(this.next().text);
        if (!this.atOp(',')) break;
        this.next();
      }
      this.expectOp(':');
      return { kind: 'lambda', params, body: this.parseExpression(), line: token.line };
    }
    const value = this.parseOr();
    if (this.atName('if')) {
      this.next();
      const test = this.parseOr();
      if (!this.atName('else')) throw new ScriptError('expected else', this.peek().line);
      this.next();
      return {
        kind: 'conditional',
        test,
        whenTrue: value,
        otherwise: this.parseExpression(),
        line: value.line,
      };
    }
    return value;
  }

  parseOr(): Expression {
    let left = this.parseAnd();
    while (this.atName('or')) {
      this.next();
      left = { kind: 'binary', op: 'or', left, right: this.parseAnd(), line: left.line };
    }
    return left;
  }
  parseAnd(): Expression {
    let left = this.parseNot();
    while (this.atName('and')) {
      this.next();
      left = { kind: 'binary', op: 'and', left, right: this.parseNot(), line: left.line };
    }
    return left;
  }
  parseNot(): Expression {
    if (this.atName('not')) {
      const token = this.next();
      if (this.atName('in')) throw new ScriptError('unexpected not in', token.line);
      return { kind: 'unary', op: 'not', value: this.parseNot(), line: token.line };
    }
    return this.parseComparison();
  }
  parseComparison(): Expression {
    let left = this.parseAdditive();
    for (;;) {
      const token = this.peek();
      let op = '';
      if (token.kind === 'op' && ['==', '!=', '<', '<=', '>', '>='].includes(token.text)) {
        op = token.text;
        this.next();
      } else if (this.atName('in')) {
        op = 'in';
        this.next();
      } else if (this.atName('is')) {
        this.next();
        if (this.atName('not')) {
          this.next();
          op = 'is not';
        } else op = 'is';
      } else if (this.atName('not')) {
        const save = this.pos;
        this.next();
        if (this.atName('in')) {
          this.next();
          op = 'not in';
        } else {
          this.pos = save;
          break;
        }
      } else break;
      left = { kind: 'binary', op, left, right: this.parseAdditive(), line: left.line };
    }
    return left;
  }
  parseAdditive(): Expression {
    let left = this.parseMultiplicative();
    while (this.atOp('+') || this.atOp('-')) {
      const op = this.next().text;
      left = { kind: 'binary', op, left, right: this.parseMultiplicative(), line: left.line };
    }
    return left;
  }
  parseMultiplicative(): Expression {
    let left = this.parseUnary();
    while (this.atOp('*') || this.atOp('/') || this.atOp('//') || this.atOp('%')) {
      const op = this.next().text;
      left = { kind: 'binary', op, left, right: this.parseUnary(), line: left.line };
    }
    return left;
  }
  parseUnary(): Expression {
    if (this.atOp('-') || this.atOp('+')) {
      const token = this.next();
      return { kind: 'unary', op: token.text, value: this.parseUnary(), line: token.line };
    }
    return this.parsePower();
  }
  parsePower(): Expression {
    const base = this.parsePostfix();
    if (this.atOp('**')) {
      this.next();
      return { kind: 'binary', op: '**', left: base, right: this.parseUnary(), line: base.line };
    }
    return base;
  }
  parsePostfix(): Expression {
    let value = this.parseAtom();
    for (;;) {
      if (this.atOp('.')) {
        this.next();
        value = { kind: 'attr', object: value, name: this.expectName().text, line: value.line };
      } else if (this.atOp('[')) {
        this.next();
        if (this.atOp(':')) {
          this.next();
          const to = this.atOp(']') ? null : this.parseExpression();
          this.expectOp(']');
          value = { kind: 'slice', object: value, from: null, to, line: value.line };
        } else {
          const index = this.parseExpression();
          if (this.atOp(':')) {
            this.next();
            const to = this.atOp(']') ? null : this.parseExpression();
            this.expectOp(']');
            value = { kind: 'slice', object: value, from: index, to, line: value.line };
          } else {
            this.expectOp(']');
            value = { kind: 'index', object: value, index, line: value.line };
          }
        }
      } else if (this.atOp('(')) {
        this.next();
        const args: Expression[] = [];
        const kwargs: [string, Expression][] = [];
        while (!this.atOp(')')) {
          const save = this.pos;
          if (this.peek().kind === 'name') {
            const name = this.next().text;
            if (this.atOp('=')) {
              this.next();
              kwargs.push([name, this.parseExpression()]);
            } else {
              this.pos = save;
              args.push(this.parseExpression());
            }
          } else args.push(this.parseExpression());
          if (!this.atOp(',')) break;
          this.next();
        }
        this.expectOp(')');
        value = { kind: 'call', callee: value, args, kwargs, line: value.line };
      } else break;
    }
    return value;
  }
  parseAtom(): Expression {
    const token = this.next();
    if (token.kind === 'number')
      return { kind: 'literal', value: Number(token.text), line: token.line };
    if (token.kind === 'string') return { kind: 'literal', value: token.text, line: token.line };
    if (token.kind === 'fstring') {
      const parts: (string | Expression)[] = [];
      const pattern = /\{([^{}]+)\}/g;
      let last = 0;
      for (let match = pattern.exec(token.text); match; match = pattern.exec(token.text)) {
        if (match.index > last) parts.push(token.text.slice(last, match.index));
        const inner = new Parser(tokenize(match[1] as string));
        parts.push(inner.parseExpression());
        last = match.index + match[0].length;
      }
      if (last < token.text.length) parts.push(token.text.slice(last));
      return { kind: 'fstring', parts, line: token.line };
    }
    if (token.kind === 'name') {
      if (token.text === 'True') return { kind: 'literal', value: true, line: token.line };
      if (token.text === 'False') return { kind: 'literal', value: false, line: token.line };
      if (token.text === 'None') return { kind: 'literal', value: null, line: token.line };
      return { kind: 'name', name: token.text, line: token.line };
    }
    if (token.text === '(') {
      if (this.atOp(')')) {
        this.next();
        return { kind: 'list', items: [], line: token.line };
      }
      const first = this.parseExpression();
      const items = [first];
      while (this.atOp(',')) {
        this.next();
        if (this.atOp(')')) break;
        items.push(this.parseExpression());
      }
      this.expectOp(')');
      return items.length > 1 ? { kind: 'list', items, line: token.line } : first;
    }
    if (token.text === '[') {
      if (this.atOp(']')) {
        this.next();
        return { kind: 'list', items: [], line: token.line };
      }
      const first = this.parseExpression();
      if (this.atName('for')) {
        this.next();
        const variable = this.expectName().text;
        if (!this.atName('in')) throw new ScriptError('expected in', this.peek().line);
        this.next();
        const iterable = this.parseOr();
        let test: Expression | null = null;
        if (this.atName('if')) {
          this.next();
          test = this.parseOr();
        }
        this.expectOp(']');
        return {
          kind: 'comprehension',
          item: first,
          variable,
          iterable,
          test,
          line: token.line,
        };
      }
      const items = [first];
      while (this.atOp(',')) {
        this.next();
        if (this.atOp(']')) break;
        items.push(this.parseExpression());
      }
      this.expectOp(']');
      return { kind: 'list', items, line: token.line };
    }
    if (token.text === '{') {
      const entries: [Expression, Expression][] = [];
      const items: Expression[] = [];
      while (!this.atOp('}')) {
        const key = this.parseExpression();
        if (this.atOp(':')) {
          this.next();
          entries.push([key, this.parseExpression()]);
        } else items.push(key);
        if (!this.atOp(',')) break;
        this.next();
      }
      this.expectOp('}');
      return entries.length
        ? { kind: 'dict', entries, line: token.line }
        : { kind: 'list', items, line: token.line };
    }
    throw new ScriptError(`unexpected ${token.text || token.kind}`, token.line);
  }
}

export interface ScriptLimits {
  maxSteps: number;
  maxOutputLines: number;
  timeoutMs: number;
}

class ReturnSignal {
  constructor(readonly value: ScriptRuntimeValue) {}
}
class BreakSignal {}
class ContinueSignal {}

export function scriptRepr(value: ScriptRuntimeValue): string {
  if (value === null) return 'None';
  if (typeof value === 'boolean') return value ? 'True' : 'False';
  if (typeof value === 'string') return `'${value}'`;
  if (typeof value === 'number') return String(value);
  if (value instanceof ScriptFacade) return `<${value.label}>`;
  if (Array.isArray(value)) return `[${value.map(scriptRepr).join(', ')}]`;
  if (isScriptBuiltin(value)) return '<built-in function>';
  if (isScriptClosure(value)) return `<function ${value.__closure.name}>`;
  if (isScriptClass(value)) return `<class ${value.__class.name}>`;
  const entries = Object.entries(value).map(([k, v]) => `${scriptRepr(k)}: ${scriptRepr(v)}`);
  return `{${entries.join(', ')}}`;
}

export function scriptStr(value: ScriptRuntimeValue): string {
  return typeof value === 'string' ? value : scriptRepr(value);
}

function truthy(value: ScriptRuntimeValue): boolean {
  if (value === null || value === false || value === 0 || value === '') return false;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'object' && !(value instanceof ScriptFacade))
    return Object.keys(value).length > 0;
  return true;
}

function deepEqual(a: ScriptRuntimeValue, b: ScriptRuntimeValue): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b))
    return (
      a.length === b.length && a.every((item, i) => deepEqual(item, b[i] as ScriptRuntimeValue))
    );
  if (
    a &&
    b &&
    typeof a === 'object' &&
    typeof b === 'object' &&
    !(a instanceof ScriptFacade) &&
    !(b instanceof ScriptFacade) &&
    !Array.isArray(a) &&
    !Array.isArray(b)
  ) {
    const aKeys = Object.keys(a);
    return (
      aKeys.length === Object.keys(b).length &&
      aKeys.every((key) =>
        deepEqual(
          (a as Record<string, ScriptRuntimeValue>)[key] as ScriptRuntimeValue,
          (b as Record<string, ScriptRuntimeValue>)[key] as ScriptRuntimeValue,
        ),
      )
    );
  }
  return false;
}

function asNumber(value: ScriptRuntimeValue, line: number): number {
  if (typeof value === 'number') return value;
  if (typeof value === 'boolean') return value ? 1 : 0;
  throw new ScriptError(`expected a number, got ${scriptRepr(value)}`, line);
}

function isRecord(value: ScriptRuntimeValue): value is { [key: string]: ScriptRuntimeValue } {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    !(value instanceof ScriptFacade) &&
    !isScriptBuiltin(value) &&
    !isScriptClosure(value) &&
    !isScriptClass(value)
  );
}

const builtin = (
  fn: (
    args: ScriptRuntimeValue[],
    kwargs: Record<string, ScriptRuntimeValue>,
  ) => ScriptRuntimeValue,
): ScriptBuiltin => ({ __builtin: fn });

export interface ScriptRunResult {
  output: string[];
  value: ScriptRuntimeValue;
  steps: number;
}

export class Interpreter {
  readonly output: string[] = [];
  steps = 0;
  private readonly deadline: number;
  constructor(
    readonly globals: Environment,
    private readonly limits: ScriptLimits,
    private readonly modules: Record<string, ScriptRuntimeValue>,
  ) {
    this.deadline = Date.now() + limits.timeoutMs;
  }

  private step(line: number): void {
    this.steps++;
    if (this.steps > this.limits.maxSteps)
      throw new ScriptError(`step limit exceeded (${this.limits.maxSteps})`, line);
    if ((this.steps & 1023) === 0 && Date.now() > this.deadline)
      throw new ScriptError(`time limit exceeded (${this.limits.timeoutMs} ms)`, line);
  }

  print(args: ScriptRuntimeValue[]): void {
    if (this.output.length >= this.limits.maxOutputLines)
      throw new ScriptError(`output limit exceeded (${this.limits.maxOutputLines} lines)`, 0);
    this.output.push(args.map(scriptStr).join(' '));
  }

  run(source: string): ScriptRunResult {
    const program = new Parser(tokenize(source)).parseProgram();
    let value: ScriptRuntimeValue = null;
    try {
      value = this.execBlock(program, this.globals);
    } catch (signal) {
      if (signal instanceof ReturnSignal) value = signal.value;
      else throw signal;
    }
    return { output: this.output, value, steps: this.steps };
  }

  evaluate(source: string): ScriptRuntimeValue {
    const parser = new Parser(tokenize(source));
    const expression = parser.parseExpression();
    return this.eval(expression, this.globals);
  }

  callValue(
    callee: ScriptRuntimeValue,
    args: ScriptRuntimeValue[],
    kwargs: Record<string, ScriptRuntimeValue>,
    line: number,
  ): ScriptRuntimeValue {
    this.step(line);
    if (isScriptBuiltin(callee)) return callee.__builtin(args, kwargs);
    if (isScriptClosure(callee)) {
      const closure = callee.__closure;
      const env = new Environment(closure.env);
      closure.params.forEach((param, index) => {
        const value = args[index] ?? kwargs[param] ?? closure.defaults[param];
        if (value === undefined)
          throw new ScriptError(`${closure.name}() missing argument ${param}`, line);
        env.define(param, value);
      });
      try {
        return this.execBlock(closure.body, env);
      } catch (signal) {
        if (signal instanceof ReturnSignal) return signal.value;
        throw signal;
      }
    }
    if (isScriptClass(callee)) {
      const instance: Record<string, ScriptRuntimeValue> = { ...callee.__class.members };
      const init = instance.__init__;
      if (init) this.callValue(init, [instance, ...args], kwargs, line);
      return instance;
    }
    throw new ScriptError(`${scriptRepr(callee)} is not callable`, line);
  }

  private execBlock(body: Statement[], env: Environment): ScriptRuntimeValue {
    let value: ScriptRuntimeValue = null;
    for (const statement of body) value = this.exec(statement, env);
    return value;
  }

  private exec(statement: Statement, env: Environment): ScriptRuntimeValue {
    this.step(statement.line);
    switch (statement.kind) {
      case 'pass':
        return null;
      case 'break':
        throw new BreakSignal();
      case 'continue':
        throw new ContinueSignal();
      case 'expression':
        return this.eval(statement.value, env);
      case 'assign': {
        const value = this.eval(statement.value, env);
        if (statement.targets.length > 1) {
          if (!Array.isArray(value) || value.length !== statement.targets.length)
            throw new ScriptError('cannot unpack value', statement.line);
          statement.targets.forEach((target, i) => {
            this.assignTarget(target, value[i] as ScriptRuntimeValue, env);
          });
        } else this.assignTarget(statement.targets[0] as Expression, value, env);
        return null;
      }
      case 'augment': {
        const current = this.eval(statement.target, env);
        const next = this.binary(
          statement.op,
          current,
          this.eval(statement.value, env),
          statement.line,
        );
        this.assignTarget(statement.target, next, env);
        return null;
      }
      case 'if': {
        for (const [test, body] of statement.branches)
          if (truthy(this.eval(test, env))) return this.execBlock(body, env);
        return this.execBlock(statement.otherwise, env);
      }
      case 'for': {
        const iterable = this.eval(statement.iterable, env);
        for (const item of this.iterate(iterable, statement.line)) {
          this.step(statement.line);
          env.assign(statement.variable, item);
          try {
            this.execBlock(statement.body, env);
          } catch (signal) {
            if (signal instanceof BreakSignal) break;
            if (!(signal instanceof ContinueSignal)) throw signal;
          }
        }
        return null;
      }
      case 'while': {
        while (truthy(this.eval(statement.test, env))) {
          this.step(statement.line);
          try {
            this.execBlock(statement.body, env);
          } catch (signal) {
            if (signal instanceof BreakSignal) break;
            if (!(signal instanceof ContinueSignal)) throw signal;
          }
        }
        return null;
      }
      case 'def': {
        const defaults: Record<string, ScriptRuntimeValue> = {};
        for (const [name, expr] of statement.defaults) defaults[name] = this.eval(expr, env);
        env.define(statement.name, {
          __closure: {
            params: statement.params,
            defaults,
            body: statement.body,
            env,
            name: statement.name,
          },
        });
        return null;
      }
      case 'class': {
        const classEnv = new Environment(env);
        this.execBlock(statement.body, classEnv);
        const members: Record<string, ScriptRuntimeValue> = {};
        for (const [name, value] of classEnv.vars) members[name] = value;
        env.define(statement.name, { __class: { name: statement.name, members } });
        return null;
      }
      case 'return':
        throw new ReturnSignal(statement.value ? this.eval(statement.value, env) : null);
      case 'import': {
        const module = this.modules[statement.module];
        if (module === undefined)
          throw new ScriptError(
            `module ${statement.module} is not in the import allowlist (bpy, math)`,
            statement.line,
          );
        if (statement.names.length) {
          for (const name of statement.names) {
            const value = this.getAttr(module, name, statement.line);
            if (value === undefined)
              throw new ScriptError(
                `cannot import ${name} from ${statement.module}`,
                statement.line,
              );
            env.define(name, value);
          }
        } else env.define(statement.alias, module);
        return null;
      }
    }
  }

  private assignTarget(target: Expression, value: ScriptRuntimeValue, env: Environment): void {
    if (target.kind === 'name') {
      env.assign(target.name, value);
      return;
    }
    if (target.kind === 'attr') {
      const object = this.eval(target.object, env);
      if (object instanceof ScriptFacade) {
        if (!object.set(target.name, value))
          throw new ScriptError(`attribute ${target.name} is read-only`, target.line);
        return;
      }
      if (isRecord(object)) {
        object[target.name] = value;
        return;
      }
      throw new ScriptError(`cannot set attribute ${target.name}`, target.line);
    }
    if (target.kind === 'index') {
      const object = this.eval(target.object, env);
      const index = this.eval(target.index, env);
      if (
        object instanceof ScriptFacade &&
        (typeof index === 'string' || typeof index === 'number')
      ) {
        if (!object.indexSet(String(index), value))
          throw new ScriptError('item assignment is not supported here', target.line);
        return;
      }
      if (Array.isArray(object) && typeof index === 'number') {
        object[index < 0 ? object.length + index : index] = value;
        return;
      }
      if (isRecord(object) && typeof index === 'string') {
        object[index] = value;
        return;
      }
      throw new ScriptError('item assignment is not supported here', target.line);
    }
    if (target.kind === 'list') {
      if (!Array.isArray(value) || value.length !== target.items.length)
        throw new ScriptError('cannot unpack value', target.line);
      target.items.forEach((item, i) => {
        this.assignTarget(item, value[i] as ScriptRuntimeValue, env);
      });
      return;
    }
    throw new ScriptError('invalid assignment target', target.line);
  }

  iterate(value: ScriptRuntimeValue, line: number): ScriptRuntimeValue[] {
    if (Array.isArray(value)) return [...value];
    if (typeof value === 'string') return [...value];
    if (isRecord(value)) return Object.keys(value);
    if (value instanceof ScriptFacade) {
      const items = value.get('__items__');
      if (Array.isArray(items)) return [...items];
    }
    throw new ScriptError(`${scriptRepr(value)} is not iterable`, line);
  }

  getAttr(object: ScriptRuntimeValue, name: string, line: number): ScriptRuntimeValue | undefined {
    if (object instanceof ScriptFacade) return object.get(name);
    if (Array.isArray(object)) {
      const methods: Record<string, ScriptBuiltin> = {
        append: builtin((args) => {
          object.push(args[0] as ScriptRuntimeValue);
          return null;
        }),
        extend: builtin((args) => {
          object.push(...this.iterate(args[0] as ScriptRuntimeValue, line));
          return null;
        }),
        pop: builtin((args) => {
          const index = typeof args[0] === 'number' ? args[0] : object.length - 1;
          return object.splice(index < 0 ? object.length + index : index, 1)[0] ?? null;
        }),
        remove: builtin((args) => {
          const index = object.findIndex((item) => deepEqual(item, args[0] as ScriptRuntimeValue));
          if (index >= 0) object.splice(index, 1);
          return null;
        }),
        index: builtin((args) =>
          object.findIndex((item) => deepEqual(item, args[0] as ScriptRuntimeValue)),
        ),
        count: builtin(
          (args) => object.filter((item) => deepEqual(item, args[0] as ScriptRuntimeValue)).length,
        ),
      };
      return methods[name];
    }
    if (typeof object === 'string') {
      const methods: Record<string, ScriptBuiltin> = {
        upper: builtin(() => object.toUpperCase()),
        lower: builtin(() => object.toLowerCase()),
        strip: builtin(() => object.trim()),
        split: builtin((args) =>
          typeof args[0] === 'string' ? object.split(args[0]) : object.split(/\s+/).filter(Boolean),
        ),
        join: builtin((args) =>
          this.iterate(args[0] as ScriptRuntimeValue, line)
            .map(scriptStr)
            .join(object),
        ),
        replace: builtin((args) =>
          object
            .split(scriptStr(args[0] as ScriptRuntimeValue))
            .join(scriptStr(args[1] as ScriptRuntimeValue)),
        ),
        startswith: builtin((args) => object.startsWith(scriptStr(args[0] as ScriptRuntimeValue))),
        endswith: builtin((args) => object.endsWith(scriptStr(args[0] as ScriptRuntimeValue))),
      };
      return methods[name];
    }
    if (isRecord(object)) {
      if (name in object) return object[name];
      const methods: Record<string, ScriptBuiltin> = {
        get: builtin((args) => object[scriptStr(args[0] as ScriptRuntimeValue)] ?? args[1] ?? null),
        keys: builtin(() => Object.keys(object)),
        values: builtin(() => Object.values(object)),
        items: builtin(() => Object.entries(object).map(([k, v]) => [k, v])),
      };
      return methods[name];
    }
    if (isScriptClass(object)) return object.__class.members[name];
    return undefined;
  }

  private binary(
    op: string,
    left: ScriptRuntimeValue,
    right: ScriptRuntimeValue,
    line: number,
  ): ScriptRuntimeValue {
    switch (op) {
      case 'and':
        return truthy(left) ? right : left;
      case 'or':
        return truthy(left) ? left : right;
      case '==':
        return deepEqual(left, right);
      case '!=':
        return !deepEqual(left, right);
      case 'is':
        return left === right;
      case 'is not':
        return left !== right;
      case '<':
      case '<=':
      case '>':
      case '>=': {
        const a = typeof left === 'string' ? left : asNumber(left, line);
        const b = typeof right === 'string' ? right : asNumber(right, line);
        return op === '<' ? a < b : op === '<=' ? a <= b : op === '>' ? a > b : a >= b;
      }
      case 'in':
      case 'not in': {
        let found: boolean;
        if (typeof right === 'string' && typeof left === 'string') found = right.includes(left);
        else if (isRecord(right) && typeof left === 'string') found = left in right;
        else found = this.iterate(right, line).some((item) => deepEqual(item, left));
        return op === 'in' ? found : !found;
      }
      case '+': {
        if (typeof left === 'string' || typeof right === 'string')
          return scriptStr(left) + scriptStr(right);
        if (Array.isArray(left) && Array.isArray(right)) return [...left, ...right];
        return asNumber(left, line) + asNumber(right, line);
      }
      case '-':
        return asNumber(left, line) - asNumber(right, line);
      case '*': {
        if (typeof left === 'string' && typeof right === 'number')
          return left.repeat(Math.max(0, Math.min(10000, Math.floor(right))));
        if (Array.isArray(left) && typeof right === 'number')
          return Array.from(
            { length: Math.max(0, Math.min(1000, Math.floor(right))) },
            () => left,
          ).flat();
        return asNumber(left, line) * asNumber(right, line);
      }
      case '/': {
        const divisor = asNumber(right, line);
        if (divisor === 0) throw new ScriptError('division by zero', line);
        return asNumber(left, line) / divisor;
      }
      case '//': {
        const divisor = asNumber(right, line);
        if (divisor === 0) throw new ScriptError('division by zero', line);
        return Math.floor(asNumber(left, line) / divisor);
      }
      case '%': {
        const divisor = asNumber(right, line);
        if (divisor === 0) throw new ScriptError('division by zero', line);
        return ((asNumber(left, line) % divisor) + divisor) % divisor;
      }
      case '**':
        return asNumber(left, line) ** asNumber(right, line);
      default:
        throw new ScriptError(`unsupported operator ${op}`, line);
    }
  }

  eval(expression: Expression, env: Environment): ScriptRuntimeValue {
    this.step(expression.line);
    switch (expression.kind) {
      case 'literal':
        return expression.value;
      case 'fstring':
        return expression.parts
          .map((part) => (typeof part === 'string' ? part : scriptStr(this.eval(part, env))))
          .join('');
      case 'name': {
        const value = env.lookup(expression.name);
        if (value === undefined)
          throw new ScriptError(`name ${expression.name} is not defined`, expression.line);
        return value;
      }
      case 'list':
        return expression.items.map((item) => this.eval(item, env));
      case 'dict': {
        const record: Record<string, ScriptRuntimeValue> = {};
        for (const [key, value] of expression.entries)
          record[scriptStr(this.eval(key, env))] = this.eval(value, env);
        return record;
      }
      case 'attr': {
        const object = this.eval(expression.object, env);
        const value = this.getAttr(object, expression.name, expression.line);
        if (value === undefined)
          throw new ScriptError(
            `${scriptRepr(object)} has no attribute ${expression.name}`,
            expression.line,
          );
        return value;
      }
      case 'index': {
        const object = this.eval(expression.object, env);
        const index = this.eval(expression.index, env);
        if (
          object instanceof ScriptFacade &&
          (typeof index === 'string' || typeof index === 'number')
        ) {
          const value = object.indexGet(String(index));
          if (value === undefined) throw new ScriptError(`key ${index} not found`, expression.line);
          return value;
        }
        if (Array.isArray(object) && typeof index === 'number') {
          const value = object[index < 0 ? object.length + index : index];
          if (value === undefined)
            throw new ScriptError('list index out of range', expression.line);
          return value;
        }
        if (typeof object === 'string' && typeof index === 'number')
          return object[index < 0 ? object.length + index : index] ?? '';
        if (isRecord(object) && typeof index === 'string') {
          const value = object[index];
          if (value === undefined) throw new ScriptError(`key ${index} not found`, expression.line);
          return value;
        }
        throw new ScriptError(`${scriptRepr(object)} is not subscriptable`, expression.line);
      }
      case 'slice': {
        const object = this.eval(expression.object, env);
        const from = expression.from
          ? asNumber(this.eval(expression.from, env), expression.line)
          : undefined;
        const to = expression.to
          ? asNumber(this.eval(expression.to, env), expression.line)
          : undefined;
        if (Array.isArray(object) || typeof object === 'string')
          return object.slice(from, to) as ScriptRuntimeValue;
        throw new ScriptError('value is not sliceable', expression.line);
      }
      case 'call': {
        const callee = this.eval(expression.callee, env);
        const args = expression.args.map((arg) => this.eval(arg, env));
        const kwargs: Record<string, ScriptRuntimeValue> = {};
        for (const [name, arg] of expression.kwargs) kwargs[name] = this.eval(arg, env);
        return this.callValue(callee, args, kwargs, expression.line);
      }
      case 'binary': {
        if (expression.op === 'and' || expression.op === 'or') {
          const left = this.eval(expression.left, env);
          if (expression.op === 'and' && !truthy(left)) return left;
          if (expression.op === 'or' && truthy(left)) return left;
          return this.eval(expression.right, env);
        }
        return this.binary(
          expression.op,
          this.eval(expression.left, env),
          this.eval(expression.right, env),
          expression.line,
        );
      }
      case 'unary': {
        const value = this.eval(expression.value, env);
        if (expression.op === 'not') return !truthy(value);
        return expression.op === '-'
          ? -asNumber(value, expression.line)
          : asNumber(value, expression.line);
      }
      case 'conditional':
        return truthy(this.eval(expression.test, env))
          ? this.eval(expression.whenTrue, env)
          : this.eval(expression.otherwise, env);
      case 'comprehension': {
        const result: ScriptRuntimeValue[] = [];
        for (const item of this.iterate(this.eval(expression.iterable, env), expression.line)) {
          this.step(expression.line);
          const child = new Environment(env);
          child.define(expression.variable, item);
          if (expression.test && !truthy(this.eval(expression.test, child))) continue;
          result.push(this.eval(expression.item, child));
        }
        return result;
      }
      case 'lambda':
        return {
          __closure: {
            params: expression.params,
            defaults: {},
            body: [{ kind: 'return', value: expression.body, line: expression.line }],
            env,
            name: '<lambda>',
          },
        };
    }
  }
}

export function scriptBuiltins(interpreter: () => Interpreter): Record<string, ScriptRuntimeValue> {
  const num = (value: ScriptRuntimeValue | undefined) =>
    typeof value === 'number' ? value : Number(scriptStr(value ?? null)) || 0;
  return {
    print: builtin((args) => {
      interpreter().print(args);
      return null;
    }),
    len: builtin((args) => {
      const value = args[0] as ScriptRuntimeValue;
      if (Array.isArray(value) || typeof value === 'string') return value.length;
      if (isRecord(value)) return Object.keys(value).length;
      if (value instanceof ScriptFacade) {
        const items = value.get('__items__');
        if (Array.isArray(items)) return items.length;
      }
      throw new ScriptError('object has no len()', 0);
    }),
    range: builtin((args) => {
      const [start, stop, step] =
        args.length === 1
          ? [0, num(args[0]), 1]
          : [num(args[0]), num(args[1]), num(args[2] ?? 1) || 1];
      const result: number[] = [];
      for (let i = start; step > 0 ? i < stop : i > stop; i += step) {
        result.push(i);
        if (result.length > 100000) throw new ScriptError('range too large', 0);
      }
      return result;
    }),
    list: builtin((args) => (args[0] === undefined ? [] : interpreter().iterate(args[0], 0))),
    dict: builtin((args) =>
      isRecord(args[0] as ScriptRuntimeValue) ? { ...(args[0] as object) } : {},
    ),
    str: builtin((args) => scriptStr(args[0] ?? null)),
    repr: builtin((args) => scriptRepr(args[0] ?? null)),
    int: builtin((args) => Math.trunc(num(args[0]))),
    float: builtin((args) => num(args[0])),
    bool: builtin((args) => truthy(args[0] ?? null)),
    abs: builtin((args) => Math.abs(num(args[0]))),
    round: builtin((args) => {
      const digits = num(args[1] ?? 0);
      const factor = 10 ** digits;
      return Math.round(num(args[0]) * factor) / factor;
    }),
    min: builtin((args) => {
      const values =
        args.length === 1 ? interpreter().iterate(args[0] as ScriptRuntimeValue, 0) : args;
      return values.reduce(
        (best, value) => (num(value) < num(best) ? value : best),
        values[0] ?? null,
      );
    }),
    max: builtin((args) => {
      const values =
        args.length === 1 ? interpreter().iterate(args[0] as ScriptRuntimeValue, 0) : args;
      return values.reduce(
        (best, value) => (num(value) > num(best) ? value : best),
        values[0] ?? null,
      );
    }),
    sum: builtin((args) =>
      interpreter()
        .iterate(args[0] as ScriptRuntimeValue, 0)
        .reduce<number>((total, value) => total + num(value), num(args[1] ?? 0)),
    ),
    sorted: builtin((args) => {
      const values = interpreter().iterate(args[0] as ScriptRuntimeValue, 0);
      return [...values].sort((a, b) =>
        typeof a === 'string' && typeof b === 'string' ? a.localeCompare(b) : num(a) - num(b),
      );
    }),
    enumerate: builtin((args) =>
      interpreter()
        .iterate(args[0] as ScriptRuntimeValue, 0)
        .map((value, index) => [index + num(args[1] ?? 0), value]),
    ),
    zip: builtin((args) => {
      const lists = args.map((arg) => interpreter().iterate(arg, 0));
      const length = Math.min(...lists.map((list) => list.length));
      return Array.from({ length }, (_, i) => lists.map((list) => list[i] as ScriptRuntimeValue));
    }),
    type: builtin((args) => {
      const value = args[0] ?? null;
      if (value === null) return 'NoneType';
      if (Array.isArray(value)) return 'list';
      if (value instanceof ScriptFacade) return value.label;
      return typeof value === 'object' ? 'dict' : typeof value;
    }),
    hasattr: builtin(
      (args) =>
        interpreter().getAttr(args[0] as ScriptRuntimeValue, scriptStr(args[1] ?? ''), 0) !==
        undefined,
    ),
    getattr: builtin(
      (args) =>
        interpreter().getAttr(args[0] as ScriptRuntimeValue, scriptStr(args[1] ?? ''), 0) ??
        args[2] ??
        null,
    ),
  };
}

export const MATH_MODULE: Record<string, ScriptRuntimeValue> = {
  pi: Math.PI,
  e: Math.E,
  tau: Math.PI * 2,
  sqrt: builtin((args) => Math.sqrt(typeof args[0] === 'number' ? args[0] : 0)),
  sin: builtin((args) => Math.sin(typeof args[0] === 'number' ? args[0] : 0)),
  cos: builtin((args) => Math.cos(typeof args[0] === 'number' ? args[0] : 0)),
  tan: builtin((args) => Math.tan(typeof args[0] === 'number' ? args[0] : 0)),
  floor: builtin((args) => Math.floor(typeof args[0] === 'number' ? args[0] : 0)),
  ceil: builtin((args) => Math.ceil(typeof args[0] === 'number' ? args[0] : 0)),
  radians: builtin((args) => ((typeof args[0] === 'number' ? args[0] : 0) * Math.PI) / 180),
  degrees: builtin((args) => ((typeof args[0] === 'number' ? args[0] : 0) * 180) / Math.PI),
  log: builtin((args) => Math.log(typeof args[0] === 'number' ? args[0] : 0)),
  exp: builtin((args) => Math.exp(typeof args[0] === 'number' ? args[0] : 0)),
};

/** JSON-safe projection of a runtime value, or undefined if not storable. */
export function toScriptValue(
  value: ScriptRuntimeValue,
): import('./scene-types').BlenderScriptValue | undefined {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (Array.isArray(value)) {
    const items = value.map(toScriptValue);
    return items.some((item) => item === undefined)
      ? undefined
      : (items as import('./scene-types').BlenderScriptValue[]);
  }
  if (isRecord(value)) {
    const record: Record<string, import('./scene-types').BlenderScriptValue> = {};
    for (const [key, entry] of Object.entries(value)) {
      const projected = toScriptValue(entry);
      if (projected === undefined) return undefined;
      record[key] = projected;
    }
    return record;
  }
  return undefined;
}
