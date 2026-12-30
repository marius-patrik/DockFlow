import { documentKey } from './document-key';

/** Canonicalise document URIs inside request params. */
export function canonicaliseDocumentParams(
  documents: Map<string, { uri: string }>,
  params: unknown,
): unknown {
  if (!params || typeof params !== 'object') return params;
  const record = params as Record<string, unknown>;
  const textDocument = record.textDocument as { uri?: string } | undefined;
  if (textDocument?.uri) {
    const doc = documents.get(documentKey(textDocument.uri));
    if (doc) return { ...record, textDocument: { ...textDocument, uri: doc.uri } };
  }
  return params;
}
