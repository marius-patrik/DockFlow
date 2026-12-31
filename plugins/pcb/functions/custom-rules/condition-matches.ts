import type { Board } from '../board';
import { compileCondition } from './compile-condition';
import type { RuleItem } from './custom-rules-types';
import { evaluateNode } from './evaluate-node';

export function conditionMatches(
  condition: string,
  a: RuleItem,
  b?: RuleItem,
  board?: Board,
): boolean {
  const { ast } = compileCondition(condition);
  return ast ? evaluateNode(ast, a, b, board) : false;
}
