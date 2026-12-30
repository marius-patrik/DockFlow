/**
 * Editor-action bus: mounted code editors register a runner for their
 * panel id, so shell commands (palette, keybindings, MCP UI commands)
 * can run an editor action on a named panel without importing Monaco
 * or the panel component. Action ids are Monaco's, which are also the
 * VS Code ids (`editor.action.formatDocument`, `editor.action.rename`,
 * …) — one vocabulary across the editor, the command catalogue and
 * keybindings.json, with no translation table to drift.
 */

export type EditorActionRunner = (actionId: string) => boolean;

/**
 * Editor commands the shell registers canonically under their Monaco /
 * VS Code action ids (parity §30): [actionId, palette label]. Every id
 * is a real Monaco action, verified against the bundled monaco-editor.
 */
export const EDITOR_ACTION_COMMANDS: ReadonlyArray<readonly [string, string]> = [
  ['editor.action.formatDocument', 'Format document'],
  ['editor.action.rename', 'Rename symbol'],
  ['editor.action.revealDefinition', 'Go to definition'],
  ['editor.action.peekDefinition', 'Peek definition'],
  ['editor.action.goToReferences', 'Go to references'],
  ['editor.action.quickFix', 'Quick fix'],
  ['editor.action.commentLine', 'Toggle line comment'],
  ['editor.action.addSelectionToNextFindMatch', 'Add selection to next find match'],
  ['editor.action.selectHighlights', 'Select all occurrences'],
  ['editor.action.insertCursorAbove', 'Add cursor above'],
  ['editor.action.insertCursorBelow', 'Add cursor below'],
  ['editor.action.copyLinesDownAction', 'Copy line down'],
  ['editor.action.copyLinesUpAction', 'Copy line up'],
  ['editor.action.moveLinesDownAction', 'Move line down'],
  ['editor.action.moveLinesUpAction', 'Move line up'],
  ['editor.action.deleteLines', 'Delete line'],
  ['editor.action.blockComment', 'Toggle block comment'],
  ['editor.action.insertLineAfter', 'Insert line below'],
  ['editor.action.insertLineBefore', 'Insert line above'],
  ['editor.fold', 'Fold'],
  ['editor.unfold', 'Unfold'],
  ['editor.action.indentLines', 'Indent line'],
  ['editor.action.outdentLines', 'Outdent line'],
  ['editor.action.trimTrailingWhitespace', 'Trim trailing whitespace'],
  ['editor.action.formatSelection', 'Format selection'],
  ['editor.action.triggerSuggest', 'Trigger suggest'],
  ['editor.action.triggerParameterHints', 'Trigger parameter hints'],
  ['editor.action.showHover', 'Show hover'],
  ['editor.action.marker.next', 'Go to next problem'],
  ['editor.action.marker.prev', 'Go to previous problem'],
  ['actions.find', 'Find'],
  ['editor.action.startFindReplaceAction', 'Find and replace'],
  // editor.action.toggleWordWrap is registered separately in
  // shell-view-commands (flips the persisted editor.wordWrap setting);
  // listing it here too would double-register the command id.
  ['editor.action.gotoLine', 'Go to line'],
  ['editor.action.quickOutline', 'Go to symbol in editor'],
  ['cursorLineEndSelect', 'Select to line end'],
  ['lineBreakInsert', 'Insert line break'],
  ['editor.action.joinLines', 'Join lines'],
  ['editor.action.transposeLetters', 'Transpose letters'],
  ['editor.action.jumpToBracket', 'Jump To Bracket'],
  ['editor.action.addCommentLine', 'Add Comment Line'],
  ['editor.action.removeCommentLine', 'Remove Comment Line'],
  ['editor.foldAll', 'Fold All'],
  ['editor.unfoldAll', 'Unfold All'],
  ['editor.toggleFold', 'Toggle Fold'],
  ['editor.foldRecursively', 'Fold Recursively'],
  ['editor.unfoldRecursively', 'Unfold Recursively'],
  [
    'editor.action.insertCursorAtEndOfEachLineSelected',
    'Insert Cursor At End Of Each Line Selected',
  ],
  ['editor.action.changeAll', 'Change All'],
  ['editor.action.moveSelectionToNextFindMatch', 'Move Selection To Next Find Match'],
  ['editor.action.revealDefinitionAside', 'Reveal Definition Aside'],
  ['editor.action.goToImplementation', 'Go To Implementation'],
  ['editor.action.marker.nextInFiles', 'Next In Files'],
  ['editor.action.marker.prevInFiles', 'Prev In Files'],
  ['editor.action.smartSelect.expand', 'Expand'],
  ['editor.action.smartSelect.shrink', 'Shrink'],
  ['expandLineSelection', 'Expand Line Selection'],
  ['cursorUndo', 'Cursor Undo'],
  ['editor.action.nextMatchFindAction', 'Next Match Find'],
  ['editor.action.previousMatchFindAction', 'Previous Match Find'],
  ['editor.action.nextSelectionMatchFindAction', 'Next Selection Match Find'],
  ['editor.action.previousSelectionMatchFindAction', 'Previous Selection Match Find'],
  ['editor.action.refactor', 'Refactor'],
  ['editor.action.toggleTabFocusMode', 'Toggle Tab Focus Mode'],
  ['editor.action.inlineSuggest.trigger', 'Trigger'],
  ['editor.foldAllBlockComments', 'Fold All Block Comments'],
  ['editor.foldAllMarkerRegions', 'Fold All Marker Regions'],
  ['editor.unfoldAllMarkerRegions', 'Unfold All Marker Regions'],
  ['scrollLineUp', 'Scroll Line Up'],
  ['scrollLineDown', 'Scroll Line Down'],
  ['scrollPageUp', 'Scroll Page Up'],
  ['scrollPageDown', 'Scroll Page Down'],
  ['editor.foldAllExcept', 'Fold All Except'],
  ['editor.unfoldAllExcept', 'Unfold All Except'],
  ['editor.createFoldingRangeFromSelection', 'Create Folding Range From Selection'],
  ['editor.removeManualFoldingRanges', 'Remove Manual Folding Ranges'],
  ['cursorHome', 'Cursor Home'],
  ['cursorEnd', 'Cursor End'],
  ['cursorTop', 'Cursor Top'],
  ['cursorBottom', 'Cursor Bottom'],
  ['cursorPageUp', 'Cursor Page Up'],
  ['cursorPageDown', 'Cursor Page Down'],
  ['cursorWordLeft', 'Cursor Word Left'],
  ['cursorWordEndRight', 'Cursor Word End Right'],
  ['deleteWordLeft', 'Delete Word Left'],
  ['deleteWordRight', 'Delete Word Right'],
  ['editor.action.selectAll', 'Select All'],
  ['cursorLeftSelect', 'Cursor Left Select'],
  ['cursorRightSelect', 'Cursor Right Select'],
  ['cursorUpSelect', 'Cursor Up Select'],
  ['cursorDownSelect', 'Cursor Down Select'],
  ['cursorHomeSelect', 'Cursor Home Select'],
  ['cursorEndSelect', 'Cursor End Select'],
  ['cursorTopSelect', 'Cursor Top Select'],
  ['cursorBottomSelect', 'Cursor Bottom Select'],
  ['cursorPageUpSelect', 'Cursor Page Up Select'],
  ['cursorPageDownSelect', 'Cursor Page Down Select'],
  ['cursorWordLeftSelect', 'Cursor Word Left Select'],
  ['cursorWordEndRightSelect', 'Cursor Word End Right Select'],
  ['editor.action.setSelectionAnchor', 'Set Selection Anchor'],
  ['editor.action.selectFromAnchorToCursor', 'Select From Anchor To Cursor'],
  ['editor.action.showContextMenu', 'Show Context Menu'],
  ['editor.action.removeBrackets', 'Remove Brackets'],
  ['editor.toggleFoldRecursively', 'Toggle Fold Recursively'],
  ['editor.action.linkedEditing', 'Linked Editing'],
  ['cursorLeft', 'Cursor Left'],
  ['cursorRight', 'Cursor Right'],
  ['cursorUp', 'Cursor Up'],
  ['cursorDown', 'Cursor Down'],
  ['deleteLeft', 'Delete Left'],
  ['deleteRight', 'Delete Right'],
  ['undo', 'Undo'],
  ['redo', 'Redo'],
  ['cursorColumnSelectPageUp', 'Cursor Column Select Page Up'],
  ['cursorColumnSelectPageDown', 'Cursor Column Select Page Down'],
  ['toggleFindCaseSensitive', 'Toggle Find Case Sensitive'],
  ['toggleFindWholeWord', 'Toggle Find Whole Word'],
  ['toggleFindRegex', 'Toggle Find Regex'],
  ['toggleFindInSelection', 'Toggle Find In Selection'],
  ['togglePreserveCase', 'Toggle Preserve Case'],
  ['editor.action.replaceOne', 'Replace One'],
  ['editor.action.replaceAll', 'Replace All'],
  ['editor.action.selectAllMatches', 'Select All Matches'],
  ['goToNextReference', 'Go To Next Reference'],
  ['goToPreviousReference', 'Go To Previous Reference'],
  ['cursorColumnSelectUp', 'Cursor Column Select Up'],
  ['cursorColumnSelectDown', 'Cursor Column Select Down'],
  ['cursorColumnSelectLeft', 'Cursor Column Select Left'],
  ['cursorColumnSelectRight', 'Cursor Column Select Right'],
  ['editor.action.inPlaceReplace.up', 'Up'],
  ['editor.action.inPlaceReplace.down', 'Down'],
  ['editor.action.wordHighlight.next', 'Next'],
  ['editor.action.wordHighlight.prev', 'Prev'],
  ['editor.action.clipboardCopyAction', 'Clipboard Copy'],
  ['editor.action.clipboardCutAction', 'Clipboard Cut'],
  ['editor.action.clipboardPasteAction', 'Clipboard Paste'],
  ['editor.foldLevel1', 'Fold Level 1'],
  ['editor.foldLevel2', 'Fold Level 2'],
  ['editor.foldLevel3', 'Fold Level 3'],
  ['editor.foldLevel4', 'Fold Level 4'],
  ['editor.foldLevel5', 'Fold Level 5'],
  ['editor.foldLevel6', 'Fold Level 6'],
  ['editor.foldLevel7', 'Fold Level 7'],
  ['editor.action.peekImplementation', 'Peek Implementation'],
  ['editor.action.inlineSuggest.showNext', 'Show Next'],
  ['editor.action.inlineSuggest.showPrevious', 'Show Previous'],
  ['cursorWordPartLeft', 'Cursor Word Part Left'],
  ['cursorWordPartRight', 'Cursor Word Part Right'],
  ['cursorWordPartLeftSelect', 'Cursor Word Part Left Select'],
  ['cursorWordPartRightSelect', 'Cursor Word Part Right Select'],
  ['deleteWordPartRight', 'Delete Word Part Right'],
  ['editor.action.organizeImports', 'Organize Imports'],
  ['editor.action.autoFix', 'Auto Fix'],
  ['toggleSuggestionFocus', 'Toggle Suggestion Focus'],
  ['actions.findWithSelection', 'Find With Selection'],
  ['togglePeekWidgetFocus', 'Toggle Peek Widget Focus'],
  ['tab', 'Tab'],
  ['outdent', 'Outdent'],
  ['cancelSelection', 'Cancel Selection'],
  ['removeSecondaryCursors', 'Remove Secondary Cursors'],
  ['acceptSelectedSuggestion', 'Accept Selected Suggestion'],
  ['acceptAlternativeSelectedSuggestion', 'Accept Alternative Selected Suggestion'],
  ['cursorLineStartSelect', 'Cursor Line Start Select'],
  ['editor.action.quickCommand', 'Quick Command'],
  // next28: diff-review/accessible-view long tail (the rest of next28
  // landed with later batches; these three were still missing).
  ['editor.action.diffReview.next', 'Next change'],
  ['editor.action.diffReview.prev', 'Previous change'],
  ['editor.action.accessibleView', 'Open accessible view'],
];

