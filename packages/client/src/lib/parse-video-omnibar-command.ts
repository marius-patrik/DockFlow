/** Omnibar verbs for the Video panel: "pause", "seek +30", "volume 50",
 * "rate 1.5", "next"… Returns the control action + optional value. */
export function parseVideoOmnibarCommand(
  raw: string,
): { actionId: string; value: number | null } | null {
  const text = raw.trim().toLowerCase();
  if (!text) return null;
  const seek = /^seek\s*([+-]?\d+(?:\.\d+)?)\s*s?$/.exec(text);
  if (seek) {
    const seconds = Number(seek[1]);
    return seconds < 0
      ? { actionId: 'seek-back', value: Math.abs(seconds) }
      : { actionId: 'seek-forward', value: seconds };
  }
  const volume = /^vol(?:ume)?\s+(\d{1,3})\s*%?$/.exec(text);
  if (volume) return { actionId: 'volume-set', value: Math.min(100, Number(volume[1])) / 100 };
  const rate = /^(?:rate|speed)\s+(\d+(?:\.\d+)?)\s*x?$/.exec(text);
  if (rate) return { actionId: 'rate-set', value: Math.min(4, Math.max(0.25, Number(rate[1]))) };
  const verbs: Record<string, string> = {
    play: 'play-pause',
    pause: 'play-pause',
    toggle: 'play-pause',
    stop: 'stop',
    next: 'next',
    previous: 'previous',
    prev: 'previous',
    mute: 'mute',
    unmute: 'mute',
    fullscreen: 'fullscreen',
    snapshot: 'snapshot',
    loop: 'loop',
    shuffle: 'shuffle',
    faster: 'rate-up',
    slower: 'rate-down',
    'volume up': 'volume-up',
    'volume down': 'volume-down',
  };
  const actionId = verbs[text];
  return actionId ? { actionId, value: null } : null;
}
