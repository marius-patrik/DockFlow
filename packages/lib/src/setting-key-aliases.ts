/**
 * Renamed setting keys: old name -> current name. Old names are read
 * aliases only (stored records, imported profiles, per-profile
 * snapshots); everything writes the current name. See
 * .agents/requirements/settings-cleanup.md.
 *
 * Frozen at runtime, not just `Readonly` at type level: a stray
 * mutation would silently corrupt every later migration in the
 * session and could strand stored values under retired names.
 */
export const SETTING_KEY_ALIASES: Readonly<Record<string, string>> = Object.freeze({
  'general.pinnedDockLabels': 'general.activityBarLabels',
  'general.pinnedActivityBarSide': 'general.activityBarSide',
  'pdf.defaultZoom': 'document.pdfDefaultZoom',
  'pdf.invertInDarkMode': 'document.pdfInvertInDarkMode',
  'git.blameEditorDecorationEnabled': 'git.blame.editorDecoration.enabled',
  // Duplicate settings removed 2026-12-28: one canonical key each.
  'workbench.editorShowTabs': 'workbench.editor.showTabs',
  'workbench.panelAlignment': 'workbench.panel.alignment',
  'workbench.editorActionsLocation': 'workbench.editor.editorActionsLocation',
  'workbench.walkthroughsOpenOnInstall': 'workbench.welcomePage.walkthroughs.openOnInstall',
  'workbench.statusBarVisible': 'appearance.statusbarVisible',
  // Chat renamed Agent user-visible; schema/defaults/consumers use agent.*.
  'chat.defaultModel': 'agent.defaultModel',
  'chat.systemPrompt': 'agent.systemPrompt',
  'chat.composerLayout': 'agent.composerLayout',
  'chat.sendKey': 'agent.sendKey',
  'chat.messageAlignment': 'agent.messageAlignment',
  'chat.temperature': 'agent.temperature',
  'inlineChat.enabled': 'inlineAgent.enabled',
});
