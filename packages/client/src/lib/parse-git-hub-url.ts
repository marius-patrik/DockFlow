import { GITHUB_DOTCOM } from '@dockflow/lib/github-enterprise';
import { type GitHubRoute, REPO_TABS, RESERVED_PROFILE_SEGMENTS } from '@dockflow/lib/github-route';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { connectedHost } from './github-route-connected-host';

/**
 * Parse a URL for the connected host into an in-app route: github.com
 * (plus api.github.com / gist.github.com) by default, or the account's
 * GHES hostname (web paths, `/api/v3/repos/...`, `/gist/...`) when given.
 */
export function parseGitHubUrl(raw: string, hostname?: string | null): GitHubRoute | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch (error) {
    ignoreCaughtError('parse github url', error, 'an unparseable URL is the invalid-input outcome');
    return null;
  }
  const host = connectedHost(hostname);
  const urlHost = url.port ? `${url.hostname}:${url.port}` : url.hostname;
  const parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
  const apiParts =
    host === GITHUB_DOTCOM && url.hostname === 'api.github.com'
      ? parts
      : host !== GITHUB_DOTCOM && urlHost === host && parts[0] === 'api' && parts[1] === 'v3'
        ? parts.slice(2)
        : null;
  if (apiParts) {
    // /repos/{owner}/{repo}/issues|pulls/{number}
    if (apiParts[0] === 'repos' && apiParts.length >= 3) {
      const repo = `${apiParts[1]}/${apiParts[2]}`;
      const number = Number(apiParts[4]);
      if (apiParts[3] === 'issues' && Number.isInteger(number) && number > 0)
        return { kind: 'issue', repo, number };
      if (apiParts[3] === 'pulls' && Number.isInteger(number) && number > 0)
        return { kind: 'pull', repo, number };
      return { kind: 'repo', repo, tab: 'overview' };
    }
    return null;
  }
  if (host !== GITHUB_DOTCOM && urlHost === host && parts[0] === 'gist') {
    // GHES gists live at HOST/gist/{user}/{id} (no gist subdomain).
    const id = parts[parts.length - 1];
    if (id && parts.length >= 3) return { kind: 'gist', id };
    if (id && parts.length === 2 && /^[0-9a-f]{16,}$/i.test(id)) return { kind: 'gist', id };
    return { kind: 'gists' };
  }
  if (host === GITHUB_DOTCOM && url.hostname === 'gist.github.com') {
    // /{user}/{id} (or bare /{id}); the id is the last path segment.
    const id = parts[parts.length - 1];
    if (id && parts.length >= 2) return { kind: 'gist', id };
    // Anonymous gists live at gist.github.com/{id}; a lone username is a list.
    if (id && /^[0-9a-f]{16,}$/i.test(id)) return { kind: 'gist', id };
    return { kind: 'gists' };
  }
  const webHosts = host === GITHUB_DOTCOM ? ['github.com', 'www.github.com'] : [host];
  if (!webHosts.includes(urlHost)) return null;
  if (parts.length === 1 && parts[0] === 'notifications') return { kind: 'notifications' };
  if (parts[0] === 'explore' || parts[0] === 'trending')
    return { kind: 'explore', section: 'trending' };
  if (parts[0] === 'topics')
    return parts[1]
      ? { kind: 'search', query: `topic:${parts[1]}`, type: 'repositories' }
      : { kind: 'explore', section: 'topics' };
  if (parts[0] === 'marketplace') return { kind: 'explore', section: 'marketplace' };
  // Account settings pages route to the in-app account view.
  if (
    parts[0] === 'settings' &&
    ['keys', 'emails', 'blocked_users', 'sponsors', 'profile'].includes(parts[1] ?? '')
  )
    return { kind: 'account' };
  if (parts.length === 1 && parts[0] === 'search')
    return {
      kind: 'search',
      query: url.searchParams.get('q') ?? undefined,
      type: url.searchParams.get('type') ?? undefined,
    };
  if (parts[0] === 'gists') {
    // github.com/gists is not a real page, but pasted links use it; a
    // trailing segment is treated as a gist id.
    return parts[1] ? { kind: 'gist', id: parts[1] } : { kind: 'gists' };
  }
  // Project URLs: /users/<login>/projects/<n>, /orgs/<org>/projects/<n>,
  // and the list forms without a number.
  if ((parts[0] === 'users' || parts[0] === 'orgs') && parts[1] && parts[2] === 'projects') {
    const number = Number(parts[3]);
    if (Number.isInteger(number) && number > 0) return { kind: 'project', owner: parts[1], number };
    return { kind: 'projects', scope: 'owner', owner: parts[1] };
  }
  if (parts[0] === 'orgs' && parts[1]) return { kind: 'org', org: parts[1] };
  if (parts.length === 1 && parts[0] === 'orgs') return { kind: 'orgs' };
  // A lone segment is a user profile, unless it is a reserved GitHub path.
  if (parts.length === 1)
    return RESERVED_PROFILE_SEGMENTS.has(parts[0] ?? '')
      ? null
      : { kind: 'profile', login: parts[0] ?? '' };
  if (parts.length < 2) return null;
  const repo = `${parts[0]}/${parts[1]}`;
  const section = parts[2] ?? '';
  const number = Number(parts[3]);
  if (section === 'issues' && Number.isInteger(number) && number > 0)
    return { kind: 'issue', repo, number };
  if (section === 'pull' && Number.isInteger(number) && number > 0)
    return { kind: 'pull', repo, number };
  if (section === 'discussions' && Number.isInteger(number) && number > 0)
    return { kind: 'discussion', repo, number };
  if (section === 'blob' && parts.length >= 5) {
    const lineMatch = /^#L(\d+)/.exec(url.hash);
    const line = lineMatch ? Number(lineMatch[1]) : undefined;
    return {
      kind: 'file',
      repo,
      ref: parts[3],
      path: parts.slice(4).join('/'),
      ...(line && line > 0 ? { line } : {}),
    };
  }
  if (section === 'tree' && parts.length >= 4) return { kind: 'repo', repo, tab: 'files' };
  const tab = REPO_TABS[section];
  if (tab) return { kind: 'repo', repo, tab };
  return { kind: 'repo', repo, tab: 'overview' };
}