const runners = new Map<string, EditorActionRunner>();

/** Register `runner` as the editor-action handler for `panelId`. */
export function registerEditorActions(panelId: string, runner: EditorActionRunner): () => void {
  runners.set(panelId, runner);
  return () => {
    if (runners.get(panelId) === runner) runners.delete(panelId);
  };
}

/**
 * Run `actionId` on the editor mounted in `panelId`. Returns false
 * when no editor is registered for the panel (or it declines the
 * action), so callers never swallow a key for a missing handler.
 */
export function runEditorAction(panelId: string | null, actionId: string): boolean {
  if (!panelId) return false;
  return runners.get(panelId)?.(actionId) ?? false;
}

/** Whether an editor is currently registered for `panelId`. */
export function hasEditorActions(panelId: string | null): boolean {
  return panelId !== null && runners.has(panelId);
}

/** The slice of a mounted Monaco editor the dispatch below needs. */
export interface EditorActionTarget {
  focus: () => void;
  getAction: (actionId: string) => { run: () => unknown } | null;
  trigger: (source: string, handlerId: string, payload?: unknown) => void;
}

/**
 * Run one listed editor command on a mounted editor. Editor actions run
 * directly; the rest of the table (core editor commands such as
 * `cursorLeft`, find-widget toggles, `undo`/`redo`, reference
 * navigation) are not `getAction` actions in Monaco — they dispatch
 * through `editor.trigger`, which resolves editor commands and the
 * command registry. Ids outside the table decline, so a key is never
 * swallowed for a command this bus does not own.
 */
export function dispatchEditorAction(
  editor: EditorActionTarget,
  actionId: string,
  reportError: (promise: Promise<unknown>) => void = () => {},
): boolean {
  if (!EDITOR_ACTION_COMMANDS.some(([id]) => id === actionId)) return false;
  editor.focus();
  const action = editor.getAction(actionId);
  if (action) {
    reportError(Promise.resolve(action.run()));
    return true;
  }
  editor.trigger('dockflow', actionId, {});
  return true;
}
