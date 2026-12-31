export function videoContextPayload(input: {
  title: string;
  path?: string | null;
  positionSec: number;
  durationSec?: number | null;
  pipeline?: string | null;
  selection?: string | null;
}): {
  kind: 'video';
  title: string;
  text: string;
  positionSec: number;
  durationSec: number | null;
} {
  const positionSec = Math.max(0, Number.isFinite(input.positionSec) ? input.positionSec : 0);
  const durationSec =
    input.durationSec !== null &&
    input.durationSec !== undefined &&
    Number.isFinite(input.durationSec)
      ? input.durationSec
      : null;
  const lines = [
    `Video: ${input.title}`,
    input.path ? `Path: ${input.path}` : null,
    `Position: ${Math.round(positionSec)}s${durationSec !== null ? ` / ${Math.round(durationSec)}s` : ''}`,
    input.pipeline ? `Pipeline: ${input.pipeline}` : null,
    input.selection ? `Selection: ${input.selection}` : null,
  ].filter((line): line is string => line !== null);
  return { kind: 'video', title: input.title, text: lines.join('\n'), positionSec, durationSec };
}
