/** Interpolate `{expression}` placeholders; unknown names stay literal. */
export function renderLogMessage(message: string, values: Record<string, string>): string {
  return message.replace(/\{([^{}]+)\}/g, (whole, name: string) =>
    Object.hasOwn(values, name.trim()) ? (values[name.trim()] ?? whole) : whole,
  );
}
