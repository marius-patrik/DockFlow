/**
 * Next value for the editor view toggles (UX §20 Code editor: minimap
 * toggle + word-wrap toggle in palette/toolbar/shortcuts). The toggles
 * flip the real `editor.minimap` / `editor.wordWrap` settings, so every
 * Monaco surface follows and the choice persists per account.
 */
export function toggleEditorViewSetting(
  key: 'editor.minimap' | 'editor.wordWrap',
  current: unknown,
): boolean | 'on' | 'off' {
  if (key === 'editor.minimap') return current !== true;
  // wordWrap — every wrapping mode (on/bounded/wordWrapColumn, or the
  // unset default which resolves to on) toggles off; off toggles on.
  return current === 'off' ? 'on' : 'off';
}
