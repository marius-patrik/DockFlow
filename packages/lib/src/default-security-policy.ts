/** Starter security policy offered when a repository has none. */
export function defaultSecurityPolicy(): string {
  return [
    '# Security policy',
    '',
    '## Supported versions',
    '',
    'Security fixes are applied to the latest release.',
    '',
    '## Reporting a vulnerability',
    '',
    'Please report vulnerabilities privately through GitHub private',
    'vulnerability reporting (Security tab → Report a vulnerability),',
    'rather than opening a public issue. We aim to acknowledge reports',
    'within a few days and will keep you updated on the fix.',
    '',
  ].join('\n');
}
