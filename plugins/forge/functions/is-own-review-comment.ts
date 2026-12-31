/** Edit/delete gate: only the viewer's own comments (case-insensitive). */
export function isOwnReviewComment(
  authorLogin: string | null | undefined,
  viewerLogin: string | null | undefined,
): boolean {
  if (!authorLogin || !viewerLogin) return false;
  return authorLogin.toLowerCase() === viewerLogin.toLowerCase();
}
