import { asNumber } from './as-number';
import { builtin } from './builtin';
import { deepEqual } from './deep-equal';
import { isRecord } from './is-record';
import { isScriptBuiltin } from './is-script-builtin';
import { isScriptClass } from './is-script-class';
import { isScriptClosure } from './is-script-closure';
import type { ScriptLimits, ScriptRunResult } from './parser';
import { BreakSignal, ContinueSignal, Parser, ReturnSignal } from './parser';
import { scriptRepr } from './script-repr';
import { scriptStr } from './script-str';
import type { Expression, ScriptBuiltin, ScriptRuntimeValue, Statement } from './script-types';
import { Environment, ScriptError, ScriptFacade } from './script-types';
import { tokenize } from './tokenize';
import { truthy } from './truthy';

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
