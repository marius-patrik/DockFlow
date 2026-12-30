import type { BlenderSceneDocument, BlenderScripting } from '../scene-types';
import type { ScriptRuntimeValue } from '../scripting-interpreter';

export const KEYWORDS = new Set([
  'import',
  'from',
  'def',
  'class',
  'return',
  'if',
  'elif',
  'else',
  'for',
  'while',
  'in',
  'and',
  'or',
  'not',
  'True',
  'False',
  'None',
  'pass',
  'break',
  'continue',
  'lambda',
  'as',
  'with',
  'try',
  'except',
  'finally',
  'raise',
  'global',
]);

export interface ScriptRuntime {
  document: BlenderSceneDocument;
  scripting: BlenderScripting;
  selected: Set<string>;
  activeId: string;
  mode: string;
  currentTextId: string;
  depth: number;
  closures: Map<string, ScriptRuntimeValue>;
}
