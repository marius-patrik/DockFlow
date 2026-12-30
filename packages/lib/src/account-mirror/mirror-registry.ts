/**
 * Local-storage mirror registry (PLAN row 6 audit).
 *
 * Every base key the client/lib/plugins persist through the
 * account-scoped mirror (or a raw audited call) is classified here
 * exactly once; the audit gate test enumerates literal and
 * const-defined keys from source and fails on any key missing from
 * this registry, so a new persisted key cannot land unclassified.
 *
 * Categories:
 * - postgres: a Postgres copy is authoritative and syncs (settings
 *   router `user_settings`; clipboard sync). The local copy is a
 *   mirror only.
 * - account-scoped-local: scoped per server+account by
 *   read/write/removeScopedMirror, with NO Postgres mirror recorded
 *   as of this audit. This is the named remainder of row 6: these
 *   keys are leak-safe across accounts but do not follow the
 *   account to another device until a mirror is wired per key.
 * - device: install/device state that must exist before or across
 *   accounts (remote-server registry defines the server scope,
 *   known host keys, language packs, native-update seed/rollback,
 *   music device identity). Never account-scoped, never synced.
 * - session: transient per-tab hand-off state.
 * - sensitive-local: credentials/cookies/permissions. Account-scoped
 *   locally and deliberately never mirrored to Postgres.
 */
export type MirrorCategory =
  'postgres' | 'account-scoped-local' | 'device' | 'session' | 'sensitive-local';

