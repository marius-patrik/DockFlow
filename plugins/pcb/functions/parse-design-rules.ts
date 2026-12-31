import { childList } from './child-list';
import { childLists } from './child-lists';
import { headOf } from './head-of';
import type { DruConstraint, DruFile, DruRule } from './library-files';
import { num } from './library-files-num';
import { parseSexpr } from './parse-sexpr';
import { scalarAt } from './scalar-at';

export function parseDesignRules(text: string): DruFile {
  const root = parseSexpr(`(dru ${text})`);
  const file: DruFile = { version: 1, rules: [] };
  for (const child of root.items.slice(1)) {
    const head = headOf(child);
    if (child.kind !== 'list' || !head) continue;
    if (head === 'version') file.version = num(child, 1, 1);
    else if (head === 'rule') {
      const rule: DruRule = {
        name: scalarAt(child, 1) ?? 'unnamed',
        condition: scalarAt(childList(child, 'condition') ?? child, 1) ?? '',
        constraints: [],
      };
      const severity = scalarAt(childList(child, 'severity') ?? child, 1);
      if (severity === 'error' || severity === 'warning' || severity === 'ignore') {
        rule.severity = severity;
      }
      for (const node of childLists(child, 'constraint')) {
        const constraint: DruConstraint = { type: scalarAt(node, 1) ?? '' };
        for (const bound of ['min', 'opt', 'max'] as const) {
          const boundNode = childList(node, bound);
          if (boundNode) constraint[bound] = scalarAt(boundNode, 1) ?? '';
        }
        const rest = node.items.slice(2).filter((i) => i.kind !== 'list');
        if (rest.length) constraint.value = rest.map((i) => i.value).join(' ');
        rule.constraints.push(constraint);
      }
      file.rules.push(rule);
    }
  }
  return file;
}
