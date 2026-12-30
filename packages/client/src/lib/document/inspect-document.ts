import {
  type CustomProperty,
  type DocumentProperties,
  type InspectionFinding,
  type InspectionKind,
  PERSONAL_CUSTOM,
} from './backstage';
import { isRecord } from './backstage-is-record';

function walkJson(value: unknown, visit: (node: Record<string, unknown>) => void): void {
  if (Array.isArray(value)) {
    for (const item of value) walkJson(item, visit);
    return;
  }
  if (!isRecord(value)) return;
  visit(value);
  for (const child of Object.values(value)) walkJson(child, visit);
}

/**
 * Inspect Document: comments/revisions, hidden text, headers/footers,
 * custom XML and personal information actually present in this document.
 */
export function inspectDocument(
  docJson: unknown,
  properties: DocumentProperties,
  custom: CustomProperty[],
  headerFooterText = '',
): InspectionFinding[] {
  const counts: Record<InspectionKind, number> = {
    comments: 0,
    revisions: 0,
    'hidden-text': 0,
    'headers-footers': headerFooterText.trim() ? 1 : 0,
    'custom-xml': 0,
    'personal-info': 0,
  };
  walkJson(docJson, (node) => {
    if (node.type === 'comment') counts.comments += 1;
    if (node.type === 'revision') counts.revisions += 1;
    if (node.type === 'customXml' || node.type === 'custom-xml') counts['custom-xml'] += 1;
    if (node.type === 'hidden') counts['hidden-text'] += 1;
    if (isRecord(node.attrs) && node.attrs.hidden === true) counts['hidden-text'] += 1;
  });
  counts['personal-info'] =
    [properties.author, properties.manager, properties.company].filter(Boolean).length +
    custom.filter((prop) => PERSONAL_CUSTOM.test(prop.name)).length;
  return (Object.entries(counts) as [InspectionKind, number][])
    .filter(([, count]) => count > 0)
    .map(([kind, count]) => ({ kind, count }));
}
