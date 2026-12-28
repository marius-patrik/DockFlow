import path from 'node:path';
import { WIKI_ROOT } from './wiki-constants';

export function wikiCloneDir(userId: string, owner: string, repo: string): string {
  const safeUser = userId.replace(/[^A-Za-z0-9_-]/g, '_');
  return path.join(WIKI_ROOT, safeUser, owner, `${repo}.wiki`);
}
