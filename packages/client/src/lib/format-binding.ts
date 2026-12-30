function formatStroke(binding: string): string {
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
  const parts = binding.split('+').map((part) => {
    switch (part) {
      case 'mod':
        return isMac ? '⌘' : 'Ctrl';
      case 'shift':
        return isMac ? '⇧' : 'Shift';
      case 'alt':
        return isMac ? '⌥' : 'Alt';
      case 'enter':
        return '↵';
      case 'escape':
        return 'Esc';
      case 'arrowleft':
        return '←';
      case 'arrowright':
        return '→';
      case 'arrowup':
        return '↑';
      case 'arrowdown':
        return '↓';
      case 'space':
        return 'Space';
      default:
        return part.length === 1
          ? part.toUpperCase()
          : (part[0] ?? '').toUpperCase() + part.slice(1);
    }
  });
  return isMac ? parts.join('') : parts.join('+');
}

export function formatBinding(binding: string): string {
  return binding
    .split(' ')
    .map((stroke) => formatStroke(stroke))
    .join(' ');
}
