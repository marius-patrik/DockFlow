/**
 * GitHub issue / pull-request thread management (parity slice 6,
 * .agents/notes/requirements/github.md §5-6; contract .agents/notes/plans/github-client.md).
 * Labels, assignees, milestones, reactions, comment edit/delete,
 * lock/pin, dependencies, timeline, PR edit/draft conversion.
 * Issues and PRs share the issues endpoints for labels/assignees/
 * milestone/lock/reactions, so one procedure set serves both.
 * Octokit server-side with the signed-in user's token; auto-MCP via
 * the integrations router spread in packages/server/src/trpc.ts.
 */

export { githubThreadsProcedures } from './github-threads/github-threads-procedures';
