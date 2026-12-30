import type { CustomRuleError, DruNode, Token } from './custom-rules-types';

export function parseDruNodes(tokens: Token[], errors: CustomRuleError[]): DruNode[] {
  let pos = 0;
  const parseNode = (): DruNode | null => {
    const open = tokens[pos];
    if (!open || open.kind !== 'open') return null;
    pos++;
    const head = tokens[pos];
    if (!head || head.kind !== 'atom') {
      errors.push({
        line: open.line,
        column: open.column,
        message: 'Expected a keyword after (',
      });
      return null;
    }
    pos++;
    const node: DruNode = { head: head.value, args: [], line: open.line, column: open.column };
    for (;;) {
      const token = tokens[pos];
      if (!token) {
        errors.push({
          line: open.line,
          column: open.column,
          message: `Unclosed (${node.head} …)`,
        });
        return node;
      }
      if (token.kind === 'close') {
        pos++;
        return node;
      }
      if (token.kind === 'open') {
        const child = parseNode();
        if (child) node.args.push(child);
        else pos++;
      } else {
        node.args.push(token.value);
        pos++;
      }
    }
  };
  const nodes: DruNode[] = [];
  while (pos < tokens.length) {
    const token = tokens[pos] as Token;
    if (token.kind === 'open') {
      const node = parseNode();
      if (node) nodes.push(node);
    } else {
      errors.push({
        line: token.line,
        column: token.column,
        message: `Unexpected "${token.value}" outside a rule`,
      });
      pos++;
    }
  }
  return nodes;
}
