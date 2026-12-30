import { type CapturedSurface, COMMENT_MARKER, MAX_SURFACES } from './pr-screenshots';

export function screenshotComment(input: {
  repo: string;
  pr: number;
  sha: string;
  captured: CapturedSurface[];
  omitted: string[];
  artifactUrl?: string | undefined;
}): string {
  const lines = [
    COMMENT_MARKER,
    '## PR screenshots',
    '',
    `Client surfaces changed by this PR, captured in CI at \`${input.sha.slice(0, 9)}\` (signed in as the e2e test account).`,
    '',
  ];
  for (const shot of input.captured) {
    lines.push(`### ${shot.label}`);
    if (shot.file) {
      const url = `https://raw.githubusercontent.com/${input.repo}/screenshots/pr-${input.pr}/${shot.file}?v=${input.sha}`;
      lines.push(`![${shot.label}](${url})`);
    } else {
      lines.push('_Capture failed for this surface — see the workflow artifact/logs._');
    }
    if (shot.errors.length > 0)
      lines.push(`Console errors: ${shot.errors.map((e) => `\`${e.slice(0, 160)}\``).join(', ')}`);
    lines.push('');
  }
  if (input.omitted.length > 0)
    lines.push(
      `Capped at ${MAX_SURFACES} surfaces; also changed: ${input.omitted.join(', ')}.`,
      '',
    );
  if (input.artifactUrl) lines.push(`[Workflow artifact](${input.artifactUrl})`, '');
  lines.push('_Updated automatically on every push by the PR screenshots workflow._');
  return lines.join('\n');
}
