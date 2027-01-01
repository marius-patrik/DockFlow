import { type CapturedSurface, MAX_SURFACES } from './pr-screenshots';
import { canonicalScreenshotUrl } from './screenshot-canonical';

/** Step-summary markdown for a `dev` landing capture. */
export function screenshotSummary(input: {
  repo: string;
  sha: string;
  captured: CapturedSurface[];
  omitted: string[];
}): string {
  const lines = [
    '## Dev landing screenshots',
    '',
    `Client surfaces changed by this landing batch, captured in CI at \`${input.sha.slice(0, 9)}\` (signed in as the e2e test account).`,
    '',
  ];
  for (const shot of input.captured) {
    lines.push(`### ${shot.label}`);
    if (shot.file && shot.opened) {
      const url = canonicalScreenshotUrl({
        repo: input.repo,
        branch: 'dev',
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
  return lines.join('\n');
}
