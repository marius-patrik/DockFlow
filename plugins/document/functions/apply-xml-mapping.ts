import { collectXmlMappings } from './collect-xml-mappings';
import type { CustomXmlMap } from './content-controls';
import { normalizeCustomXml } from './content-controls-normalize-custom-xml';
import { resolveXmlMappings } from './resolve-xml-mappings';

export function applyXmlMapping(
  doc: unknown,
  customXml: unknown,
  direction: 'to-controls' | 'to-xml',
): { doc: unknown; customXml: CustomXmlMap; applied: string[] } {
  if (direction === 'to-xml') {
    const collected = collectXmlMappings(doc);
    return {
      doc,
      customXml: { ...normalizeCustomXml(customXml), ...collected },
      applied: Object.keys(collected),
    };
  }
  const { doc: next, applied } = resolveXmlMappings(doc, customXml);
  return { doc: next, customXml: normalizeCustomXml(customXml), applied };
}
