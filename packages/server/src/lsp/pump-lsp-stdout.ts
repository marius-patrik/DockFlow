import type { LspConnection } from './connection';

export async function pumpLspStdout(
  proc: ReturnType<typeof Bun.spawn>,
  connection: LspConnection,
): Promise<void> {
  const stdout = proc.stdout as ReadableStream<Uint8Array> | undefined;
  if (!stdout) return;
  const reader = stdout.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    if (value) connection.feed(value);
  }
}
