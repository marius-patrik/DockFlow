import type { CadSimulationSelector, CadSimulationStudy } from '../../cad-types';
import { num } from './num';
import { selectNodes } from './select-nodes';
import type { Grid } from './simulation-types';

export function connectorSprings(
  grid: Grid,
  study: CadSimulationStudy,
  eMpa: number,
): Array<{ a: number; b: number; axis: number; stiffness: number }> {
  const springs: Array<{ a: number; b: number; axis: number; stiffness: number }> = [];
  const penalty = eMpa * Math.min(...grid.size) * 10;
  const link = (aSel: CadSimulationSelector, bSel: CadSimulationSelector, stiffness: number) => {
    const aNodes = selectNodes(grid, aSel);
    const bNodes = selectNodes(grid, bSel);
    const pairs = Math.min(aNodes.length, bNodes.length);
    for (let i = 0; i < pairs; i++)
      for (let axis = 0; axis < 3; axis++)
        springs.push({
          a: num(aNodes, i),
          b: num(bNodes, i),
          axis,
          stiffness: stiffness / Math.max(pairs, 1),
        });
  };
  for (const contact of study.contacts ?? []) {
    const factor =
      contact.kind === 'bonded'
        ? 1
        : contact.kind === 'shrink-fit'
          ? 2
          : contact.kind === 'sliding'
            ? 0.1
            : 0.01;
    link(contact.a, contact.b, penalty * factor);
  }
  for (const connector of study.connectors ?? []) {
    const stiffness =
      connector.kind === 'spring'
        ? (connector.stiffness ?? 1000)
        : connector.kind === 'rigid-link'
          ? penalty * 10
          : penalty;
    link(connector.a, connector.b, stiffness);
  }
  return springs;
}
