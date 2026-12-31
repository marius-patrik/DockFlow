import { compileCondition } from './compile-condition';
import type {
  CustomConstraint,
  CustomRule,
  CustomRuleSeverity,
  ParsedCustomRules,
} from './custom-rules-types';
import { parseConstraint } from './parse-constraint';
import { parseDruNodes } from './parse-dru-nodes';
import { tokenizeDru } from './tokenize-dru';

export function parseCustomRules(text: string): ParsedCustomRules {
  const { tokens, errors } = tokenizeDru(text);
  const nodes = parseDruNodes(tokens, errors);
  let version = 1;
  const rules: CustomRule[] = [];
  const names = new Set<string>();
  for (const node of nodes) {
    if (node.head === 'version') {
      const raw = node.args.find((arg): arg is string => typeof arg === 'string');
      version = Number(raw) || 1;
      if (version !== 1)
        errors.push({
          line: node.line,
          column: node.column,
          message: `Unsupported .kicad_dru version ${raw ?? ''} (expected 1)`,
        });
      continue;
    }
    if (node.head !== 'rule') {
      errors.push({
        line: node.line,
        column: node.column,
        message: `Unknown top-level form "${node.head}" (expected version or rule)`,
      });
      continue;
    }
    const name = node.args.find((arg): arg is string => typeof arg === 'string') ?? '';
    if (!name)
      errors.push({ line: node.line, column: node.column, message: 'Rule needs a quoted name' });
    if (name && names.has(name))
      errors.push({ line: node.line, column: node.column, message: `Duplicate rule "${name}"` });
    names.add(name);
    let condition = '';
    const constraints: CustomConstraint[] = [];
    let layers: string[] | undefined;
    let severity: CustomRuleSeverity | undefined;
    for (const arg of node.args) {
      if (typeof arg === 'string') continue;
      if (arg.head === 'condition') {
        condition = arg.args.find((entry): entry is string => typeof entry === 'string') ?? '';
        const check = compileCondition(condition);
        for (const message of check.errors)
          errors.push({
            line: arg.line,
            column: arg.column,
            message: `Rule "${name}": ${message}`,
          });
      } else if (arg.head === 'layer') {
        layers = arg.args.filter((entry): entry is string => typeof entry === 'string');
        if (layers.length === 0)
          errors.push({
            line: arg.line,
            column: arg.column,
            message: `Rule "${name}": (layer …) needs at least one quoted layer name`,
          });
      } else if (arg.head === 'severity') {
        const raw = arg.args.find((entry): entry is string => typeof entry === 'string');
        if (raw === 'error' || raw === 'warning' || raw === 'ignore') severity = raw;
        else
          errors.push({
            line: arg.line,
            column: arg.column,
            message: `Rule "${name}": unknown severity "${raw ?? ''}" (use error/warning/ignore)`,
          });
      } else if (arg.head === 'constraint') {
        const constraint = parseConstraint(arg, errors);
        if (constraint) constraints.push(constraint);
      } else {
        errors.push({
          line: arg.line,
          column: arg.column,
          message: `Unknown rule form "${arg.head}" (expected condition, constraint, layer or severity)`,
        });
      }
    }
    if (!condition)
      errors.push({
        line: node.line,
        column: node.column,
        message: `Rule "${name}" needs a (condition "…")`,
      });
    if (constraints.length === 0)
      errors.push({
        line: node.line,
        column: node.column,
        message: `Rule "${name}" needs at least one (constraint …)`,
      });
    if (name && condition && constraints.length > 0)
      rules.push({
        name,
        condition,
        constraints,
        line: node.line,
        ...(layers && layers.length > 0 ? { layers } : {}),
        ...(severity ? { severity } : {}),
      });
  }
  return { version, rules, errors };
}
