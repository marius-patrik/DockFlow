/** Context-bus body for a track/queue send (kind 'text'). */
export function musicContextBody(input: {
  title: string;
  artist: string;
  album?: string | undefined;
  queue?: { title: string; artist: string }[];
  contextLabel?: string | undefined;
}): { label: string; body: string } {
  const lines = [
    `Track: ${input.artist ? `${input.artist} — ` : ''}${input.title}`,
    ...(input.album ? [`Album: ${input.album}`] : []),
    ...(input.contextLabel ? [`Context: ${input.contextLabel}`] : []),
  ];
  if (input.queue && input.queue.length > 1) {
    lines.push(
      '',
      'Queue:',
      ...input.queue
        .slice(0, 50)
        .map(
          (item, index) => `${index + 1}. ${item.artist ? `${item.artist} — ` : ''}${item.title}`,
        ),
    );
  }
  return { label: `Music: ${input.title}`, body: lines.join('\n') };
}
