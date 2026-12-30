/**
 * GitHub client procedures (contract: .agents/notes/plans/github-client.md).
 * Migration barrel: implementation split one function/group per file
 * into packages/server/src/github/ (client, inputs, mappers, procedure groups
 * in original order); public API unchanged for importers.
 */
export { githubClient, githubConnection } from './github/github-client';
export { bodyInput, ownerRepoInput, pageInput } from './github/github-inputs';
export { mapUser } from './github/github-mappers';
export { githubProcedures } from './github/github-procedures';
export { runGithub } from './github/run-github';
