// nesting so interpolated code stays visible.
export const REGEX_AFTER_WORD = new Set([
  'return',
  'typeof',
  'case',
  'delete',
  'void',
  'in',
  'instanceof',
  'new',
  'yield',
  'await',
  'do',
  'else',
]);

// --- Declaration kinds -----------------------------------------------------
export type DeclKind =
  | 'function-sig'
  | 'function-impl'
  | 'class'
  | 'const'
  | 'let'
  | 'var'
  | 'enum'
  | 'namespace'
  | 'interface'
  | 'type';

export interface Decl {
  kind: DeclKind;
  line: number;
}

export const VALUE_KINDS = new Set<DeclKind>([
  'function-impl',
  'class',
  'const',
  'let',
  'var',
  'enum',
]);

export const TYPE_KINDS = new Set<DeclKind>(['interface', 'type', 'enum']);

export const IDENT = /^[A-Za-z_$][\w$]*$/;

// --- Scanner ---------------------------------------------------------------
export const DECL_RE =
  /^(\s*)(export\s+)?(default\s+)?(?:declare\s+)?(?:abstract\s+)?(?:async\s+)?(function\*?|class|const|let|var|enum|namespace|interface|type)\s+([\s\S]*)$/;

export const KEY_RE =
  /^(\s+)(?:(?:public|private|protected|readonly|declare|abstract)\s+)*(static\s+)?(?:'([^']+)'|"([^"]+)"|(#?[A-Za-z_$][\w$]*)|(\d+(?:\.\d+)?))\s*\??\s*:(?!:)/;

export const METHOD_RE =
  /^(\s+)(?:(?:public|private|protected|abstract)\s+)*(static\s+)?(?:async\s+)?(get\s+|set\s+)?\*?\s*(#?[A-Za-z_$][\w$]*|constructor)\s*\([^)]*\)\s*(?::[^{;]+)?\{.*$/;

export const PRIVATE_FIELD_RE = /^(\s+)(?:static\s+)?(#[A-Za-z_$][\w$]*)\s*(?::|=|;)/;

export const CASE_RE = /^(\s+)(case\s+.+|default)\s*:\s*$/;

export const CONTROL_METHODS = new Set(['if', 'for', 'while', 'switch', 'catch', 'with', 'return']);
