import type { CadParameter, CadParameterUnit } from '../cad-types';
import { PARAMETER_UNITS } from './history';
import { parseCsvRows } from './parse-csv-rows';

export function parametersFromCsv(text: string): CadParameter[] {
  const rows = parseCsvRows(text);
  if (rows.length === 0) throw new Error('parameter CSV is empty');
  const header = rows[0]!.map((cell) => cell.trim().toLowerCase());
  const column = (name: string) => header.indexOf(name);
  if (column('name') < 0 || column('value') < 0) {
    throw new Error('parameter CSV needs name and value columns');
  }
  const parameters: CadParameter[] = [];
  for (const row of rows.slice(1)) {
    const get = (name: string) => (column(name) >= 0 ? (row[column(name)] ?? '').trim() : '');
    const name = get('name');
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) {
      throw new Error(`parameter CSV: invalid parameter name "${name}"`);
    }
    const value = Number(get('value'));
    if (!Number.isFinite(value)) {
      throw new Error(`parameter CSV: ${name} value "${get('value')}" is not a number`);
    }
    const unit = get('unit') as CadParameterUnit;
    parameters.push({
      name,
      value,
      unit: PARAMETER_UNITS.includes(unit) ? unit : 'mm',
      expression: get('expression') || undefined,
      comment: get('comment') || undefined,
      favourite: ['yes', 'true', '1'].includes(get('favourite').toLowerCase()) || undefined,
    });
  }
  return parameters;
}
