import { num } from './num';
import { spiceNode } from './spice-node';
import type { SimAnalysis } from './spice-types';

export function analysisDirective(analysis: SimAnalysis): string {
  switch (analysis.kind) {
    case 'op':
      return '.op';
    case 'dc':
      return `.dc ${analysis.source} ${num(analysis.start)} ${num(analysis.stop)} ${num(analysis.step)}`;
    case 'ac':
      return `.ac ${analysis.sweep} ${analysis.points} ${num(analysis.startFreq)} ${num(analysis.stopFreq)}`;
    case 'tran':
      return `.tran ${num(analysis.step)} ${num(analysis.stop)} ${num(analysis.start ?? 0)}${analysis.uic ? ' uic' : ''}`;
    case 'noise':
      return `.noise v(${spiceNode(analysis.output)}) ${analysis.source} ${analysis.sweep} ${analysis.points} ${num(analysis.startFreq)} ${num(analysis.stopFreq)}`;
    case 'tf':
      return `.tf v(${spiceNode(analysis.output)}) ${analysis.source}`;
    case 'pz':
      return `.pz ${spiceNode(analysis.outPos)} ${spiceNode(analysis.outNeg)} ${spiceNode(analysis.inPos)} ${spiceNode(analysis.inNeg)} vol pz`;
    case 'disto':
      return `.disto ${analysis.sweep} ${analysis.points} ${num(analysis.startFreq)} ${num(analysis.stopFreq)}`;
  }
}
