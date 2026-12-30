import { builtin } from './builtin';
import type { ScriptRuntimeValue } from './script-types';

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
