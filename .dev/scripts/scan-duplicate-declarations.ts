import { maskCode } from './mask-code';
import type { ArtefactFinding } from './merge-artefacts';
import {
  CASE_RE,
  CONTROL_METHODS,
  DECL_RE,
  type Decl,
  type DeclKind,
  IDENT,
  KEY_RE,
  METHOD_RE,
  PRIVATE_FIELD_RE,
  TYPE_KINDS,
  VALUE_KINDS,
} from './merge-artefacts-code';
import { patternNames } from './merge-artefacts-code-pattern-names';

/** Pairs TypeScript declaration merging allows under one name. */
function legalPair(a: DeclKind, b: DeclKind): boolean {
  if (a === 'function-sig' || b === 'function-sig')
    return a.startsWith('function') && b.startsWith('function');
  if (a === 'interface' && b === 'interface') return true;
  if (a === 'interface' || b === 'interface') return a !== 'type' && b !== 'type';
  if (a === 'type' || b === 'type') {
    const other = a === 'type' ? b : a;
    return ['const', 'let', 'var', 'class', 'function-impl', 'namespace'].includes(other);
  }
  if (a === 'namespace' || b === 'namespace') {
    const other = a === 'namespace' ? b : a;
    return ['namespace', 'function-impl', 'class', 'enum'].includes(other);
  }
  if (a === 'enum' && b === 'enum') return true;
  if (a === 'var' || b === 'var') {
    const other = a === 'var' ? b : a;
    return ['var', 'function-impl'].includes(other);
  }
  return false;
}

/** A function declaration is an overload signature when its header
 * ends in `;` before any body brace; the implementation's header
 * ends in `) {` / `): Type {`. */