export const MIRROR_REGISTRY: Readonly<Record<string, MirrorCategory>> = {
  'blender.layoutSettings': 'account-scoped-local',
  'blender.workspaceLayout': 'account-scoped-local',
  'cad-offline-queue': 'account-scoped-local',
  'dockflow-agent': 'account-scoped-local',
  'dockflow-agent-attachments-v1': 'account-scoped-local',
  'dockflow-browser-cookies': 'sensitive-local',
  'dockflow-browser-session': 'session',
  'dockflow.pendingDeepLinks': 'session',
  'dockflow-browser-sidebar': 'account-scoped-local',
  'dockflow-browser-site-permissions': 'sensitive-local',
  'dockflow-browser-site-zoom': 'account-scoped-local',
  'dockflow-chat-drafts-v1': 'account-scoped-local',
  'dockflow-chat-sidebar': 'account-scoped-local',
  'dockflow-chat-sidebar-width': 'account-scoped-local',
  'dockflow-clipboard-history': 'postgres',
  'dockflow-coach-marks-v1': 'account-scoped-local',
  'dockflow-context-chips-v1': 'account-scoped-local',
  'dockflow-context-destination': 'account-scoped-local',
  'dockflow-db-connection': 'sensitive-local',
  'dockflow-db-export-schedules': 'account-scoped-local',
  'dockflow-db-role-health': 'account-scoped-local',
  'dockflow-db-sidebar': 'account-scoped-local',
  'dockflow-db-sidebar-width': 'account-scoped-local',
  'dockflow-diagram-mode': 'account-scoped-local',
  'dockflow-diagram-visual-prefs': 'account-scoped-local',
  'dockflow-diagrams': 'account-scoped-local',
  'dockflow-document-accessibility': 'account-scoped-local',
  'dockflow-document-app-mode': 'account-scoped-local',
  'dockflow-document-autocorrect': 'account-scoped-local',
  'dockflow-document-autotext': 'account-scoped-local',
  'dockflow-document-building-blocks': 'account-scoped-local',
  'dockflow-document-collaboration': 'account-scoped-local',
  'dockflow-document-content-controls': 'account-scoped-local',
  'dockflow-document-custom-xml': 'account-scoped-local',
  'dockflow-document-default-design': 'account-scoped-local',
  'dockflow-document-dictate-language': 'account-scoped-local',
  'dockflow-document-equation-gallery': 'account-scoped-local',
  'dockflow-document-fields': 'account-scoped-local',
  'dockflow-document-macro-trust': 'account-scoped-local',
  'dockflow-document-macros': 'account-scoped-local',
  'dockflow-document-pens': 'account-scoped-local',
  'dockflow-document-printing': 'account-scoped-local',
  'dockflow-document-proofing': 'account-scoped-local',
  'dockflow-document-protect': 'account-scoped-local',
  'dockflow-document-read-aloud': 'account-scoped-local',
  'dockflow-document-recent-fonts': 'account-scoped-local',
  'dockflow-document-recent-symbols': 'account-scoped-local',
  'dockflow-document-review-author': 'account-scoped-local',
  'dockflow-document-shortcut-templates': 'account-scoped-local',
  'dockflow-document-sidebar': 'account-scoped-local',
  'dockflow-document-table-dimensions': 'account-scoped-local',
  'dockflow-document-themes': 'account-scoped-local',
  'dockflow-document-track-changes': 'account-scoped-local',
  'dockflow-document-track-display': 'account-scoped-local',
  'dockflow-document-view': 'account-scoped-local',
  'dockflow-document-zoom': 'account-scoped-local',
  'dockflow-feature-tips-v1': 'account-scoped-local',
  'dockflow-form-recovery-v1': 'account-scoped-local',
  'dockflow-github-last-route': 'account-scoped-local',
  'dockflow-github-saved-replies-v1': 'account-scoped-local',
  'dockflow-image-presets-v1': 'account-scoped-local',
  'dockflow-install-seed': 'device',
  'dockflow-keychain': 'sensitive-local',
  'dockflow-keychain-host': 'sensitive-local',
  'dockflow-keychain-sidebar': 'account-scoped-local',
  'dockflow-keychain:vault-key:v1': 'sensitive-local',
  'dockflow-kicad-refill-policy': 'account-scoped-local',
  'dockflow-language-packs': 'device',
  'dockflow-layout-history-v1': 'account-scoped-local',
  'dockflow-omnibar-pos': 'account-scoped-local',
  'dockflow-panel-tutorials-v1': 'account-scoped-local',
  'dockflow-pdf-sidebar': 'account-scoped-local',
  'dockflow-personalised-start-v1': 'account-scoped-local',
  'dockflow-sample-workspace-v1': 'account-scoped-local',
  'dockflow-search-history-v1': 'account-scoped-local',
  'dockflow-settings': 'postgres',
  'dockflow-settings-history-v1': 'account-scoped-local',
  'dockflow-sheet-styles-density': 'account-scoped-local',
  'dockflow-sheet-workbook': 'account-scoped-local',
  'dockflow-slide-deck': 'account-scoped-local',
  'dockflow-slide-default-paste-mode': 'account-scoped-local',
  'dockflow-slide-editing-prefs': 'account-scoped-local',
  'dockflow-slide-recent-shapes': 'account-scoped-local',
  'dockflow-slide-recovery': 'account-scoped-local',
  'dockflow-surface-intros-v1': 'account-scoped-local',
  'dockflow-untitled': 'account-scoped-local',
  'dockflow-update-rollback': 'device',
  'dockflow-used-apps-v1': 'account-scoped-local',
  'dockflow-vector-print-presets-v1': 'account-scoped-local',
  'dockflow-vector-workspace-v1': 'account-scoped-local',
  'dockflow-vscode-testing-prefs-v1': 'account-scoped-local',
  'dockflow-zen': 'account-scoped-local',
  'dockflow.db.query-history.v1': 'account-scoped-local',
  'dockflow.github.savedThreadFilters.v1': 'account-scoped-local',
  'dockflow.known-host-keys.v1': 'device',
  'dockflow.music.accessibility': 'account-scoped-local',
  'dockflow.music.browsingColumns': 'account-scoped-local',
  'dockflow.music.deviceId': 'device',
  'dockflow.music.deviceName': 'device',
  'dockflow.music.followedArtists': 'account-scoped-local',
  'dockflow.music.gridDensity': 'account-scoped-local',
  'dockflow.music.lastRootScanMs': 'account-scoped-local',
  'dockflow.music.lyricsOffsets': 'account-scoped-local',
  'dockflow.music.offline-settings': 'account-scoped-local',
  'dockflow.music.playback': 'account-scoped-local',
  'dockflow.music.private': 'account-scoped-local',
  'dockflow.music.queueDepth': 'account-scoped-local',
  'dockflow.music.quotaGb': 'account-scoped-local',
  'dockflow.music.recentSearches': 'account-scoped-local',
  'dockflow.music.remoteSources': 'account-scoped-local',
  'dockflow.music.residencyPrefs': 'account-scoped-local',
  'dockflow.music.resume': 'account-scoped-local',
  'dockflow.music.scanCheckpoint': 'account-scoped-local',
  'dockflow.music.visualizer': 'account-scoped-local',
  'dockflow.music.wishlist': 'account-scoped-local',
  'dockflow.paletteUsage.v1': 'account-scoped-local',
  'dockflow.pending-invite': 'session',
  'dockflow.pendingPaletteQuery': 'session',
  'dockflow.pendingSettingsField': 'session',
  'dockflow.pendingSettingsTab': 'session',
  'dockflow.remote-servers.startup-dismissed.v1': 'account-scoped-local',
  'dockflow.remote-servers.v1': 'device',
  'dockflow.setup-checklist.v1': 'account-scoped-local',
  'dockflow.switcherFavourites.v1': 'account-scoped-local',
  'dockflow.switcherRecents.v1': 'account-scoped-local',
  'dockflow.video.audioClientPrefs': 'account-scoped-local',
  'dockflow.video.audioPrefs': 'account-scoped-local',
  'dockflow.video.displayPrefs': 'account-scoped-local',
  'dockflow.video.effectsChain': 'account-scoped-local',
  'dockflow.video.effectsPresets': 'account-scoped-local',
  'dockflow.video.extensions': 'account-scoped-local',
  'dockflow.video.filePrefs': 'account-scoped-local',
  'dockflow.video.playback': 'account-scoped-local',
  'dockflow.video.playbackDepthPrefs': 'account-scoped-local',
  'dockflow.video.recent': 'account-scoped-local',
  'dockflow.video.renderers': 'account-scoped-local',
  'dockflow.video.sessionPrefs': 'account-scoped-local',
  'dockflow.video.skipWatched': 'account-scoped-local',
  'dockflow.video.streamingSettings': 'account-scoped-local',
  'dockflow.video.subtitlePrefs': 'account-scoped-local',
  'dockflow.video.subtitleStyle': 'account-scoped-local',
  'dockflow.video.windowPrefs': 'account-scoped-local',
  'dockflow.whats-new.seen-date.v1': 'account-scoped-local',
  'dockflow.whatsNewSeen.v1': 'account-scoped-local',
  'dockflow:blender:layout': 'account-scoped-local',
  'dockflow:blender:scene': 'account-scoped-local',
  'dockflow:blender:workspace-layout': 'account-scoped-local',
  'dockflow:github-inbox-prefs': 'account-scoped-local',
  'dockflow:github-saved-notifications': 'account-scoped-local',
  'dockflow:github-saved-searches': 'account-scoped-local',
  'dockflow:illustrator:autosave': 'account-scoped-local',
  'dockflow:illustrator:batch-show-file': 'account-scoped-local',
  'dockflow:illustrator:colour-table-edits': 'account-scoped-local',
  'dockflow:illustrator:colour-table-locks': 'account-scoped-local',
  'dockflow:illustrator:document': 'account-scoped-local',
  'dockflow:illustrator:drawing': 'account-scoped-local',
  'dockflow:illustrator:last-saved': 'account-scoped-local',
  'dockflow:illustrator:paint': 'account-scoped-local',
  'dockflow:illustrator:pathfinder': 'account-scoped-local',
  'dockflow:illustrator:recents': 'account-scoped-local',
  'dockflow:illustrator:recovery': 'account-scoped-local',
  'dockflow:illustrator:templates': 'account-scoped-local',
  'dockflow:illustrator:versions': 'account-scoped-local',
  'dockflow:image-profile-actions': 'account-scoped-local',
  'dockflow:milestones': 'account-scoped-local',
  'dockflow:pinnedPanelIds': 'account-scoped-local',
  'illustrator.workspaceSettings': 'account-scoped-local',
  'kicad.calculatorSetups': 'account-scoped-local',
  'kicad.simulationSetups': 'account-scoped-local',
  'kicad.simulationSetupsInProjectFile': 'account-scoped-local',
  'kicad.zoneRefillPolicy': 'account-scoped-local',
};

/**
 * Dynamic base keys built from a template literal (per-document,
 * per-panel or per-account suffixes). Classified by literal prefix;
 * all are account-scoped-local unless listed otherwise above.
 */
export const MIRROR_DYNAMIC_PREFIXES: Readonly<Record<string, MirrorCategory>> = {
  'dockflow-image-collab-cache-': 'account-scoped-local',
  'dockflow-image-queued-comments-': 'account-scoped-local',
  'dockflow-kicad-prefs-': 'account-scoped-local',
  'dockflow-kicad-snapshots-': 'account-scoped-local',
  'dockflow-kicad-variants-': 'account-scoped-local',
  'dockflow-search-editor:': 'account-scoped-local',
};

/** Classify a mirror base key, or undefined when unregistered. */
export function classifyMirrorKey(baseKey: string): MirrorCategory | undefined {
  const exact = MIRROR_REGISTRY[baseKey];
  if (exact !== undefined) return exact;
  for (const [prefix, category] of Object.entries(MIRROR_DYNAMIC_PREFIXES)) {
    if (baseKey.startsWith(prefix)) return category;
  }
  return undefined;
}
