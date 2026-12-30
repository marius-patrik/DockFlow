/* Renderer status ------------------------------------------------------- */

export function rendererStatus(input: {
  surface: 'browser' | 'pip' | 'tauri';
  hardwareDecode?: boolean | null | undefined;
}) {
  const labels = {
    browser: 'Browser video surface',
    pip: 'Picture-in-picture surface',
    tauri: 'Tauri native renderer',
  } as const;
  return {
    surface: input.surface,
    label: labels[input.surface],
    hardwareDecode:
      input.hardwareDecode === true
        ? 'hardware'
        : input.hardwareDecode === false
          ? 'software'
          : 'unknown',
    note:
      input.surface === 'tauri'
        ? 'Native renderer; codec set depends on platform media stack.'
        : 'Browser renderer; codec set depends on browser media stack.',
  };
}
