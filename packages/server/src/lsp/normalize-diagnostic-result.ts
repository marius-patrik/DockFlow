/**
 * Diagnostic pull results are never null on the wire to the editor.
 *
 * Monaco's native LSP client registers a pull-diagnostic provider for
 * every model matching the server's documentSelector (absent selector
 * = every model, including ones this server does not own) and its
 * ModelDiagnosticProvider dereferences `report.kind` unguarded, so a
 * null result — unowned document, unavailable server, or a server
 * answering null — throws "Cannot read properties of null (reading
 * 'kind')" and logs "Error requesting diagnostics" per model.
 *
 * A missing report normalises to `unchanged`: Monaco then leaves the
 * model's markers alone, so push diagnostics (publishDiagnostics)
 * from this or another server survive, instead of an empty `full`
 * report clearing them. The previous result id is echoed when known
 * so the next pull stays incremental; without one Monaco re-pulls
 * full. A real `full` report keeps its items (defaulted to an array,
 * Monaco maps over it unguarded) and drops malformed related reports.
 * Non-diagnostic methods pass through untouched (null is their
 * legitimate empty answer).
 */
export function normalizeDiagnosticResult(
  method: string,
  result: unknown,
  previousResultId?: unknown,
): unknown {
  if (method === 'workspace/diagnostic') {
    return isRecord(result) && Array.isArray(result.items) ? result : { items: [] };
  }
  if (method !== 'textDocument/diagnostic') return result;
  if (isRecord(result) && result.kind === 'unchanged') return result;
  if (isRecord(result) && result.kind === 'full') {
    const related = isRecord(result.relatedDocuments)
      ? Object.fromEntries(
          Object.entries(result.relatedDocuments).flatMap(([uri, report]) =>
            isRecord(report) && report.kind === 'full'
              ? [[uri, { ...report, items: Array.isArray(report.items) ? report.items : [] }]]
              : isRecord(report) && report.kind === 'unchanged'
                ? [[uri, report]]
                : [],
          ),
        )
      : undefined;
    return {
      ...result,
      items: Array.isArray(result.items) ? result.items : [],
      ...(related ? { relatedDocuments: related } : {}),
    };
  }
  return {
    kind: 'unchanged',
    ...(typeof previousResultId === 'string' ? { resultId: previousResultId } : {}),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
