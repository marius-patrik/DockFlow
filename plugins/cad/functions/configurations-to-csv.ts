import type { CadDesign } from '../cad-types';
import { csvCell } from './history-csv-cell';

/**
 * Design-table CSV: one row per configuration, columns
 * name,partNumber, then one column per parameter, plus
 * `suppressed` (semicolon-separated feature ids).
 */
export function configurationsToCsv(document: CadDesign): string {
  const parameterNames = (document.parameters ?? []).map((p) => p.name);
  const lines = [['name', 'partNumber', ...parameterNames, 'suppressed'].map(csvCell).join(',')];
  for (const configuration of document.configurations ?? []) {
    lines.push(
      [
        configuration.name,
        configuration.partNumber ?? '',
        ...parameterNames.map((name) =>
          configuration.parameterValues?.[name] === undefined
            ? ''
            : String(configuration.parameterValues[name]),
        ),
        (configuration.suppressedFeatureIds ?? []).join(';'),
      ]
        .map(csvCell)
        .join(','),
    );
  }
  return `${lines.join('\n')}\n`;
}
