/**
 * GitHub client procedures (contract: .agents/requirements/github-client.md).
 * Migration barrel: implementation split one function/group per file
 * into packages/server/src/github/ (client, inputs, mappers, procedure groups
 * in original order); public API unchanged for importers.
 */
export { githubClient, githubConnection } from './github/github-client';
export { bodyInput, ownerRepoInput, pageInput } from './github/github-inputs';
export { githubProcedures } from './github/github-procedures';
export { mapUser } from './github/map-user';
export { runGithub } from './github/run-github';
