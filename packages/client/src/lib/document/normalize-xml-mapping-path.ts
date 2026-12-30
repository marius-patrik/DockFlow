import { str } from './content-controls-str';

/** Normalise an XML mapping path to `/segment/segment` form, or ''. */
export function normalizeXmlMappingPath(raw: unknown): string {
  const text = str(raw, 500).trim().replaceAll('.', '/');
  const segments = text
    .split('/')
    .map((segment) => segment.trim())
    .filter(Boolean);
  if (!segments.length) return '';
  if (!segments.every((segment) => /^[\p{L}_][\p{L}\p{N}_-]*$/u.test(segment))) return '';
  return `/${segments.join('/')}`;
}
