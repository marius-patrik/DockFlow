import { columnIndex, columnLetters, type SheetWorkbook } from '../lib/sheet-model';

/**
 * Server formula engine (docs/plans/sheet-app.md): recursive-descent parser
 * + dependency-resolving evaluator. Supports arithmetic, comparison,
 * concatenation, percent, cell/range refs (incl. cross-sheet), and the core
 * Excel function set. Errors use Excel codes (#DIV/0!, #VALUE!, #REF!,
 * #NAME?, #CYCLE!).
 */
export type CellValue = string | number | boolean | null;
export interface ComputedCell {
  sheet: string;
  ref: string;
  value: CellValue;
  error?: string;
}

type Node =
  | { kind: 'num'; value: number }
  | { kind: 'str'; value: string }
  | { kind: 'bool'; value: boolean }
  | { kind: 'ref'; sheet?: string; row: number; col: number }
  | { kind: 'range'; sheet?: string; r1: number; c1: number; r2: number; c2: number }
  | { kind: 'call'; name: string; args: Node[] }
  | { kind: 'unary'; op: string; arg: Node }
  | { kind: 'binary'; op: string; left: Node; right: Node };

class FormulaError extends Error {
  constructor(public code: string) {
    super(code);
  }
}

const REF_RE = /^(\$?)([A-Za-z]{1,3})(\$?)(\d+)$/;

function parseRef(text: string, sheet?: string): Node | null {
  const m = REF_RE.exec(text);
  if (!m) return null;
  return { kind: 'ref', sheet, col: columnIndex(m[2]), row: Number(m[4]) - 1 };
}

class Parser {
  private pos = 0;
  constructor(private src: string) {}

  parse(): Node {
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
  private comparison(): Node {
    let left = this.concat();
    for (const op of ['<>', '<=', '>=', '=', '<', '>']) {
      if (this.eat(op)) {
        left = { kind: 'binary', op, left, right: this.concat() };
        break;
      }
    }
    return left;
  }
  private concat(): Node {
    let left = this.addSub();
    while (this.eat('&')) left = { kind: 'binary', op: '&', left, right: this.addSub() };
    return left;
  }
  private addSub(): Node {
    let left = this.mulDiv();
    for (;;) {
      if (this.eat('+')) left = { kind: 'binary', op: '+', left, right: this.mulDiv() };
      else if (this.eat('-')) left = { kind: 'binary', op: '-', left, right: this.mulDiv() };
      else return left;
    }
  }
  private mulDiv(): Node {
    let left = this.power();
    for (;;) {
      if (this.eat('*')) left = { kind: 'binary', op: '*', left, right: this.power() };
      else if (this.eat('/')) left = { kind: 'binary', op: '/', left, right: this.power() };
      else return left;
    }
  }
  private power(): Node {
    const base = this.unary();
    if (this.eat('^')) return { kind: 'binary', op: '^', left: base, right: this.power() };
    return base;
  }
  private unary(): Node {
    if (this.eat('-')) return { kind: 'unary', op: '-', arg: this.unary() };
    if (this.eat('+')) return this.unary();
    let node = this.atom();
    if (this.eat('%')) node = { kind: 'unary', op: '%', arg: node };
    return node;
  }
  private atom(): Node {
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
  private nameOrRef(): Node {
    // Optional sheet prefix: 'My Sheet'!A1 or Sheet1!A1
    let sheet: string | undefined;
    const quoted = /^'((?:[^']|'')+)'!/.exec(this.src.slice(this.pos));
    const plain = /^([A-Za-z_][A-Za-z0-9_.]*)!/.exec(this.src.slice(this.pos));
    if (quoted) {
      sheet = quoted[1].replace(/''/g, "'");
      this.pos += quoted[0].length;
    } else if (plain && !REF_RE.test(plain[1])) {
      sheet = plain[1];
      this.pos += plain[0].length;
    }
    const m = /^\$?[A-Za-z_][A-Za-z0-9_.$]*/.exec(this.src.slice(this.pos));
    if (!m) throw new FormulaError('#VALUE!');
    const name = m[0];
    this.pos += name.length;
    if (!sheet && this.eat('(')) {
      const args: Node[] = [];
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
    if (!ref || ref.kind !== 'ref') throw new FormulaError('#NAME?');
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

function toNumber(value: CellValue): number {
  if (value === null || value === '') return 0;
  if (typeof value === 'number') return value;
  if (typeof value === 'boolean') return value ? 1 : 0;
  const n = Number(value);
  if (Number.isNaN(n)) throw new FormulaError('#VALUE!');
  return n;
}
function toText(value: CellValue): string {
  if (value === null) return '';
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  return String(value);
}
function truthy(value: CellValue): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') {
    if (/^true$/i.test(value)) return true;
    if (/^false$/i.test(value)) return false;
  }
  throw new FormulaError('#VALUE!');
}

