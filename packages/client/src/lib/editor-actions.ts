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
  ['undo', 'Undo'],
  ['redo', 'Redo'],
  ['cursorColumnSelectPageUp', 'Column select page up'],
  ['cursorColumnSelectPageDown', 'Column select page down'],
  ['toggleFindCaseSensitive', 'Toggle find case sensitive'],
  ['toggleFindWholeWord', 'Toggle find whole word'],
  ['toggleFindRegex', 'Toggle find regex'],
  ['toggleFindInSelection', 'Toggle find in selection'],
  ['togglePreserveCase', 'Toggle preserve case'],
  ['editor.action.replaceOne', 'Replace one'],
  ['editor.action.replaceAll', 'Replace all'],
  ['editor.action.selectAllMatches', 'Select all matches'],
  ['goToNextReference', 'Go to next reference'],
  ['goToPreviousReference', 'Go to previous reference'],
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
