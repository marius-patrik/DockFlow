/** When-clause expression AST + context value types (.agents/requirements/vscode-when-clauses.md). */

export type WhenClauseValue = string | number | boolean;

export type ContextKeyValue = WhenClauseValue | string[] | undefined;

export type ContextKeys = Record<string, ContextKeyValue>;

export type WhenClauseNode =
  | { kind: 'key'; name: string }
  | { kind: 'not'; expr: WhenClauseNode }
  | { kind: 'and' | 'or'; left: WhenClauseNode; right: WhenClauseNode }
  | { kind: 'equals' | 'not-equals'; name: string; value: WhenClauseValue }
  | { kind: 'matches'; name: string; pattern: string; flags: string }
  | { kind: 'in'; value: WhenClauseValue; name: string };

export type ParseWhenClauseResult =
  { ok: true; node: WhenClauseNode } | { ok: false; error: string };
