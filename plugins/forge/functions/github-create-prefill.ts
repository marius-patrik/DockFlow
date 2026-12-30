/**
 * Prefill for creating an issue from an issue/PR row's context menu
 * (UX §20 GitHub: create issue/PR from context). The new issue opens
 * with a follow-up title and a body that references the source thread
 * by number and URL, so the link survives even if the title is edited.
 * Localised wording is injected by the caller; this stays pure.
 */
export function githubCreatePrefill(source: {
  sourceKind: 'issue' | 'pull';
  repo: string;
  number: number;
  title: string;
  followUpTitle: (title: string) => string;
  referenceBody: (reference: string, url: string) => string;
}): { kind: 'issue'; title: string; body: string } {
  const cleanTitle = source.title.trim().replace(/\s+/g, ' ');
  const titled = source.followUpTitle(cleanTitle);
  const title = titled.length > 200 ? `${titled.slice(0, 199).trimEnd()}…` : titled;
  const url = `https://github.com/${source.repo}/${source.sourceKind === 'pull' ? 'pull' : 'issues'}/${source.number}`;
  return {
    kind: 'issue',
    title,
    body: `${source.referenceBody(`#${source.number}`, url)}\n\n`,
  };
}
