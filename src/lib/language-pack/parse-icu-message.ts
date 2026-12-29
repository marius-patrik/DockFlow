/**
 * ICU MessageFormat parser (PLAN row 75, language-pack-format plan §3/§8.5):
 * the phase-2 extension format for strings suffix keys cannot express —
 * plural/select/selectordinal with nesting, offset and explicit `=N`
 * matches, number/date/time arguments, `#` for the plural number, and
 * apostrophe quoting (`''` literal, `'{...}'` quoted literal).
 * Pure and dependency-free; formatting lives in format-icu-message.ts.
 * Form follows function.
 */

export type IcuNode =
  | { kind: 'text'; value: string }
  | { kind: 'pound' }
  | { kind: 'argument'; name: string }
  | { kind: 'number'; name: string; style: string | null }
  | { kind: 'date'; name: string; style: string | null }
  | { kind: 'time'; name: string; style: string | null }
  | {
      kind: 'plural' | 'selectordinal';
      name: string;
      offset: number;
      options: { selector: string; message: IcuNode[] }[];
    }
  | { kind: 'select'; name: string; options: { selector: string; message: IcuNode[] }[] };

export class IcuSyntaxError extends Error {
  constructor(
    message: string,
    readonly index: number,
  ) {
    super(`${message} (at ${index})`);
    this.name = 'IcuSyntaxError';
  }
}

const MAX_DEPTH = 32;

class Parser {
  private pos = 0;

  constructor(private readonly source: string) {}

  parse(): IcuNode[] {
    const nodes = this.parseMessage(0, false);
    if (this.pos < this.source.length) {
      throw new IcuSyntaxError('Unexpected closing brace', this.pos);
    }
    return nodes;
  }

  private peek(): string {
    return this.source[this.pos] ?? '';
  }

  private parseMessage(depth: number, nested: boolean): IcuNode[] {
    if (depth > MAX_DEPTH) throw new IcuSyntaxError('Message nested too deeply', this.pos);
    const nodes: IcuNode[] = [];
    let text = '';
    const flush = () => {
      if (text) nodes.push({ kind: 'text', value: text });
      text = '';
    };
    while (this.pos < this.source.length) {
      const char = this.peek();
      if (char === '}') {
        if (!nested) throw new IcuSyntaxError('Unexpected closing brace', this.pos);
        break;
      }
      if (char === '{') {
        flush();
        nodes.push(this.parseArgument(depth));
        continue;
      }
      if (char === '#') {
        flush();
        nodes.push({ kind: 'pound' });
        this.pos += 1;
        continue;
      }
      if (char === "'") {
        text += this.parseQuoted();
        continue;
      }
      text += char;
      this.pos += 1;
    }
    flush();
    return nodes;
  }

  /** ICU apostrophe rules: '' is a literal ', '...' quotes syntax chars. */
  private parseQuoted(): string {
    const next = this.source[this.pos + 1] ?? '';
    if (next === "'") {
      this.pos += 2;
      return "'";
    }
    if (next === '{' || next === '}' || next === '#' || next === '|') {
      this.pos += 1; // opening quote
      let out = '';
      while (this.pos < this.source.length) {
        const char = this.peek();
        if (char === "'") {
          if (this.source[this.pos + 1] === "'") {
            out += "'";
            this.pos += 2;
            continue;
          }
          this.pos += 1; // closing quote
          return out;
        }
        out += char;
        this.pos += 1;
      }
      return out; // unterminated quote runs to end, per ICU
    }
    this.pos += 1;
    return "'";
  }

  private skipSpaces(): void {
    while (this.peek() === ' ' || this.peek() === '\t' || this.peek() === '\n') this.pos += 1;
  }

  private readWord(stop: string): string {
    const start = this.pos;
    while (this.pos < this.source.length && !stop.includes(this.peek())) this.pos += 1;
    return this.source.slice(start, this.pos).trim();
  }

  private parseArgument(depth: number): IcuNode {
    const start = this.pos;
    this.pos += 1; // {
    this.skipSpaces();
    const name = this.readWord(',} \t\n');
    if (!name) throw new IcuSyntaxError('Argument name expected', start);
    this.skipSpaces();
    if (this.peek() === '}') {
      this.pos += 1;
      return { kind: 'argument', name };
    }
    if (this.peek() !== ',') throw new IcuSyntaxError('Expected , or } in argument', this.pos);
    this.pos += 1;
    this.skipSpaces();
    const type = this.readWord(',} \t\n');
    this.skipSpaces();
    if (type === 'number' || type === 'date' || type === 'time') {
      let style: string | null = null;
      if (this.peek() === ',') {
        this.pos += 1;
        style = this.readWord('}') || null;
      }
      if (this.peek() !== '}') throw new IcuSyntaxError('Expected } after style', this.pos);
      this.pos += 1;
      return { kind: type, name, style };
    }
    if (type === 'plural' || type === 'selectordinal' || type === 'select') {
      if (this.peek() !== ',') throw new IcuSyntaxError(`Expected , after ${type}`, this.pos);
      this.pos += 1;
      this.skipSpaces();
      let offset = 0;
      if (type !== 'select' && this.source.startsWith('offset:', this.pos)) {
        this.pos += 'offset:'.length;
        this.skipSpaces();
        const raw = this.readWord(' \t\n');
        offset = Number(raw);
        if (!Number.isFinite(offset)) throw new IcuSyntaxError('Invalid plural offset', this.pos);
        this.skipSpaces();
      }
      const options: { selector: string; message: IcuNode[] }[] = [];
      while (this.peek() !== '}') {
        if (this.pos >= this.source.length) {
          throw new IcuSyntaxError(`Unterminated ${type}`, start);
        }
        const selector = this.readWord('{ \t\n');
        if (!selector) throw new IcuSyntaxError('Option selector expected', this.pos);
        this.skipSpaces();
        if (this.peek() !== '{') throw new IcuSyntaxError('Expected { for option', this.pos);
        this.pos += 1;
        const message = this.parseMessage(depth + 1, true);
        if (this.peek() !== '}') throw new IcuSyntaxError('Unterminated option', this.pos);
        this.pos += 1;
        options.push({ selector, message });
        this.skipSpaces();
      }
      this.pos += 1; // closing }
      if (!options.some((option) => option.selector === 'other')) {
        throw new IcuSyntaxError(`${type} requires an "other" option`, start);
      }
      return type === 'select'
        ? { kind: 'select', name, options }
        : { kind: type, name, offset, options };
    }
    throw new IcuSyntaxError(`Unknown argument type "${type}"`, start);
  }
}

/** Parse an ICU MessageFormat pattern into an AST; throws IcuSyntaxError. */
export function parseIcuMessage(pattern: string): IcuNode[] {
  return new Parser(pattern).parse();
}
