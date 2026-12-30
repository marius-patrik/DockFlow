import { atom } from './atom';
import type { BoardStackup } from './board-setup';
import { formatNumber } from './format-number';
import { list } from './list';
import { serializeSexpr } from './serialize-sexpr';
import { str } from './str';

/** KiCad `(setup (stackup …))` s-expression for the physical stackup. */
export function serializeStackup(stackup: BoardStackup): string {
  const f = formatNumber;
  const node = list(
    atom('setup'),
    list(
      atom('stackup'),
      ...stackup.entries.map((entry) =>
        list(
          atom('layer'),
          str(entry.name),
          list(atom('type'), str(entry.kind)),
          ...(entry.material ? [list(atom('material'), str(entry.material))] : []),
          list(atom('thickness'), atom(f(entry.thicknessMm))),
          ...(entry.epsilonR !== undefined
            ? [list(atom('epsilon_r'), atom(f(entry.epsilonR)))]
            : []),
          ...(entry.lossTangent !== undefined
            ? [list(atom('loss_tangent'), atom(f(entry.lossTangent)))]
            : []),
        ),
      ),
      list(atom('copper_finish'), str(stackup.copperFinish)),
      list(atom('dielectric_constraints'), atom('no')),
      list(atom('edge_connector'), atom(stackup.castellated ? 'yes' : 'none')),
      list(atom('castellated_pads'), atom(stackup.castellated ? 'yes' : 'no')),
      list(atom('edge_plating'), atom(stackup.edgePlating ? 'yes' : 'no')),
    ),
    list(atom('pad_to_mask_clearance'), atom(0)),
  );
  return serializeSexpr(node);
}
