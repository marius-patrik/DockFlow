import { parseWebVtt } from './parse-web-vtt';

export function validateCaptions(input: string, durationSeconds?: number) {
  const cues = parseWebVtt(input);
  const problems: string[] = [];
  if (!cues.length) problems.push('No caption cues found.');
  cues.forEach((cue, index) => {
    if (cue.endSeconds <= cue.startSeconds)
      problems.push(`Cue ${index + 1} ends before it starts.`);
    if (!cue.text) problems.push(`Cue ${index + 1} has no text.`);
    const previous = cues[index - 1];
    if (previous && cue.startSeconds < previous.startSeconds) {
      problems.push(`Cue ${index + 1} is out of order.`);
    }
  });
  const covered = cues.reduce(
    (total, cue) => total + Math.max(0, cue.endSeconds - cue.startSeconds),
    0,
  );
  const coveragePercent =
    durationSeconds && durationSeconds > 0
      ? Math.min(100, Math.round((covered / durationSeconds) * 100))
      : null;
  return { cues, problems, coveragePercent, valid: problems.length === 0 };
}
