/** BCP-47-ish: primary subtag plus optional region/script subtags. */
export function isValidLanguageTag(tag: unknown): boolean {
  return typeof tag === 'string' && /^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(tag.trim());
}
