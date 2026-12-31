export function nextRepeatMode(mode: 'off' | 'all' | 'one'): 'off' | 'all' | 'one' {
  return mode === 'off' ? 'all' : mode === 'all' ? 'one' : 'off';
}
