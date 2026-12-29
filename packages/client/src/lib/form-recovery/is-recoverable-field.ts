const SECRET_FIELD =
  /password|passwd|token|secret|credential|otp|pin|passkey|private[-_]?key|api[-_]?key|vault|session/i;

/**
 * A field is recoverable when its name carries no secret signal.
 * Recovery is a convenience for ordinary text (titles, bodies,
 * paths); anything that looks like a credential is never written
 * to local storage, however the form is wired.
 */
export function isRecoverableField(fieldName: string): boolean {
  return fieldName !== '' && !SECRET_FIELD.test(fieldName);
}
