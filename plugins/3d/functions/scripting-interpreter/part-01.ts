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
