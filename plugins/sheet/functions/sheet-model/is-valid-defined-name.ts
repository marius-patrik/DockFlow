/** Excel defined-name rules: letter/_/\\ start, no cell-ref-like names. */
export function isValidDefinedName(name: string): boolean {
  return (
    /^[A-Za-z_\\][A-Za-z0-9_.?\\]*$/.test(name) &&
    !/^\$?[A-Za-z]{1,3}\$?\d+$/.test(name) &&
    !/^[Rr][0-9]+[Cc][0-9]+$/.test(name) &&
    !/^(TRUE|FALSE)$/i.test(name)
  );
}
