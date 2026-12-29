# Plan + contract: PR review comment actions (slice 46)

Status: implemented 2026-12-27 (slice 46). Parity stays 171 checked /
5 open — the 5 open boxes have no GitHub API; this slice closes the
inline-review-comment remainder: comments could be created, replied to,
resolved and applied as suggestions (slices 2/43), but not edited,
deleted or reacted to, unlike issue/discussion/commit comments.

## Contract

- Pure engine `packages/client/src/lib/github-review-threads.ts` additions:
  `REVIEW_COMMENT_REACTIONS` (REST contents `+1 -1 laugh hooray
  confused heart rocket eyes` with emoji, canonical order),
  `normalizeReviewCommentReactions(summary)` mapping the REST
  `reactions` summary object (`total_count`, `+1`, …) to ordered
  `{content, emoji, count}` rows, junk-tolerant, and
  `isOwnReviewComment(authorLogin, viewerLogin)` (case-insensitive,
  null-safe) gating edit/delete in the UI.
- `githubReviewComments` detail query additionally returns per comment:
  `nodeId`, `updatedAt`, `reactions` (normalised rows) and top-level
  `viewerLogin` (from the connected identity; null when unknown, so
  edit/delete simply do not offer).
- New procedures (auto-MCP, REST, in `github-review-threads.ts`):
  - `githubUpdateReviewComment {owner, repo, commentId, body}` —
    `pulls.updateReviewComment`, body capped like creation.
  - `githubDeleteReviewComment {owner, repo, commentId}` —
    `pulls.deleteReviewComment`.
  - `githubReviewCommentReaction {owner, repo, commentId, content,
    add}` — add via `reactions.createForPullRequestReviewComment`;
    remove lists the viewer's reactions on the comment
    (`reactions.listForPullRequestReviewComment`) and deletes the
    matching one (`reactions.deleteForPullRequestReviewComment`);
    removing a reaction the viewer never made is a plain no-op result
    (`removed: false`), never an error.
  GitHub enforces authorship/permissions server-side; the UI offers
  edit/delete only on the viewer's own comments.
- Panel: each inline review comment and reply gets a reaction bar
  (8 contents, counts, click toggles add/remove — viewer state is not
  in the REST summary, so the toggle tracks the last action locally
  per comment until refetch) plus Edit (inline composer seeded with
  the body, save/cancel) and Delete (confirmation) on own comments.
  EN/CS/SK `repository.thread.*` keys for the new strings.
- No new dependencies, no profile special cases.
