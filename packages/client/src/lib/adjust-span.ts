import type { AxisEdit } from '@dockflow/plugin-sheet/functions/sheet-reference-rewrite';

/**
 * Adjust one axis span [start, end] under an edit. Returns the new span,
 * or null when the span was deleted entirely. `otherStart`/`otherEnd`
 * are the span's coordinates on the other axis (band test for
 * insert/delete-cells: endpoints move only inside the band, a range
 * expands only when the band covers its whole other-axis span).
 */
export function adjustSpan(
  start: number,
  end: number,
  otherStart: number,
  otherEnd: number,
  edit: AxisEdit,
): [number, number] | null {
  const inBand = (other: number) =>
    edit.bandStart === undefined || (other >= edit.bandStart && other <= (edit.bandEnd as number));
  const coversBand =
    edit.bandStart === undefined ||
    (otherStart >= edit.bandStart && otherEnd <= (edit.bandEnd as number));
  if (edit.kind === 'insert') {
    const newStart = start >= edit.at && inBand(otherStart) ? start + edit.count : start;
    let newEnd = end;
    if (end >= edit.at) {
      if (start >= edit.at) newEnd = inBand(otherEnd) ? end + edit.count : end;
      else if (coversBand) newEnd = end + edit.count;
    }
    return [newStart, newEnd];
  }
  const deleteEnd = edit.at + edit.count - 1;
  const shift = (value: number, other: number, isStart: boolean): number | null => {
    if (!inBand(other)) return value;
    if (value < edit.at) return value;
    if (value > deleteEnd) return value - edit.count;
    // Inside the deleted band.
    if (start === end) return null;
    return isStart ? edit.at : edit.at - 1;
  };
  const newStart = shift(start, otherStart, true);
  const newEnd = shift(end, otherEnd, false);
  if (newStart === null || newEnd === null || newEnd < newStart) return null;
  return [newStart, newEnd];
}
