/** Actions workflow run id embedded in a check run's details URL. */
export function actionsRunIdFromDetailsUrl(url: string | null | undefined): number | null {
  if (!url) return null;
  const match = /\/actions\/runs\/(\d+)\b/.exec(url);
  return match ? Number(match[1]) : null;
}