export function matchesCriteria(value: CellValue, criteria: CellValue): boolean {
  if (typeof criteria === 'number' || typeof criteria === 'boolean') return value === criteria;
  const text = String(criteria ?? '');
  const m = /^(<>|<=|>=|=|<|>)(.*)$/.exec(text);
  if (m) {
    const rhsRaw = m[2];
    const rhsNum = Number(rhsRaw);
    const cmp =
      typeof value === 'number' && rhsRaw !== '' && !Number.isNaN(rhsNum)
        ? value - rhsNum
        : toText(value).localeCompare(rhsRaw, undefined, { sensitivity: 'base' });
    switch (m[1]) {
      case '=':
        return cmp === 0;
      case '<>':
        return cmp !== 0;
      case '<':
        return cmp < 0;
      case '>':
        return cmp > 0;
      case '<=':
        return cmp <= 0;
      default:
        return cmp >= 0;
    }
  }
  if (/[*?]/.test(text)) {
    const re = new RegExp(
      '^' +
        text
          .replace(/[.+^${}()|[\]\\]/g, '\\$&')
          .replace(/\*/g, '.*')
          .replace(/\?/g, '.') +
        '$',
      'i',
    );
    return re.test(toText(value));
  }
  const n = Number(text);
  if (typeof value === 'number' && text !== '' && !Number.isNaN(n)) return value === n;
  return toText(value).toLowerCase() === text.toLowerCase();
}
const EXCEL_EPOCH = Date.UTC(1899, 11, 30);
export function excelSerialToDate(serial: number) {
  return new Date(EXCEL_EPOCH + serial * 86400000);
}
export function dateToExcelSerial(d: Date) {
  return (d.getTime() - EXCEL_EPOCH) / 86400000;
}

export class SheetCalculator {
  private cache = new Map<string, CellValue>();
  private visiting = new Set<string>();
  private byName = new Map<string, string>();

  constructor(private workbook: SheetWorkbook) {
    for (const id of workbook.sheetOrder) {
      const sheet = workbook.sheets[id];
      if (sheet) this.byName.set(sheet.name.toLowerCase(), id);
    }
  }

  private sheetId(name: string | undefined, current: string): string {
    if (!name) return current;
    const id = this.byName.get(name.toLowerCase());
    if (!id) throw new FormulaError('#REF!');
    return id;
  }

  cellValue(sheetId: string, row: number, col: number): CellValue {
    const key = `${sheetId}:${row}:${col}`;
    if (this.cache.has(key)) return this.cache.get(key) ?? null;
    const cell = this.workbook.sheets[sheetId]?.cellData[String(row)]?.[String(col)];
    if (!cell) return null;
    if (!cell.f) return cell.v ?? null;
    if (this.visiting.has(key)) throw new FormulaError('#CYCLE!');
    this.visiting.add(key);
    try {
      const formula = cell.f.startsWith('=') ? cell.f.slice(1) : cell.f;
      const value = this.eval(new Parser(formula).parse(), sheetId);
      const scalar = Array.isArray(value) ? (value[0] ?? null) : value;
      this.cache.set(key, scalar);
      return scalar;
    } finally {
      this.visiting.delete(key);
    }
  }

  private eval(node: Node, sheetId: string): CellValue | CellValue[] {
    switch (node.kind) {
      case 'num':
      case 'str':
      case 'bool':
        return node.value;
      case 'ref':
        return this.cellValue(this.sheetId(node.sheet, sheetId), node.row, node.col);
      case 'range': {
        const id = this.sheetId(node.sheet, sheetId);
        const out: CellValue[] = [];
        for (let r = node.r1; r <= node.r2; r++)
          for (let c = node.c1; c <= node.c2; c++) out.push(this.cellValue(id, r, c));
        return out;
      }
      case 'unary': {
        const v = toNumber(this.scalar(node.arg, sheetId));
        return node.op === '%' ? v / 100 : -v;
      }
      case 'binary':
        return this.binary(node, sheetId);
      case 'call':
        return this.call(node, sheetId);
    }
  }

