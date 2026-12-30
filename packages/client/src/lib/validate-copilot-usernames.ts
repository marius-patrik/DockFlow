export function validateCopilotUsernames(usernames: string[]): string | null {
  const cleaned = usernames.map((name) => name.trim()).filter(Boolean);
  if (!cleaned.length) return 'At least one username is required.';
  if (cleaned.length > 100) return 'At most 100 usernames per request.';
  const invalid = cleaned.find((name) => !/^[A-Za-z0-9-]+$/.test(name));
  return invalid ? `"${invalid}" is not a valid GitHub login.` : null;
}
