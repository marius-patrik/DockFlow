import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { useMemo } from 'react';
import { Diff, Hunk, parseDiff } from 'react-diff-view';

/** Synthesise a single-hunk unified diff from old/new text (LCS lines). */
function unifiedDiff(path: string, oldText: string, newText: string): string {
  const oldLines = oldText ? oldText.replace(/\n$/, '').split('\n') : [];
  const newLines = newText ? newText.replace(/\n$/, '').split('\n') : [];
  const body: string[] = [];
  if (oldLines.length * newLines.length > 400_000) {
    for (const line of oldLines) body.push(`-${line}`);
    for (const line of newLines) body.push(`+${line}`);
  } else {
    const dp: number[][] = Array.from({ length: oldLines.length + 1 }, () =>
      new Array<number>(newLines.length + 1).fill(0),
    );
    const at = (i: number, j: number): number => dp[i]?.[j] ?? 0;
    for (let i = oldLines.length - 1; i >= 0; i--) {
      const row = dp[i];
      if (!row) continue;
      for (let j = newLines.length - 1; j >= 0; j--) {
        row[j] =
          oldLines[i] === newLines[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
      }
    }
    let i = 0;
    let j = 0;
    while (i < oldLines.length && j < newLines.length) {
      if (oldLines[i] === newLines[j]) {
        body.push(` ${oldLines[i]}`);
        i++;
        j++;
      } else if ((dp[i + 1]?.[j] ?? 0) >= (dp[i]?.[j + 1] ?? 0)) {
        body.push(`-${oldLines[i]}`);
        i++;
      } else {
        body.push(`+${newLines[j]}`);
        j++;
      }
    }
    while (i < oldLines.length) body.push(`-${oldLines[i++]}`);
    while (j < newLines.length) body.push(`+${newLines[j++]}`);
  }
  return [
    `--- a/${path}`,
    `+++ b/${path}`,
    `@@ -1,${oldLines.length} +1,${newLines.length} @@`,
    ...body,
    '',
  ].join('\n');
}

export function DiffContent({
  path,
  oldText,
  newText,
}: {
  path: string;
  oldText: string;
  newText: string;
}) {
  const parsed = useMemo(() => {
    try {
      const [file] = parseDiff(unifiedDiff(path, oldText, newText));
      return file && file.hunks.length > 0 ? file : null;
    } catch (error) {
      ignoreCaughtError(
        'parse message diff',
        error,
        'an unparseable diff falls back to the plain text view',
      );
      return null;
    }
  }, [path, oldText, newText]);
  if (!parsed) {
    return (
      <div className="flex flex-col gap-1 text-xs">
        <span className="font-mono text-muted-foreground">{path}</span>
        <pre className="max-h-72 overflow-auto rounded-md bg-muted/40 p-2 font-mono whitespace-pre-wrap">
          {newText}
        </pre>
      </div>
    );
  }
  return (
    <div className="overflow-x-auto rounded-md border border-border/70 text-xs">
      <div className="border-b border-border/70 bg-muted/40 px-2.5 py-1 font-mono text-caption text-muted-foreground">
        {path}
      </div>
      <Diff viewType="unified" diffType={parsed.type} hunks={parsed.hunks}>
        {(hunks) => hunks.map((hunk) => <Hunk key={hunk.content} hunk={hunk} />)}
      </Diff>
    </div>
  );
}
