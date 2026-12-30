import type { CadParameter } from '../cad-types';
import { csvCell } from './history-csv-cell';

/** Parameters CSV: name,value,unit,expression,comment,favourite. */
export function parametersToCsv(parameters: CadParameter[]): string {
  const lines = ['name,value,unit,expression,comment,favourite'];
  for (const parameter of parameters) {
    lines.push(
      [
        parameter.name,
        String(parameter.value),
        parameter.unit ?? 'mm',
        parameter.expression ?? '',
        parameter.comment ?? '',
        parameter.favourite ? 'yes' : '',
      ]
        .map(csvCell)
        .join(','),
    );
  }
  return `${lines.join('\n')}\n`;
}
