/** navigator.connection snapshot → may we download now? Unknown
 *  connection info counts as unmetered (desktop browsers omit it). */
export function connectionAllowsDownload(
  connection:
    | { saveData?: boolean; effectiveType?: string; type?: string | undefined }
    | null
    | undefined,
  unmeteredOnly: boolean,
): boolean {
  if (!unmeteredOnly) return true;
  if (!connection) return true;
  if (connection.saveData) return false;
  if (connection.type === 'cellular') return false;
  if (connection.effectiveType && ['slow-2g', '2g', '3g'].includes(connection.effectiveType)) {
    return false;
  }
  return true;
}
