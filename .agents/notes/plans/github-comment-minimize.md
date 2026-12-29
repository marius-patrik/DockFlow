# Plan + contract: comment minimize/hide (slice 47)

Status: implemented 2026-12-27 (slice 47). Parity stays 171 checked /
5 open — the 5 open boxes have no GitHub API; this slice closes the
comment-moderation remainder: issue/PR comments, inline review
comments and discussion comments/replies could be created, edited,
deleted and reacted to, but not hidden (minimized) with a reason the
way GitHub's own UI allows.

## Contract

- Pure engine `packages/client/src/lib/github-comment-minimize.ts`:
  `COMMENT_MINIMIZE_CLASSIFIERS` (GitHub `ReportedContentClassifiers`:
  `SPAM ABUSE OFF_TOPIC OUTDATED DUPLICATE RESOLVED`, canonical order),
  `normalizeMinimizedReason(value)` (case/space/hyphen tolerant, junk
  → null), `mapMinimizedState(node)` → `{ isMinimized,
  minimizedReason, viewerCanMinimize }` junk-tolerant, and
  `minimizedReasonKey(classifier)` naming the i18n key suffix.
- Server state fetch `packages/server/src/github-minimized-states.ts`:
  `fetchCommentMinimizedStates(graphql, nodeIds)` batches ids 100 at a
  time through GraphQL `nodes(ids:)` with a `... on Minimizable`
  fragment; any failure yields an empty map so detail queries still
  load (state simply unknown, comments render expanded).
- Detail queries carry the state: `githubIssue` and
  `githubPullRequest` comments gain `nodeId` + minimized state;
  `githubReviewComments` items gain the state beside the existing
  `nodeId`; `githubDiscussion` comments/replies select
  `isMinimized minimizedReason viewerCanMinimize` directly.
- New procedures (auto-MCP, GraphQL, in
  `packages/server/src/github-comment-minimize.ts`, spread in `trpc.ts`):
  - `githubMinimizeComment { subjectId, classifier }` —
    `minimizeComment`, returns the normalised state.
  - `githubUnminimizeComment { subjectId }` — `unminimizeComment`,
    returns the normalised state.
  GitHub enforces who may minimize (comment author / collaborators
  with triage+); the UI offers the action only when
  `viewerCanMinimize` is true.
- Panel: shared `CommentMinimize` component
  (`packages/client/src/components/github/comment-minimize.tsx`) used by issue/PR
  threads, inline review comments and discussion comments/replies.
  A minimized comment renders collapsed — author, "hidden as
  <reason>", Show/Hide toggle to peek at the body, and Unhide when
  permitted. A non-minimized comment with permission gets a Hide
  control with a reason picker (the six classifiers).
  EN/CS/SK `repository.minimize.*` keys.
- No new dependencies, no profile special cases.
