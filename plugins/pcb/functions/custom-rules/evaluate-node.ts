import type { Board } from '../board';
import type { ConditionNode, RuleItem } from './custom-rules-types';
import { propertyValue } from './property-value';

export function evaluateNode(
  node: ConditionNode,
  a: RuleItem,
  b: RuleItem | undefined,
  board: Board | undefined,
): boolean {
  switch (node.kind) {
    case 'or':
      return evaluateNode(node.left, a, b, board) || evaluateNode(node.right, a, b, board);
    case 'and':
      return evaluateNode(node.left, a, b, board) && evaluateNode(node.right, a, b, board);
    case 'not':
      return !evaluateNode(node.inner, a, b, board);
    case 'compare': {
      const item = node.side === 'A' ? a : b;
      if (!item) return false;
      const value = propertyValue(item, node.property);
      if (typeof value === 'number' && typeof node.literal === 'number') {
        switch (node.op) {
          case '==':
            return Math.abs(value - node.literal) < 1e-9;
          case '!=':
            return Math.abs(value - node.literal) >= 1e-9;
          case '<':
            return value < node.literal;
          case '<=':
            return value <= node.literal;
          case '>':
            return value > node.literal;
          default:
            return value >= node.literal;
        }
      }
      const equal = String(value).toLowerCase() === String(node.literal).toLowerCase();
      return node.op === '!=' ? !equal : equal;
    }
    case 'call': {
      const item = node.side === 'A' ? a : b;
      if (!item) return false;
      switch (node.fn) {
        case 'inNetClass':
          return item.netClass.toLowerCase() === node.arg.toLowerCase();
        case 'existsOnLayer':
          return item.layer === node.arg || item.type === 'via' || item.type === 'pad';
        case 'memberOf':
          return item.reference.toLowerCase().startsWith(node.arg.toLowerCase());
        case 'intersectsCourtyard': {
          if (!board) return item.reference === node.arg;
          const target = board.footprints.find((fp) => fp.reference === node.arg);
          if (!target) return false;
          return (
            Math.abs(item.x - target.x) <= target.courtyardWidth / 2 &&
            Math.abs(item.y - target.y) <= target.courtyardHeight / 2
          );
        }
        case 'intersectsArea': {
          if (!board) return false;
          return board.zones.some(
            (zone) =>
              (zone.name ?? '').toLowerCase() === node.arg.toLowerCase() &&
              zone.polygon.length > 0 &&
              item.x >= Math.min(...zone.polygon.map((point) => point[0])) &&
              item.x <= Math.max(...zone.polygon.map((point) => point[0])) &&
              item.y >= Math.min(...zone.polygon.map((point) => point[1])) &&
              item.y <= Math.max(...zone.polygon.map((point) => point[1])),
          );
        }
        default:
          return false;
      }
    }
  }
}
