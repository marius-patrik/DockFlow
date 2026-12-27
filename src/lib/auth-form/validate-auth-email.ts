/** Inline email validation for the auth dialog; null means valid. */
export function validateAuthEmail(email: string): string | null {
  const trimmed = email.trim();
  if (!trimmed) return 'Enter your email address.';
  if (/\s/.test(trimmed) || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)) {
    return 'Enter an email address like name@example.com.';
  }
  return null;
}
