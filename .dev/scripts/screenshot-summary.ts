import { devScreenshotPrefix } from './dev-screenshot-prefix';
import { type CapturedSurface, MAX_SURFACES } from './pr-screenshots';

/** Step-summary markdown for a `dev` landing capture. */
export function screenshotSummary(input: {
  repo: string;
  sha: string;
  captured: CapturedSurface[];
  omitted: string[];
}): string {
  const prefix = devScreenshotPrefix(input.sha);
  const lines = [
    '## Dev landing screenshots',
    '',
    `Client surfaces changed by this landing batch, captured in CI at \`${input.sha.slice(0, 9)}\` (signed in as the e2e test account).`,
    '',
  ];
  for (const shot of input.captured) {
    lines.push(`### ${shot.label}`);
    if (shot.file) {
      const url = `https://raw.githubusercontent.com/${input.repo}/screenshots/${prefix}/${shot.file}?v=${input.sha}`;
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
