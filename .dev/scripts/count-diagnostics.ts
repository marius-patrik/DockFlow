/** Count tsc diagnostics in output (lines like `packages/client/src/x.ts(1,2): error TS1234:`). */
export function countDiagnostics(output: string): number {
  return output.match(/: error TS\d+:/g)?.length ?? 0;
}
