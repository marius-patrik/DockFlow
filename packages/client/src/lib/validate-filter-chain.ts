import { FILTER_ALLOWLIST, FILTER_ARG } from './video-extensions';

export function validateFilterChain(chain: unknown): {
  ok: boolean;
  chain: string;
  error: string | null;
} {
  if (typeof chain !== 'string' || chain.trim().length === 0)
    return { ok: false, chain: '', error: 'Filter chain is empty' };
  if (chain.length > 512) return { ok: false, chain: '', error: 'Filter chain is too long' };
  if (/[;'"`$\\<>]/.test(chain))
    return { ok: false, chain: '', error: 'Filter chain contains refused characters' };
  const parts = chain
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length === 0 || parts.length > 12)
    return { ok: false, chain: '', error: 'Filter chain must hold 1-12 filters' };
  for (const part of parts) {
    const name = (part.split('=')[0] ?? '').trim().toLowerCase();
    if (!FILTER_ALLOWLIST.has(name))
      return { ok: false, chain: '', error: `Filter "${name}" is not in the allowlist` };
    const args = part.slice(name.length + 1);
    if (part.includes('=') && !FILTER_ARG.test(args))
      return { ok: false, chain: '', error: `Filter "${name}" has refused arguments` };
  }
  return { ok: true, chain: parts.join(','), error: null };
}
