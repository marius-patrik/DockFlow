/**
 * Body for a discussion recreated from an issue. GitHub has no
 * convert-issue-to-discussion API, so attribution and the original
 * thread link are carried explicitly.
 */
export function convertedDiscussionBody(input: {
  issueUrl: string;
  authorLogin: string | null;
  body: string;
  commentCount: number;
}): string {
  const author = input.authorLogin ? `@${input.authorLogin}` : 'the original author';
  const lines = [
    `Converted from ${input.issueUrl} (opened by ${author}).`,
    '',
    input.body.trim() || '_No description provided._',
  ];
  if (input.commentCount > 0) {
    lines.push(
      '',
      `---`,
      '',
      `The original issue has ${input.commentCount} comment${input.commentCount === 1 ? '' : 's'}; see ${input.issueUrl} for the full thread.`,
    );
  }
  return lines.join('\n');
}
