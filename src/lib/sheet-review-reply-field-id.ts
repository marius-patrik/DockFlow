/** DOM id of a comment's reply field — the summary focuses it. */
export function sheetReviewReplyFieldId(commentId: string): string {
  return `sheet-review-reply-${commentId}`;
}
