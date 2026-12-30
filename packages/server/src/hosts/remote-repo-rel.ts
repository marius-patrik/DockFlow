import { NAME } from './remote-repos';

export function remoteRepoRel(id: string): string | null {
  if (id === 'remote:.') return '';
  if (id.startsWith('remote:')) {
    const name = id.slice('remote:'.length);
    return NAME.test(name) && name !== '.' && name !== '..' ? name : null;
  }
  if (id.startsWith('remote-clone:')) {
    const [owner, repo, ...rest] = id.slice('remote-clone:'.length).split('/');
    if (!owner || !repo || rest.length || !NAME.test(owner) || !NAME.test(repo)) return null;
    return `.dockflow/repos/${owner}/${repo}`;
  }
  return null;
}
