# Plan + contract: discussion comment actions (slice 45)

Status: implemented 2026-12-27 (slice 45). Parity stays 171 checked /
5 open — the 5 open boxes have no GitHub API; this slice closes the
slice-42 remainder (comment-level reactions/upvotes were discussion-only)
and adds comment edit/delete, which had no surface at all.

## Contract

- `githubDiscussion` detail query returns, for every comment and reply:
  `upvotes`, `viewerHasUpvoted`, `viewerCanUpdate`, `viewerCanDelete`,
  and `reactions` in the same `{content, count, viewerHasReacted}` shape
  as the discussion itself.
- Reactions and upvotes reuse the slice-42 procedures
  (`githubDiscussionReaction`, `githubDiscussionUpvote`) — both take a
  generic `subjectId`; the upvote mutation fragment covers `Discussion`
  and `DiscussionComment`.
- New procedures (auto-MCP, GraphQL):
  `githubUpdateDiscussionComment {commentId, body}` and
  `githubDeleteDiscussionComment {commentId}`. Body length-capped like
  comment creation; GitHub enforces authorship/permissions server-side,
  the UI only offers the actions when `viewerCanUpdate/Delete`.
- Panel: one shared reaction bar for discussion, comments and replies;
  upvote toggle on comments and replies; inline edit (textarea, save /
  cancel) and delete with confirmation where permitted. EN/CS/SK
  `repository.discussion.*` keys for the new strings.
- No new dependencies, no profile special cases.
