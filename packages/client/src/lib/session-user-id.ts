/**
 * The signed-in user id from a session payload, or null when signed
 * out. A payload without a user is signed-out, never a crash: live
 * defect 2027-01-01, the installed native client's session query
 * resolved to a user-less payload (auth request hit the native
 * shell's dead same-origin and returned index.html) and
 * `session?.user.id` threw during render, black-shelling the app.
 */
export function sessionUserId(
  session: { user?: { id?: string | null } | null } | null | undefined,
): string | null {
  return session?.user?.id ?? null;
}
