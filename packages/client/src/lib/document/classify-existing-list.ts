import { FORMAT_BY_EXTENSION, type RecipientSourcePlan } from './mailings-recipients';

/** Classify an existing-list file name into a merge data source. */
export function classifyExistingList(fileName: string): RecipientSourcePlan {
  const extension = fileName.trim().toLowerCase().split('.').pop() ?? '';
  const format = FORMAT_BY_EXTENSION[extension] ?? 'unknown';
  if (format === 'csv' || format === 'tsv')
    return { kind: 'existing-list', format, route: 'parse-text' };
  if (format === 'outlook-contacts')
    return {
      kind: 'existing-list',
      format,
      route: 'contacts',
      reason: 'Outlook stores are read through the contacts source, not as files.',
    };
  if (format === 'excel' || format === 'access')
    return {
      kind: 'existing-list',
      format,
      route: 'server-convert',
      reason: `${format === 'excel' ? 'Excel' : 'Access'} lists convert on the server to a recipient table; the client never parses the binary format.`,
    };
  return {
    kind: 'existing-list',
    format,
    route: 'refused',
    reason: `Unsupported recipient list "${fileName}": use CSV/TSV, Excel, Access, contacts, or a server data source.`,
  };
}