function functionKind(lines: string[], start: number): DeclKind {
  for (let i = start; i < Math.min(lines.length, start + 16); i++) {
    const line = lines[i]!;
    if (/\)\s*(?::[^{;]*)?\{\s*$/.test(line)) return 'function-impl';
    if (i === start && /\{\s*$/.test(line) && !line.includes('=>')) return 'function-impl';
    if (/;\s*$/.test(line)) return 'function-sig';
  }
  return 'function-impl';
}

/** Names declared by one const/let/var line, including a destructuring
 * pattern (possibly multi-line) and later declarators on the same
 * line (`const a = 1, b = 2`). */
function declaratorNames(lines: string[], start: number, rest: string): string[] {
  const trimmed = rest.trimStart();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    const open = trimmed[0];
    const close = open === '{' ? '}' : ']';
    let chunk = '';
    let depth = 0;
    for (let i = start; i < Math.min(lines.length, start + 60); i++) {
      const segment = i === start ? trimmed : lines[i]!;
      for (const ch of segment) {
        chunk += ch;
        if (ch === open) depth++;
        else if (ch === close && --depth === 0) {
          return patternNames(chunk.slice(1, -1));
        }
      }
      chunk += '\n';
    }
    return patternNames(chunk.slice(1));
  }
  const names: string[] = [];
  const first = /^([A-Za-z_$][\w$]*)/.exec(trimmed);
  if (first) names.push(first[1]!);
  // Later declarators: top-level commas on the same line. Bracket
  // depth keeps call arguments / array / object commas out; a
  // generic argument comma (`Map<string, number>`) is followed by a
  // type, not `name =`, so it does not register.
  const line = lines[start]!;
  let depth = 0;
  let angleDepth = 0;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if ('([{'.includes(ch)) depth++;
    else if (')]}'.includes(ch)) depth = Math.max(0, depth - 1);
    // Generic arguments (`Map<string, [number, number]>`) contain
    // top-level commas that are not declarator separators.
    else if (ch === '<' && /[\w$>\]?]/.test(line[i - 1] ?? '')) angleDepth++;
    else if (ch === '>' && line[i - 1] !== '=' && line[i - 1] !== '-')
      angleDepth = Math.max(0, angleDepth - 1);
    else if (ch === ',' && depth === 0 && angleDepth === 0) {
      const after = line.slice(i + 1);
      const match = /^\s*([A-Za-z_$][\w$]*)\s*(?::[^=;]+)?=(?![=>])/.exec(after);
      if (match && !names.includes(match[1]!)) names.push(match[1]!);
      const pattern = /^\s*([{[])/.exec(after);
      if (pattern) names.push(...declaratorNames(lines, start, after.trimStart()));
    }
  }
  return names;
}

export function scanDuplicateDeclarations(filePath: string, text: string): ArtefactFinding[] {
  const findings: ArtefactFinding[] = [];
  const maskedLines = maskCode(text).split('\n');
  const originalLines = text.split('\n');
  const add = (rule: string, line: number, detail: string) =>
    findings.push({ rule, path: filePath, line, detail });

  const topDecls = new Map<string, Decl[]>();
  const imports = new Map<string, { line: number; typeOnly: boolean }>();
  const exported = new Map<string, { line: number; source: 'decl' | 'list' }>();
  const sideEffectImports = new Map<string, number>();
  const starExports = new Map<string, number>();
  let defaultExports = 0;
  // Indent-scoped contexts, cleared on dedent.
  const scopedDecls = new Map<number, Map<string, Decl[]>>();
  const scopedKeys = new Map<number, Map<string, number>>();

  const registerDecl = (
    name: string,
    kind: DeclKind,
    line: number,
    indent: number,
    isExported: boolean,
  ) => {
    const registry: Map<string, Decl[]> =
      indent === 0
        ? topDecls
        : (scopedDecls.get(indent) ??
          scopedDecls.set(indent, new Map<string, Decl[]>()).get(indent) ??
          new Map<string, Decl[]>());
    const previous = registry.get(name) ?? [];
    const clash = previous.find((decl) => !legalPair(decl.kind, kind));
    if (clash)
      add(
        'duplicate-declaration',
        line,
        `'${name}' already declared at line ${clash.line} (${clash.kind} + ${kind} cannot merge — fused duplicate?)`,
      );
    previous.push({ kind, line });
    registry.set(name, previous);
    if (indent !== 0) return;
    const imported = imports.get(name);
    if (
      imported &&
      ((imported.typeOnly && TYPE_KINDS.has(kind)) || (!imported.typeOnly && VALUE_KINDS.has(kind)))
    )
      add(
        'duplicate-declaration',
        line,
        `'${name}' already imported at line ${imported.line} (fused duplicate?)`,
      );
    if (!isExported) return;
    const priorExport = exported.get(name);
    if (priorExport && priorExport.source === 'list')
      add(
        'duplicate-export',
        line,
        `'${name}' already exported at line ${priorExport.line} (fused duplicate?)`,
      );
    else if (!priorExport) exported.set(name, { line, source: 'decl' });
  };

  const registerKey = (key: string, line: number, indent: number, what: string) => {
    const registry: Map<string, number> =
      scopedKeys.get(indent) ??
      scopedKeys.set(indent, new Map<string, number>()).get(indent) ??
      new Map<string, number>();
    const first = registry.get(key);
    if (first !== undefined)
      add(
        'duplicate-object-key',
        line,
        `duplicate ${what} '${key}' also at line ${first} (later copy silently wins — fused duplicate?)`,
      );
    else registry.set(key, line);
  };

  /** Collect a multi-line statement chunk (import / export list). */
  const chunkFrom = (start: number, done: (masked: string) => boolean) => {
    let masked = '';
    let original = '';
    let end = start;
    for (; end < Math.min(maskedLines.length, start + 40); end++) {
      masked += `${maskedLines[end]}\n`;
      original += `${originalLines[end]}\n`;
      if (done(masked)) break;
    }
    return { masked, original, end };
  };

  for (let i = 0; i < maskedLines.length; i++) {
    const masked = maskedLines[i]!;
    const original = originalLines[i] ?? '';
    if (!masked.trim()) continue;
    // Indent from the original line: a quoted key is masked blank,
    // which would otherwise read as a deeper indent per key length.
    const indent = original.length - original.trimStart().length;
    for (const level of [...scopedDecls.keys()]) if (level > indent) scopedDecls.delete(level);
    for (const level of [...scopedKeys.keys()]) if (level > indent) scopedKeys.delete(level);
    const stripped = masked.trimStart();
    if (stripped.startsWith('}') || stripped.startsWith(']') || stripped.startsWith(')')) continue;
    const line = i + 1;

    // Imports (top level only).
    if (indent === 0 && /^import[\s{*'"]/.test(masked) && !/^import\s*[.(]/.test(masked)) {
      const chunk = chunkFrom(i, (m) => m.includes(';'));
      i = chunk.end;
      const moduleMatch = /(?:from\s+|import\s+)['"]([^'"]+)['"]/.exec(chunk.original);
      const typeOnlyImport = /^import\s+type\s/.test(chunk.masked);
      const bindings: { name: string; typeOnly: boolean }[] = [];
      const brace = /\{([^}]*)\}/.exec(chunk.masked);
      if (brace) {
        for (const part of brace[1]!.split(',')) {
          const spec = part.trim();
          if (!spec) continue;
          const inlineType = /^type\s+/.test(spec);
          const name =
            spec
              .replace(/^type\s+/, '')
              .split(/\s+as\s+/)
              .pop()
              ?.trim() ?? '';
          if (IDENT.test(name)) bindings.push({ name, typeOnly: typeOnlyImport || inlineType });
        }
      }
      const withoutBrace = brace
        ? chunk.masked.slice(0, brace.index) + chunk.masked.slice(brace.index + brace[0].length)
        : chunk.masked;
      const namespace = /\*\s+as\s+([A-Za-z_$][\w$]*)/.exec(withoutBrace);
      if (namespace) bindings.push({ name: namespace[1]!, typeOnly: typeOnlyImport });
      const defaultBinding = /^import\s+(?:type\s+)?([A-Za-z_$][\w$]*)\s*(?:,|from|;)/.exec(
        withoutBrace,
      );
      if (defaultBinding && !['type', 'from', 'as'].includes(defaultBinding[1]!))
        bindings.push({ name: defaultBinding[1]!, typeOnly: typeOnlyImport });
      if (bindings.length === 0 && moduleMatch) {
        const first = sideEffectImports.get(moduleMatch[1]!);
        if (first !== undefined)
          add(
            'duplicate-import-binding',
            line,
            `side-effect import of '${moduleMatch[1]}' already at line ${first} (fused duplicate?)`,
          );
        else sideEffectImports.set(moduleMatch[1]!, line);
      }
      for (const binding of bindings) {
        const first = imports.get(binding.name);
        if (first)
          add(
            'duplicate-import-binding',
            line,
            `'${binding.name}' already imported at line ${first.line} (fused duplicate?)`,
          );
        else imports.set(binding.name, { line, typeOnly: binding.typeOnly });
        const declClash = (topDecls.get(binding.name) ?? []).find((decl) =>
          binding.typeOnly ? TYPE_KINDS.has(decl.kind) : VALUE_KINDS.has(decl.kind),
        );
        if (declClash)
          add(
            'duplicate-declaration',
            line,
            `'${binding.name}' already declared at line ${declClash.line} (fused duplicate?)`,
          );
      }
      continue;
    }

    // Export lists / star exports / default export (top level only).
    if (indent === 0 && /^export\s+(?:type\s+)?\{/.test(masked)) {
      const chunk = chunkFrom(i, (m) => m.includes('}'));
      i = chunk.end;
      const brace = /\{([^}]*)\}/.exec(chunk.masked);
      for (const part of (brace?.[1] ?? '').split(',')) {
        const spec = part.trim();
        if (!spec) continue;
        const name =
          spec
            .replace(/^type\s+/, '')
            .split(/\s+as\s+/)
            .pop()
            ?.trim() ?? '';
        if (!IDENT.test(name) && name !== 'default') continue;
        const prior = exported.get(name);
        if (prior)
          add(
            'duplicate-export',
            line,
            `'${name}' already exported at line ${prior.line} (fused duplicate?)`,
          );
        else exported.set(name, { line, source: 'list' });
      }
      continue;
    }
    if (indent === 0 && /^export\s+\*/.test(masked)) {
      const chunk = chunkFrom(i, (m) => m.includes(';'));
      i = chunk.end;
      const asName = /\*\s+as\s+([A-Za-z_$][\w$]*)/.exec(chunk.masked);
      const moduleMatch = /from\s+['"]([^'"]+)['"]/.exec(chunk.original);
      if (asName) {
        const prior = exported.get(asName[1]!);
        if (prior)
          add(
            'duplicate-export',
            line,
            `'${asName[1]}' already exported at line ${prior.line} (fused duplicate?)`,
          );
        else exported.set(asName[1]!, { line, source: 'list' });
      } else if (moduleMatch) {
        const first = starExports.get(moduleMatch[1]!);
        if (first !== undefined)
          add(
            'duplicate-export',
            line,
            `export * from '${moduleMatch[1]}' already at line ${first} (fused duplicate?)`,
          );
        else starExports.set(moduleMatch[1]!, line);
      }
      continue;
    }
    if (indent === 0 && /^export\s+default\b/.test(masked)) {
      defaultExports++;
      if (defaultExports > 1)
        add('duplicate-export', line, 'second default export (fused duplicate?)');
      // Fall through: `export default function foo` also declares foo.
    }

    // Declarations, top-level and scoped.
    const decl = DECL_RE.exec(masked);
    if (decl) {
      const isExported = Boolean(decl[2]) && !decl[3];
      const keyword = decl[4]!.replace('*', '');
      const rest = decl[5]!;
      if (keyword === 'const' || keyword === 'let' || keyword === 'var') {
        for (const name of declaratorNames(maskedLines, i, rest))
          registerDecl(name, keyword, line, indent, isExported);
      } else {
        const nameMatch = /^([A-Za-z_$][\w$]*)/.exec(rest.trimStart());
        if (nameMatch) {
          const kind: DeclKind =
            keyword === 'function' ? functionKind(maskedLines, i) : (keyword as DeclKind);
          registerDecl(nameMatch[1]!, kind, line, indent, isExported);
        }
      }
      continue;
    }

    if (indent === 0) continue;

    // Switch cases in one switch (same indent, dedent clears).
    const caseMatch = original.length < 500 ? CASE_RE.exec(original) : null;
    if (caseMatch && masked.includes(':')) {
      registerKey(`case:${caseMatch[2]!.replace(/\s+/g, ' ')}`, line, indent, 'switch case');
      continue;
    }

    // Object / interface / type-literal keys and class fields. The
    // key name comes from the original line (quoted keys are masked
    // blank); the colon must survive masking, which template-literal
    // and comment content does not.
    // A key sits near the line start; skipping long lines also keeps
    // the quoted-key alternative from backtracking over a base64 blob.
    const firstColon = original.indexOf(':');
    const keyMatch = firstColon >= 0 && firstColon < 200 ? KEY_RE.exec(original) : null;
    if (keyMatch) {
      const colonAt = original.indexOf(':', keyMatch[0].length - 1);
      const key = keyMatch[3] ?? keyMatch[4] ?? keyMatch[5] ?? keyMatch[6];
      if (key && masked[colonAt] === ':' && key !== 'http' && key !== 'https') {
        registerKey(`${keyMatch[2] ? 'static:' : ''}${key}`, line, indent, 'key');
        continue;
      }
    }

    const privateField = PRIVATE_FIELD_RE.exec(masked);
    if (privateField) {
      registerKey(privateField[2]!, line, indent, 'private field');
      continue;
    }

    const method = masked.length < 500 && masked.includes('{') ? METHOD_RE.exec(masked) : null;
    if (method && !CONTROL_METHODS.has(method[4]!)) {
      const qualifier = `${method[2] ? 'static:' : ''}${method[3] ? `${method[3].trim()}:` : ''}`;
      registerKey(`${qualifier}${method[4]}`, line, indent, 'method');
    }
  }
  return findings;
}
