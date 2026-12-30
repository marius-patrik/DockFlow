/** Count the functions a module exports, for the one-function-per-file
 * convention measurement (PLAN row 41). Counts exported function declarations
 * (including async and default) and exported const/let/var bindings
 * whose value is an arrow function or function expression. Types,
 * interfaces, plain consts, classes and re-export lists are not
 * functions; a barrel re-exporting many names stays at zero here and
 * is judged by the import-boundaries gate instead. */
export function countExportedFunctions(source: string): number {
  const declarations = source.match(/^\s*export\s+(?:default\s+)?(?:async\s+)?function\b/gm) ?? [];
  const bindings =
    source.match(
      /^\s*export\s+(?:const|let|var)\s+[A-Za-z_$][\w$]*\s*(?::[^=]+)?=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*(?::[^=]+)?=>/gm,
    ) ?? [];
  const functionExpressions =
    source.match(
      /^\s*export\s+(?:const|let|var)\s+[A-Za-z_$][\w$]*\s*(?::[^=]+)?=\s*(?:async\s+)?function\b/gm,
    ) ?? [];
  return declarations.length + bindings.length + functionExpressions.length;
}
