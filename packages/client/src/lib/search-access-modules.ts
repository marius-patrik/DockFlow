import { ACCESS_MODULES, type AccessModule } from './video-access';

export function searchAccessModules(query: string): AccessModule[] {
  const q = (query ?? '').trim().toLowerCase();
  if (!q) return ACCESS_MODULES;
  return ACCESS_MODULES.filter((m) =>
    `${m.id} ${m.label} ${m.kind} ${m.status} ${m.schemes.join(' ')}`.toLowerCase().includes(q),
  );
}
