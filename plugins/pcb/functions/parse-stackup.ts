import type { BoardStackup, StackupEntry } from './board-setup';
import { childList } from './child-list';
import { childLists } from './child-lists';
import { headOf } from './head-of';
import { parseSexpr } from './parse-sexpr';
import { scalarAt } from './scalar-at';
import type { SList } from './sexpr';

export function parseStackup(text: string): BoardStackup {
  const root = parseSexpr(text);
  const setupNode = headOf(root) === 'setup' ? root : childList(root, 'setup');
  const stackupNode = setupNode ? childList(setupNode, 'stackup') : undefined;
  if (!stackupNode) throw new Error('No (setup (stackup …)) node found');
  const num = (node: SList | undefined, index: number) =>
    Number(node && scalarAt(node, index)) || 0;
  const entries: StackupEntry[] = childLists(stackupNode, 'layer').map((layer) => {
    const kind = (scalarAt(childList(layer, 'type') ?? layer, 1) ??
      'dielectric') as StackupEntry['kind'];
    const epsilonR = childList(layer, 'epsilon_r');
    const lossTangent = childList(layer, 'loss_tangent');
    return {
      kind: ['copper', 'dielectric', 'mask', 'silk', 'paste'].includes(kind) ? kind : 'dielectric',
      name: scalarAt(layer, 1) ?? '',
      ...(scalarAt(childList(layer, 'material') ?? layer, 1)
        ? { material: scalarAt(childList(layer, 'material') as SList, 1) as string }
        : {}),
      thicknessMm: num(childList(layer, 'thickness'), 1),
      ...(epsilonR ? { epsilonR: num(epsilonR, 1) } : {}),
      ...(lossTangent ? { lossTangent: num(lossTangent, 1) } : {}),
    };
  });
  const yes = (head: string) => scalarAt(childList(stackupNode, head) ?? stackupNode, 1) === 'yes';
  return {
    entries,
    copperFinish: scalarAt(childList(stackupNode, 'copper_finish') ?? stackupNode, 1) ?? 'None',
    maskColour: 'Green',
    silkColour: 'White',
    edgePlating: yes('edge_plating'),
    castellated: yes('castellated_pads'),
  };
}
