import { get } from './mailings-get';

export function addressBlock(
  record: Record<string, string>,
  mapping: Record<string, string | null>,
  options: { company?: boolean; country?: boolean } = {},
): string {
  const name = [
    get(record, mapping, 'Title'),
    get(record, mapping, 'FirstName'),
    get(record, mapping, 'LastName'),
  ]
    .filter(Boolean)
    .join(' ');
  const cityLine = [
    get(record, mapping, 'PostalCode'),
    get(record, mapping, 'City'),
    get(record, mapping, 'State'),
  ]
    .filter(Boolean)
    .join(' ');
  return [
    name,
    options.company === false ? '' : get(record, mapping, 'Company'),
    get(record, mapping, 'Address1'),
    get(record, mapping, 'Address2'),
    cityLine,
    options.country ? get(record, mapping, 'Country') : '',
  ]
    .filter(Boolean)
    .join('\n');
}
