import type { PlanRow } from './efficiency';

export function domainOf(row: PlanRow): string {
  const text = row.name.toLowerCase();
  if (/plugin|cordis|\.data/.test(text)) return 'plugins';
  if (/database|db |db:|migration|workspace_id|rls|outbox|idempotency|uuid/.test(text))
    return 'database';
  if (/settings|preferences|appearance|highlight|localstorage/.test(text)) return 'settings';
  if (/landing|dispatch|smoke|gate|source-snippet|catalogue|plans|audit gates/.test(text))
    return 'tooling';
  if (/layout|tab|explorer|search|panel|profile/.test(text)) return 'shell';
  if (/image|vector|diagram|video|music|colour|dwg|hdr/.test(text)) return 'media';
  if (/github|oauth|ssh|invite|passkey|remote|deep link/.test(text)) return 'identity';
  if (/package|strangler|core|version/.test(text)) return 'packages';
  return 'app';
}
