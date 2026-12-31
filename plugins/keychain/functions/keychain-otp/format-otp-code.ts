/** Group a code for display: "123 456" / "1234 5678". */
export function formatOtpCode(code: string): string {
  const half = Math.ceil(code.length / 2);
  return `${code.slice(0, half)} ${code.slice(half)}`;
}
