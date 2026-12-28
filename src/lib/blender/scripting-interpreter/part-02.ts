/** Part 2 of 4 — split from ../scripting-interpreter.ts; entry re-exports all parts. */
import type { ScriptBuiltin, ScriptRuntimeValue, Token, Expression, Statement } from './part-01';
import {
  ScriptFacade,
  isScriptBuiltin,
  isScriptClosure,
  isScriptClass,
  ScriptError,
  tokenize,
} from './part-01';

export class Parser {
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

export class ReturnSignal {
  constructor(readonly value: ScriptRuntimeValue) {}
}
export class BreakSignal {}
export class ContinueSignal {}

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

export function truthy(value: ScriptRuntimeValue): boolean {
  if (value === null || value === false || value === 0 || value === '') return false;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'object' && !(value instanceof ScriptFacade))
    return Object.keys(value).length > 0;
  return true;
}

export function deepEqual(a: ScriptRuntimeValue, b: ScriptRuntimeValue): boolean {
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

export function asNumber(value: ScriptRuntimeValue, line: number): number {
  if (typeof value === 'number') return value;
  if (typeof value === 'boolean') return value ? 1 : 0;
  throw new ScriptError(`expected a number, got ${scriptRepr(value)}`, line);
}

export function isRecord(
  value: ScriptRuntimeValue,
): value is { [key: string]: ScriptRuntimeValue } {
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

export const builtin = (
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
