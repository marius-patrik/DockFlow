import type { ImportRef } from './import-boundaries';

/** Extract static, re-export, side-effect and dynamic imports. */
export function extractImports(text: string): ImportRef[] {
  const refs: ImportRef[] = [];
  const patterns: { re: RegExp; typeGroup?: number }[] = [
    // import [type] ... from 'x'  /  export [type] ... from 'x'
    { re: /\b(?:import|export)\s+(type\s+)?[^'";]*?\bfrom\s*['"]([^'"]+)['"]/g, typeGroup: 1 },
    // import 'x' (side effect)
    { re: /\bimport\s*['"]([^'"]+)['"]/g },
    // import('x') / require('x')
    { re: /\b(?:import|require)\s*\(\s*['"]([^'"]+)['"]\s*\)/g },
  ];
  for (const { re, typeGroup } of patterns) {
    for (const match of text.matchAll(re)) {
      const specifier = typeGroup ? match[2] : match[1];
      if (!specifier) continue;
      refs.push({
        specifier,
        typeOnly: typeGroup ? Boolean(match[1]) : false,
        line: text.slice(0, match.index).split('\n').length,
      });
    }
  }
  return refs;
}
