import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';

export function templateError(
  template: unknown,
  placeholder: string,
  label: string,
): string | null {
  if (typeof template !== 'string' || template.length === 0 || template.length > 2048)
    return `${label} template is missing or too long`;
  if (!template.includes(placeholder)) return `${label} template must contain ${placeholder}`;
  const probe = template.replaceAll(placeholder, 'probe').replaceAll('{year}', '2000');
  let url: URL;
  try {
    url = new URL(probe);
  } catch (error) {
    ignoreCaughtError(
      'validate extension url template',
      error,
      'an unparseable URL is the invalid-input outcome',
    );
    return `${label} template is not a valid URL`;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:')
    return `${label} template must be http(s)`;
  if (url.username || url.password) return `${label} template must not embed credentials`;
  return null;
}
