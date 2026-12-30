import { columnIndex } from '@dockflow/plugin-sheet/functions/sheet-model';

/** Formula AST + recursive-descent parser for the sheet engine. */
export type FormulaNode =
  | { kind: 'num'; value: number }
  | { kind: 'str'; value: string }
  | { kind: 'bool'; value: boolean }
  | { kind: 'ref'; sheet?: string | undefined; row: number; col: number }
  | { kind: 'range'; sheet?: string | undefined; r1: number; c1: number; r2: number; c2: number }
  | { kind: 'call'; name: string; args: FormulaNode[] }
  | { kind: 'name'; name: string; sheet?: string | undefined }
  | { kind: 'unary'; op: string; arg: FormulaNode }
  | { kind: 'binary'; op: string; left: FormulaNode; right: FormulaNode };

export class FormulaError extends Error {
  constructor(public code: string) {
    super(code);
  }
}

const REF_RE = /^(\$?)([A-Za-z]{1,3})(\$?)(\d+)$/;

function parseRef(text: string, sheet?: string): FormulaNode | null {
  const m = REF_RE.exec(text);
  if (!m) return null;
  return { kind: 'ref', sheet, col: columnIndex(m[2] ?? ''), row: Number(m[4]) - 1 };
}

export class FormulaParser {
  private pos = 0;
  constructor(private src: string) {}

  parse(): FormulaNode {
    const node = this.comparison();
    this.ws();
    if (this.pos < this.src.length) throw new FormulaError('#VALUE!');
    return node;
  }
  private ws() {
    while (this.src[this.pos] === ' ') this.pos++;
  }
  private eat(text: string): boolean {
    this.ws();
    if (this.src.startsWith(text, this.pos)) {
      this.pos += text.length;
      return true;
    }
    return false;
  }
  private comparison(): FormulaNode {
    let left = this.concat();
    for (const op of ['<>', '<=', '>=', '=', '<', '>']) {
      if (this.eat(op)) {
        left = { kind: 'binary', op, left, right: this.concat() };
        break;
      }
    }
    return left;
  }
  private concat(): FormulaNode {
    let left = this.addSub();
    while (this.eat('&')) left = { kind: 'binary', op: '&', left, right: this.addSub() };
    return left;
  }
  private addSub(): FormulaNode {
    let left = this.mulDiv();
    for (;;) {
      if (this.eat('+')) left = { kind: 'binary', op: '+', left, right: this.mulDiv() };
      else if (this.eat('-')) left = { kind: 'binary', op: '-', left, right: this.mulDiv() };
      else return left;
    }
  }
  private mulDiv(): FormulaNode {
    let left = this.power();
    for (;;) {
      if (this.eat('*')) left = { kind: 'binary', op: '*', left, right: this.power() };
      else if (this.eat('/')) left = { kind: 'binary', op: '/', left, right: this.power() };
      else return left;
    }
  }
  private power(): FormulaNode {
    const base = this.unary();
    if (this.eat('^')) return { kind: 'binary', op: '^', left: base, right: this.power() };
    return base;
  }
  private unary(): FormulaNode {
    if (this.eat('-')) return { kind: 'unary', op: '-', arg: this.unary() };
    if (this.eat('+')) return this.unary();
    let node = this.atom();
    if (this.eat('%')) node = { kind: 'unary', op: '%', arg: node };
    return node;
  }
  private atom(): FormulaNode {
    this.ws();
    const ch = this.src[this.pos];
    if (ch === '(') {
      this.pos++;
      const node = this.comparison();
      if (!this.eat(')')) throw new FormulaError('#VALUE!');
      return node;
    }
    if (ch === '"') {
      let out = '';
      this.pos++;
      while (this.pos < this.src.length) {
        if (this.src[this.pos] === '"') {
          if (this.src[this.pos + 1] === '"') {
            out += '"';
            this.pos += 2;
          } else {
            this.pos++;
            return { kind: 'str', value: out };
          }
        } else out += this.src[this.pos++];
      }
      throw new FormulaError('#VALUE!');
    }
    if (/[0-9.]/.test(ch ?? '')) {
      const m = /^\d*\.?\d+(?:[eE][+-]?\d+)?/.exec(this.src.slice(this.pos));
      if (!m) throw new FormulaError('#VALUE!');
      this.pos += m[0].length;
      return { kind: 'num', value: Number(m[0]) };
    }
    return this.nameOrRef();
  }
  private nameOrRef(): FormulaNode {
    // Optional sheet prefix: 'My Sheet'!A1 or Sheet1!A1
    let sheet: string | undefined;
    const quoted = /^'((?:[^']|'')+)'!/.exec(this.src.slice(this.pos));
    const plain = /^([A-Za-z_][A-Za-z0-9_.]*)!/.exec(this.src.slice(this.pos));
    if (quoted) {
      sheet = quoted[1]!.replace(/''/g, "'");
      this.pos += quoted[0].length;
    } else if (plain && !REF_RE.test(plain[1] ?? '')) {
      sheet = plain[1];
      this.pos += plain[0].length;
    }
    const m = /^\$?[A-Za-z_][A-Za-z0-9_.$]*/.exec(this.src.slice(this.pos));
    if (!m) throw new FormulaError('#VALUE!');
    const name = m[0];
    this.pos += name.length;
    if (!sheet && this.eat('(')) {
      const args: FormulaNode[] = [];
      if (!this.eat(')')) {
        for (;;) {
          args.push(this.comparison());
          if (this.eat(')')) break;
          if (!this.eat(',') && !this.eat(';')) throw new FormulaError('#VALUE!');
        }
      }
      return { kind: 'call', name: name.toUpperCase(), args };
    }
    if (!sheet && /^(TRUE|FALSE)$/i.test(name)) {
      return { kind: 'bool', value: name.toUpperCase() === 'TRUE' };
    }
    const ref = parseRef(name, sheet);
    if (!ref || ref.kind !== 'ref') return { kind: 'name', name, sheet };
    if (this.eat(':')) {
      const m2 = /^\$?[A-Za-z]{1,3}\$?\d+/.exec(this.src.slice(this.pos));
      if (!m2) throw new FormulaError('#REF!');
      this.pos += m2[0].length;
      const end = parseRef(m2[0], sheet);
      if (!end || end.kind !== 'ref') throw new FormulaError('#REF!');
      return {
        kind: 'range',
        sheet,
        r1: Math.min(ref.row, end.row),
        c1: Math.min(ref.col, end.col),
        r2: Math.max(ref.row, end.row),
        c2: Math.max(ref.col, end.col),
      };
    }
    return ref;
  }
}