  private scalar(node: Node, sheetId: string): CellValue {
    const v = this.eval(node, sheetId);
    return Array.isArray(v) ? (v[0] ?? null) : v;
  }

  private binary(node: Extract<Node, { kind: 'binary' }>, sheetId: string): CellValue {
    const l = this.scalar(node.left, sheetId);
    const r = this.scalar(node.right, sheetId);
    switch (node.op) {
      case '&':
        return toText(l) + toText(r);
      case '+':
        return toNumber(l) + toNumber(r);
      case '-':
        return toNumber(l) - toNumber(r);
      case '*':
        return toNumber(l) * toNumber(r);
      case '/':
        if (toNumber(r) === 0) throw new FormulaError('#DIV/0!');
        return toNumber(l) / toNumber(r);
      case '^':
        return toNumber(l) ** toNumber(r);
      default: {
        const cmp =
          typeof l === 'string' || typeof r === 'string'
            ? toText(l).localeCompare(toText(r), undefined, { sensitivity: 'base' })
            : toNumber(l) - toNumber(r);
        switch (node.op) {
          case '=':
            return cmp === 0;
          case '<>':
            return cmp !== 0;
          case '<':
            return cmp < 0;
          case '>':
            return cmp > 0;
          case '<=':
            return cmp <= 0;
          default:
            return cmp >= 0;
        }
      }
    }
  }

  private grid(node: Node, sheetId: string): CellValue[][] {
    if (node.kind === 'range') {
      const id = this.sheetId(node.sheet, sheetId);
      const rows: CellValue[][] = [];
      for (let r = node.r1; r <= node.r2; r++) {
        const row: CellValue[] = [];
        for (let c = node.c1; c <= node.c2; c++) row.push(this.cellValue(id, r, c));
        rows.push(row);
      }
      return rows;
    }
    const v = this.eval(node, sheetId);
    return [[Array.isArray(v) ? (v[0] ?? null) : v]];
  }
  private flatArgs(args: Node[], sheetId: string): CellValue[] {
    const out: CellValue[] = [];
    for (const arg of args) {
      const v = this.eval(arg, sheetId);
      if (Array.isArray(v)) out.push(...v);
      else out.push(v);
    }
    return out;
  }

