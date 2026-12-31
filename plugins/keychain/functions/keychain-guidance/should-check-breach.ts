/** Short passwords are strength-meter territory; breach-check real candidates. */
export function shouldCheckBreach(password: string): boolean {
  return password.length >= 4;
}
