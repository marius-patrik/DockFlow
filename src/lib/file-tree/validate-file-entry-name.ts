const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;

/** Inline create/rename validation; returns a user-facing error or null when valid. */
export function validateFileEntryName(name: string): string | null {
  const value = name.trim();
  if (!value) return 'Name is required.';
  if (value === '.' || value === '..') return 'Name cannot be "." or "..".';
  if (/[/\\]/.test(value)) return 'Name cannot contain a path separator.';
  // biome-ignore lint/suspicious/noControlCharactersInRegex: rejecting control characters is the point
  if (/[\u0000-\u001f\u007f]/.test(value)) return 'Name cannot contain control characters.';
  if (/[. ]$/.test(value)) return 'Name cannot end with a dot or space.';
  if (RESERVED.test(value)) return `"${value}" is a reserved device name.`;
  if (new TextEncoder().encode(value).length > 255) return 'Name is longer than 255 bytes.';
  return null;
}