  private call(node: Extract<Node, { kind: 'call' }>, sheetId: string): CellValue {
    const { name, args } = node;
    if (name === 'IF') {
      if (args.length < 2) throw new FormulaError('#VALUE!');
      const cond = truthy(this.scalar(args[0], sheetId));
      if (cond) return this.scalar(args[1], sheetId);
      return args[2] ? this.scalar(args[2], sheetId) : false;
    }
    if (name === 'IFERROR') {
      try {
        return this.scalar(args[0], sheetId);
      } catch {
        return args[1] ? this.scalar(args[1], sheetId) : null;
      }
    }

    // Grid-aware / lazy functions (slice 2)
    const flat = (n: Node) => this.grid(n, sheetId).flat();
    const numsOf = (vals: CellValue[]) => vals.filter((v): v is number => typeof v === 'number');
    if (name === 'IFS') {
      for (let i = 0; i + 1 < args.length; i += 2)
        if (truthy(this.scalar(args[i], sheetId))) return this.scalar(args[i + 1], sheetId);
      throw new FormulaError('#N/A');
    }
    if (name === 'SWITCH') {
      const v = this.scalar(args[0], sheetId);
      for (let i = 1; i + 1 < args.length; i += 2)
        if (matchesCriteria(v, this.scalar(args[i], sheetId)))
          return this.scalar(args[i + 1], sheetId);
      if (args.length % 2 === 0) return this.scalar(args[args.length - 1], sheetId);
      throw new FormulaError('#N/A');
    }
    if (name === 'IFNA') {
      try {
        return this.scalar(args[0], sheetId);
      } catch (e) {
        if (e instanceof FormulaError && e.code === '#N/A')
          return args[1] ? this.scalar(args[1], sheetId) : null;
        throw e;
      }
    }
    if (name === 'SUMIF' || name === 'COUNTIF' || name === 'AVERAGEIF') {
      const test = flat(args[0]);
      const crit = this.scalar(args[1], sheetId);
      const target = args[2] ? flat(args[2]) : test;
      const picked = target.filter((_, i) => matchesCriteria(test[i] ?? null, crit));
      if (name === 'COUNTIF') return picked.length;
      const ns = numsOf(picked);
      if (name === 'SUMIF') return ns.reduce((a, b) => a + b, 0);
      if (!ns.length) throw new FormulaError('#DIV/0!');
      return ns.reduce((a, b) => a + b, 0) / ns.length;
    }
    if (
      name === 'SUMIFS' ||
      name === 'COUNTIFS' ||
      name === 'AVERAGEIFS' ||
      name === 'MAXIFS' ||
      name === 'MINIFS'
    ) {
      const hasTarget = name !== 'COUNTIFS';
      const target = hasTarget ? flat(args[0]) : null;
      const start = hasTarget ? 1 : 0;
      const pairs: { vals: CellValue[]; crit: CellValue }[] = [];
      for (let i = start; i + 1 < args.length; i += 2)
        pairs.push({ vals: flat(args[i]), crit: this.scalar(args[i + 1], sheetId) });
      const len = target ? target.length : (pairs[0]?.vals.length ?? 0);
      const idx: number[] = [];
      for (let i = 0; i < len; i++)
        if (pairs.every((pr) => matchesCriteria(pr.vals[i] ?? null, pr.crit))) idx.push(i);
      if (name === 'COUNTIFS') return idx.length;
      const ns = numsOf(idx.map((i) => (target as CellValue[])[i]));
      if (name === 'SUMIFS') return ns.reduce((a, b) => a + b, 0);
      if (name === 'AVERAGEIFS') {
        if (!ns.length) throw new FormulaError('#DIV/0!');
        return ns.reduce((a, b) => a + b, 0) / ns.length;
      }
      if (!ns.length) return 0;
      return name === 'MAXIFS' ? Math.max(...ns) : Math.min(...ns);
    }
    if (name === 'SUMPRODUCT') {
      const grids = args.map((a) => flat(a));
      const len = grids[0]?.length ?? 0;
      let total = 0;
      for (let i = 0; i < len; i++) {
        let prod = 1;
        for (const g of grids) prod *= typeof g[i] === 'number' ? (g[i] as number) : 0;
        total += prod;
      }
      return total;
    }
    if (name === 'INDEX') {
      const g = this.grid(args[0], sheetId);
      const row = Math.trunc(toNumber(this.scalar(args[1], sheetId)));
      const col = args[2] ? Math.trunc(toNumber(this.scalar(args[2], sheetId))) : 1;
      const v = g[row - 1]?.[col - 1];
      if (v === undefined) throw new FormulaError('#REF!');
      return v;
    }
    if (name === 'MATCH' || name === 'XMATCH') {
      const v = this.scalar(args[0], sheetId);
      const vals = flat(args[1]);
      const type = args[2] ? toNumber(this.scalar(args[2], sheetId)) : name === 'XMATCH' ? 0 : 1;
      if (type === 0) {
        const i = vals.findIndex((x) => matchesCriteria(x, v));
        if (i < 0) throw new FormulaError('#N/A');
        return i + 1;
      }
      let best = -1;
      vals.forEach((x, i) => {
        if (typeof x === 'number' && typeof v === 'number' && (type > 0 ? x <= v : x >= v))
          best = i;
      });
      if (best < 0) throw new FormulaError('#N/A');
      return best + 1;
    }
    if (name === 'VLOOKUP' || name === 'HLOOKUP') {
      const v = this.scalar(args[0], sheetId);
      const g = this.grid(args[1], sheetId);
      const idx = Math.trunc(toNumber(this.scalar(args[2], sheetId)));
      const exact = args[3] !== undefined && !truthy(this.scalar(args[3], sheetId));
      const lines = name === 'VLOOKUP' ? g : g[0].map((_, c) => g.map((r) => r[c]));
      for (const line of lines) {
        const hit = exact
          ? matchesCriteria(line[0], v)
          : typeof line[0] === 'number' && typeof v === 'number' && line[0] <= v;
        if (hit) {
          const out = line[idx - 1];
          if (out === undefined) throw new FormulaError('#REF!');
          return out;
        }
      }
      throw new FormulaError('#N/A');
    }
    if (name === 'XLOOKUP') {
      const v = this.scalar(args[0], sheetId);
      const keys = flat(args[1]);
      const vals = flat(args[2]);
      const i = keys.findIndex((x) => matchesCriteria(x, v));
      if (i < 0) {
        if (args[3]) return this.scalar(args[3], sheetId);
        throw new FormulaError('#N/A');
      }
      return vals[i] ?? null;
    }
    if (name === 'CHOOSE') {
      const i = Math.trunc(toNumber(this.scalar(args[0], sheetId)));
      if (!args[i]) throw new FormulaError('#VALUE!');
      return this.scalar(args[i], sheetId);
    }
    if (name === 'TEXTJOIN') {
      const delim = toText(this.scalar(args[0], sheetId));
      const ignore = args[1] && truthy(this.scalar(args[1], sheetId));
      const vals = args
        .slice(2)
        .flatMap((a) => flat(a))
        .map(toText);
      return (ignore ? vals.filter((x) => x !== '') : vals).join(delim);
    }
    const values = this.flatArgs(args, sheetId);
    const nums = values.filter((v): v is number => typeof v === 'number');
    const first = () => toNumber(values[0] ?? null);
    switch (name) {
      case 'SUM':
        return nums.reduce((a, b) => a + b, 0);
      case 'AVERAGE':
        if (!nums.length) throw new FormulaError('#DIV/0!');
        return nums.reduce((a, b) => a + b, 0) / nums.length;
      case 'MIN':
        return nums.length ? Math.min(...nums) : 0;
      case 'MAX':
        return nums.length ? Math.max(...nums) : 0;
      case 'COUNT':
        return nums.length;
      case 'COUNTA':
        return values.filter((v) => v !== null && v !== '').length;
      case 'COUNTBLANK':
        return values.filter((v) => v === null || v === '').length;
      case 'PRODUCT':
        return nums.reduce((a, b) => a * b, 1);
      case 'ABS':
        return Math.abs(first());
      case 'SQRT':
        if (first() < 0) throw new FormulaError('#NUM!');
        return Math.sqrt(first());
      case 'POWER':
        return first() ** toNumber(values[1] ?? null);
      case 'ROUND': {
        const digits = Math.trunc(toNumber(values[1] ?? 0));
        const factor = 10 ** digits;
        return Math.round(first() * factor) / factor;
      }
      case 'INT':
        return Math.floor(first());
      case 'MOD': {
        const d = toNumber(values[1] ?? null);
        if (d === 0) throw new FormulaError('#DIV/0!');
        return ((first() % d) + d) % d;
      }
      case 'LEN':
        return toText(values[0] ?? null).length;
      case 'UPPER':
        return toText(values[0] ?? null).toUpperCase();
      case 'LOWER':
        return toText(values[0] ?? null).toLowerCase();
      case 'TRIM':
        return toText(values[0] ?? null)
          .trim()
          .replace(/\s+/g, ' ');
      case 'CONCAT':
      case 'CONCATENATE':
        return values.map(toText).join('');
      case 'AND':
        return values.every(truthy);
      case 'OR':
        return values.some(truthy);
      case 'NOT':
        return !truthy(values[0] ?? null);
      case 'TRUE':
        return true;
      case 'FALSE':
        return false;
      case 'PI':
        return Math.PI;
      case 'TODAY':
        return Math.floor(Date.now() / 86_400_000) + 25_569;
      case 'NOW':
        return Date.now() / 86_400_000 + 25_569;

      case 'XOR':
        return values.filter(truthy).length % 2 === 1;
      case 'ROUNDUP': {
        const d = Math.trunc(toNumber(values[1] ?? 0));
        const f = 10 ** d;
        return (Math.ceil(Math.abs(first()) * f) / f) * Math.sign(first() || 1);
      }
      case 'ROUNDDOWN':
      case 'TRUNC': {
        const d = Math.trunc(toNumber(values[1] ?? 0));
        const f = 10 ** d;
        return Math.trunc(first() * f) / f;
      }
      case 'SIGN':
        return Math.sign(first());
      case 'EXP':
        return Math.exp(first());
      case 'LN':
        if (first() <= 0) throw new FormulaError('#NUM!');
        return Math.log(first());
      case 'LOG10':
        if (first() <= 0) throw new FormulaError('#NUM!');
        return Math.log10(first());
      case 'LOG': {
        const base = toNumber(values[1] ?? 10);
        if (first() <= 0 || base <= 0 || base === 1) throw new FormulaError('#NUM!');
        return Math.log(first()) / Math.log(base);
      }
      case 'SIN':
        return Math.sin(first());
      case 'COS':
        return Math.cos(first());
      case 'TAN':
        return Math.tan(first());
      case 'DEGREES':
        return (first() * 180) / Math.PI;
      case 'RADIANS':
        return (first() * Math.PI) / 180;
      case 'MEDIAN': {
        if (!nums.length) throw new FormulaError('#NUM!');
        const a = [...nums].sort((x, y) => x - y);
        const m = Math.floor(a.length / 2);
        return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
      }
      case 'MODE':
      case 'MODE.SNGL': {
        const counts = new Map<number, number>();
        nums.forEach((n) => counts.set(n, (counts.get(n) ?? 0) + 1));
        let best: number | null = null,
          bestCount = 1;
        counts.forEach((c, n) => {
          if (c > bestCount) {
            bestCount = c;
            best = n;
          }
        });
        if (best === null) throw new FormulaError('#N/A');
        return best;
      }
      case 'LARGE': {
        const a = [...nums].sort((x, y) => y - x);
        const k = Math.trunc(toNumber(values[1] ?? 1));
        if (k < 1 || k > a.length) throw new FormulaError('#NUM!');
        return a[k - 1];
      }
      case 'SMALL': {
        const a = [...nums].sort((x, y) => x - y);
        const k = Math.trunc(toNumber(values[1] ?? 1));
        if (k < 1 || k > a.length) throw new FormulaError('#NUM!');
        return a[k - 1];
      }
      case 'STDEV':
      case 'STDEV.S':
      case 'VAR':
      case 'VAR.S':
      case 'STDEVP':
      case 'STDEV.P':
      case 'VARP':
      case 'VAR.P': {
        const pop = /P$/.test(name);
        if (nums.length < (pop ? 1 : 2)) throw new FormulaError('#DIV/0!');
        const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
        const variance =
          nums.reduce((a, b) => a + (b - mean) ** 2, 0) / (pop ? nums.length : nums.length - 1);
        return name.startsWith('STDEV') ? Math.sqrt(variance) : variance;
      }
      case 'LEFT':
        return toText(values[0] ?? null).slice(
          0,
          Math.max(0, Math.trunc(toNumber(values[1] ?? 1))),
        );
      case 'RIGHT': {
        const t = toText(values[0] ?? null);
        const n = Math.max(0, Math.trunc(toNumber(values[1] ?? 1)));
        return n === 0 ? '' : t.slice(-n);
      }
      case 'MID': {
        const t = toText(values[0] ?? null);
        const start = Math.max(1, Math.trunc(toNumber(values[1] ?? 1)));
        return t.slice(start - 1, start - 1 + Math.max(0, Math.trunc(toNumber(values[2] ?? 0))));
      }
      case 'FIND':
      case 'SEARCH': {
        const needle = toText(values[0] ?? null);
        const hay = toText(values[1] ?? null);
        const from = Math.max(1, Math.trunc(toNumber(values[2] ?? 1))) - 1;
        const idx =
          name === 'FIND'
            ? hay.indexOf(needle, from)
            : hay.toLowerCase().indexOf(needle.toLowerCase(), from);
        if (idx < 0) throw new FormulaError('#VALUE!');
        return idx + 1;
      }
      case 'SUBSTITUTE': {
        const t = toText(values[0] ?? null);
        const old = toText(values[1] ?? null);
        const neu = toText(values[2] ?? null);
        return old === '' ? t : t.split(old).join(neu);
      }
      case 'REPLACE': {
        const t = toText(values[0] ?? null);
        const start = Math.max(1, Math.trunc(toNumber(values[1] ?? 1)));
        const count = Math.max(0, Math.trunc(toNumber(values[2] ?? 0)));
        return t.slice(0, start - 1) + toText(values[3] ?? null) + t.slice(start - 1 + count);
      }
      case 'REPT':
        return toText(values[0] ?? null).repeat(
          Math.min(10000, Math.max(0, Math.trunc(toNumber(values[1] ?? 0)))),
        );
      case 'EXACT':
        return toText(values[0] ?? null) === toText(values[1] ?? null);
      case 'PROPER':
        return toText(values[0] ?? null)
          .toLowerCase()
          .replace(/\b\w/g, (c) => c.toUpperCase());
      case 'VALUE': {
        const n = Number(String(values[0] ?? '').replace(/[$,%\s]/g, ''));
        if (Number.isNaN(n)) throw new FormulaError('#VALUE!');
        return String(values[0]).includes('%') ? n / 100 : n;
      }
      case 'DATE':
        return dateToExcelSerial(
          new Date(
            Date.UTC(
              Math.trunc(toNumber(values[0])),
              Math.trunc(toNumber(values[1])) - 1,
              Math.trunc(toNumber(values[2])),
            ),
          ),
        );
      case 'TIME':
        return (
          (toNumber(values[0]) * 3600 + toNumber(values[1]) * 60 + toNumber(values[2] ?? 0)) / 86400
        );
      case 'YEAR':
        return excelSerialToDate(first()).getUTCFullYear();
      case 'MONTH':
        return excelSerialToDate(first()).getUTCMonth() + 1;
      case 'DAY':
        return excelSerialToDate(first()).getUTCDate();
      case 'HOUR':
        return excelSerialToDate(first()).getUTCHours();
      case 'MINUTE':
        return excelSerialToDate(first()).getUTCMinutes();
      case 'SECOND':
        return excelSerialToDate(first()).getUTCSeconds();
      case 'WEEKDAY': {
        const d = excelSerialToDate(first()).getUTCDay();
        const type = Math.trunc(toNumber(values[1] ?? 1));
        return type === 2 ? ((d + 6) % 7) + 1 : type === 3 ? (d + 6) % 7 : d + 1;
      }
      case 'EDATE': {
        const d = excelSerialToDate(first());
        d.setUTCMonth(d.getUTCMonth() + Math.trunc(toNumber(values[1] ?? 0)));
        return dateToExcelSerial(d);
      }
      case 'EOMONTH': {
        const d = excelSerialToDate(first());
        const out = new Date(
          Date.UTC(
            d.getUTCFullYear(),
            d.getUTCMonth() + Math.trunc(toNumber(values[1] ?? 0)) + 1,
            0,
          ),
        );
        return dateToExcelSerial(out);
      }
      case 'DAYS':
        return Math.trunc(first()) - Math.trunc(toNumber(values[1] ?? 0));
      case 'ISNUMBER':
        return typeof values[0] === 'number';
      case 'ISTEXT':
        return typeof values[0] === 'string';
      case 'ISBLANK':
        return values[0] === null || values[0] === '';
      case 'ISLOGICAL':
        return typeof values[0] === 'boolean';
      case 'NA':
        throw new FormulaError('#N/A');
      case 'RAND':
        return Math.random();
      case 'RANDBETWEEN': {
        const lo = Math.ceil(first());
        const hi = Math.floor(toNumber(values[1] ?? 0));
        return lo + Math.floor(Math.random() * (hi - lo + 1));
      }
      default:
        throw new FormulaError('#NAME?');
    }
  }

