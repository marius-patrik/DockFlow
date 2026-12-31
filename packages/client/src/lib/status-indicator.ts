/** Status indicator descriptor: icon + label always, colour is an
 * accent only — colour-blind safe by construction. */
export function statusIndicator(state: 'playing' | 'paused' | 'buffering' | 'error' | 'ended'): {
  icon: string;
  label: string;
} {
  switch (state) {
    case 'playing':
      return { icon: 'play', label: 'Playing' };
    case 'paused':
      return { icon: 'pause', label: 'Paused' };
    case 'buffering':
      return { icon: 'loader', label: 'Buffering' };
    case 'error':
      return { icon: 'alert', label: 'Error' };
    case 'ended':
      return { icon: 'check', label: 'Ended' };
  }
}
