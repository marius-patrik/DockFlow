import { type CapturedSurface, COMMENT_MARKER, MAX_SURFACES } from './pr-screenshots';
import { canonicalScreenshotUrl } from './screenshot-canonical';

export function screenshotComment(input: {
  repo: string;
  pr: number;
  branch: string;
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
    if (shot.file && shot.opened) {
      const url = canonicalScreenshotUrl({
        repo: input.repo,
        branch: input.branch,
        surfaceId: shot.id,
        sha: input.sha,
      });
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
