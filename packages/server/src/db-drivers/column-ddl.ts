import { assertIdent } from './assert-ident';
import { badRequest } from './bad-request';
import { COLUMN_TYPES } from './column-types';
import type { ColumnInput, Engine } from './driver-types';

export function columnDdl(
  engine: Engine,
  column: ColumnInput,
  quote: (name: string) => string,
): string {
  assertIdent(column.name, 'column');
  if (!COLUMN_TYPES[engine].includes(column.type)) {
    throw badRequest(`Type "${column.type}" is not allowed for ${engine}`);
  }
  let type = column.type;
  if (engine === 'mysql') {
    if (type === 'serial' || type === 'bigserial') type = 'bigint auto_increment';
    else if (type === 'boolean') type = 'tinyint(1)';
    else if (type === 'varchar') type = 'varchar(255)';
    else if (type === 'integer') type = 'int';
  }
  if (engine === 'sqlite') {
    if (type === 'serial') type = 'integer';
    else type = type.toUpperCase();
  }
  const parts = [quote(column.name), type];
  if (column.primaryKey) parts.push('primary key');
  else if (!column.nullable) parts.push('not null');
  if (column.default !== undefined && column.default.trim() !== '') {
    // SQL expression typed by the signed-in user in their own database
    // client; same trust level as the SQL tab.
    parts.push(`default ${column.default}`);
  }
  return parts.join(' ');
}
