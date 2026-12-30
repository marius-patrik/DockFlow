import type { CadDesign } from '../../cad-types';
import { modelParameters } from '../model-parameters';
import { csvCell } from './csv-cell';

/** Parameters table: design parameters + every model parameter. */
export function parametersTableCsv(design: CadDesign): string {
  const lines = ['scope,name,value,unit,expression,comment,feature,field'];
  for (const parameter of design.parameters ?? []) {
    lines.push(
      [
        'design',
        parameter.name,
        parameter.value,
        parameter.unit ?? 'mm',
        parameter.expression ?? '',
        parameter.comment ?? '',
        '',
        '',
      ]
        .map(csvCell)
        .join(','),
    );
  }
  for (const parameter of modelParameters(design)) {
    lines.push(
      [
        'model',
        parameter.name,
        parameter.value,
        'mm',
        parameter.expression ?? '',
        '',
        parameter.featureName,
        parameter.field,
      ]
        .map(csvCell)
        .join(','),
    );
  }
  return `${lines.join('\n')}\n`;
}
