import type { CustomXmlMap } from './content-controls';
import { normalizeXmlMappingPath } from './normalize-xml-mapping-path';

export function normalizeCustomXml(raw: unknown): CustomXmlMap {
  const out: CustomXmlMap = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [path, value] of Object.entries(raw as Record<string, unknown>).slice(0, 1000)) {
    const normalized = normalizeXmlMappingPath(path);
    if (normalized && typeof value === 'string') out[normalized] = value.slice(0, 100_000);
  }
  return out;
}