  /** Compute every formula cell; errors are reported per cell, never thrown. */
  calculateAll(): ComputedCell[] {
    const out: ComputedCell[] = [];
    for (const sheetId of this.workbook.sheetOrder) {
      const sheet = this.workbook.sheets[sheetId];
      if (!sheet) continue;
      for (const [rowKey, cols] of Object.entries(sheet.cellData)) {
        for (const [colKey, cell] of Object.entries(cols)) {
          if (!cell.f) continue;
          const ref = `${columnLetters(Number(colKey))}${Number(rowKey) + 1}`;
          try {
            out.push({
              sheet: sheet.name,
              ref,
              value: this.cellValue(sheetId, Number(rowKey), Number(colKey)),
            });
          } catch (error) {
            out.push({
              sheet: sheet.name,
              ref,
              value: null,
              error: error instanceof FormulaError ? error.code : '#VALUE!',
            });
          }
        }
      }
    }
    return out;
  }
}

export function calculateWorkbook(workbook: SheetWorkbook): ComputedCell[] {
  return new SheetCalculator(workbook).calculateAll();
}

/** Return a copy with computed values written into formula cells' `v`. */
export function withComputedValues(workbook: SheetWorkbook): SheetWorkbook {
  const calc = new SheetCalculator(workbook);
  const copy: SheetWorkbook = structuredClone(workbook);
  for (const sheetId of copy.sheetOrder) {
    const sheet = copy.sheets[sheetId];
    if (!sheet) continue;
    for (const [rowKey, cols] of Object.entries(sheet.cellData)) {
      for (const [colKey, cell] of Object.entries(cols)) {
        if (!cell.f) continue;
        try {
          cell.v = calc.cellValue(sheetId, Number(rowKey), Number(colKey));
        } catch {
          cell.v = null;
        }
      }
    }
  }
  return copy;
}
