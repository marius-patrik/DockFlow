/**
 * Every `editor.*` settings key resolved by
 * `resolveEditorSettingsOptions`, plus `editor.detectIndentation`
 * (consumed by the editor panel). All are theme-managed: profiles ship
 * their editor defaults as layout-layer data over these keys.
 */
export const EDITOR_SETTING_KEYS: readonly string[] = [
  'editor.fontFamily',
  'editor.fontLigatures',
  'editor.lineHeight',
  'editor.detectIndentation',
  'editor.smoothScrolling',
  'editor.scrollBeyondLastLine',
  'editor.renderWhitespace',
  'editor.renderControlCharacters',
  'editor.bracketPairColorization',
  'editor.guidesIndentation',
  'editor.guidesBracketPairs',
  'editor.stickyScroll',
  'editor.inlayHints',
  'editor.codeLens',
  'editor.hoverDelay',
  'editor.parameterHints',
  'editor.quickSuggestions',
  'editor.suggestShowSnippets',
  'editor.folding',
  'editor.showFoldingControls',
  'editor.links',
  'editor.colorDecorators',
  'editor.occurrencesHighlight',
  'editor.selectionHighlight',
  'editor.matchBrackets',
  'editor.formatOnType',
  'editor.formatOnPaste',
  'editor.cursorSmoothCaretAnimation',
  'editor.unicodeHighlightAmbiguous',
  'editor.minimapRenderCharacters',
  'editor.minimapMaxColumn',
  'editor.minimapAutohide',
];
