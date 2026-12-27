export const mapThreadRef = (issue: {
  number: number;
  title: string;
  state: string;
  html_url: string;
  repository_url?: string;
}) => ({
  number: issue.number,
  title: issue.title,
  state: issue.state,
  url: issue.html_url,
  repoFullName: issue.repository_url?.split('/repos/')[1] ?? null,
});
