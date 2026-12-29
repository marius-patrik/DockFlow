/**
 * Canonical language-pack payload (PLAN row 75, plan §3/§8.1): the
 * payload is `translations/*.i18n.json` `contents` — modules are
 * namespaces `dockflow/<namespace>`, message keys are the stable dotted
 * i18n keys unchanged. Namespace = first key segment, sanitised;
 * segment-less keys land in `shell`. Form follows function.
 */
export function canonicalNamespaceForKey(key: string): string {
  const segment = key.split('.')[0]?.trim().toLowerCase() ?? '';
  const clean = segment.replace(/[^a-z0-9-]/g, '-').replace(/^-+|-+$/g, '');
  return clean || 'shell';
}
