export async function pumpLspStderr(
  proc: ReturnType<typeof Bun.spawn>,
  stderrLines: string[],
  ringLines: number,
): Promise<void> {
  const stderr = proc.stderr as ReadableStream<Uint8Array> | undefined;
  if (!stderr) return;
  const reader = stderr.getReader();
  const decoder = new TextDecoder();
  let partial = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    partial += decoder.decode(value, { stream: true });
    const lines = partial.split('\n');
    partial = lines.pop() ?? '';
    for (const line of lines) {
      if (line.trim()) stderrLines.push(line);
    }
    if (stderrLines.length > ringLines) {
      stderrLines.splice(0, stderrLines.length - ringLines);
    }
  }
}
