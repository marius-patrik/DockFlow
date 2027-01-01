# Multipackage workspace — plan <!-- req:multipackage-workspace-0001 -->

Preserved contract detail (former plan: multipackage-workspace.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:multipackage-workspace-0002 -->

Status: **approved 2026-12-29, TODO implementation** <!-- req:multipackage-workspace-0003 -->
(rewritten 2026-12-28 to the decided shape, replacing the
2026-12-27 coarse apps+engines draft). Nothing has migrated
except `apps/native` (Tauri, moved 2026-12-28) and the first
plugin package `plugins/diagram` (`@dockflow/plugin-diagram`,
functions extracted 2026-12-30; shell tranche 2026-12-30 moved
the diagram-needed ui primitives (alert/badge/button/checkbox/
dialog/input/label/resizable/select/skeleton/slider/textarea)
plus their helper closure (input-attributes, microcopy
placeholder label, motion-origin dialog origin, omit-undefined,
svg-preview stroke widths, ignore-caught-error, form-errors)
into `packages/lib` with re-export shims at the old client paths;
shell tranche 2 (2026-12-30) moved settings/theme/toolbar/toast/
Tip/AnimatedIcon/ColorPicker plus their helper closure (153 files)
the same way, with the app store + i18n registered into lib as the
shell host (`packages/lib/src/shell-host/`) so lib imports neither;
diagram tranche (2026-12-30) moved the diagram components/panel
(components/diagram + components/flow + FlowPanel +
DiagramVisual/CodeEditor) into `plugins/diagram/components/`
importing `@dockflow/lib/...` directly, with the remaining shell
closure (clipboard, omnibar, context-target, save-queue/state,
version-history + dialog, switcher recents, FormErrorSummary)
moved into `packages/lib` the same way; session, the server
diagrams API, open-diagram requests and lazy Monaco reach the
panel through a diagram-host registry the client registers before
the panel loads, and the shell host gained resolvedTheme; layout
tranche (2026-12-30) moved the layout editor (LayoutEditorPanel +
ShellEditPanel + generated forms + declarative-layout editor) into
`plugins/layout` (`@dockflow/plugin-layout`) importing
`@dockflow/lib/...` directly, with its shell closure (NumericInput,
GeometryProbeOverlay + geometry-probe, numeric-input, roving
accessibility, layout-edit-forms, apply-shell-layout,
shell-layout-actions, settings-schema, theme-registry, panel-ids,
layout-history, declarative shell resolution) moved into
`packages/lib` the same way; the shell host gained shell-layout
config/selection/edit-mode members so the plugin never imports the
app store); document pdf tranche (2026-12-30) moved the PDF
viewer/tools (PdfPanel + PdfPage/PdfSidebar + PdfTools +
pdf/pdf-engine functions) into `plugins/document`
(`@dockflow/plugin-document`) importing `@dockflow/lib/...`
directly, with its shell closure (PanelSidebar, PanelStates minus
the Hairline-scene PanelEmpty, ui/empty, drag, panel-sidebar
widths, parse-theme-var-number, zoom-steps, document-types
contract, download helpers, microcopy compose-error-copy) moved
into `packages/lib` the same way; session, the server PDF API and
document command dispatch reach the viewer through a
document-host registry the client registers before the Document
panel loads, and the shell host gained openAuthDialog); sheet
tranche (2026-12-30) moved the sheet sidebar sections
(components/sheet) and the sheet functions (sheet-model and the
sheet-* engines/catalogues plus create-deferred-notice) into
`plugins/sheet` (`@dockflow/plugin-sheet`) importing
`@dockflow/lib/...` directly, with is-control-character moved
into `packages/lib` outright and the remaining form-errors
helpers moved there behind shims; sheet panel tranche (2026-12-30)
moved the Sheet panel/hook/sidebar glue into the plugin importing
`@dockflow/lib/...` directly, with session and the 175-procedure
sheet tRPC namespace reaching it through a typed sheet-host registry
the client registers before the panel loads (procedure input/output
types derive from the plugin functions the server delegates to; the
calculation/audit/what-if/forecast/review/view engines stay
server-side behind declared input shapes), and the server sheet
procedures import the plugin functions; image tranche (2026-12-30)
moved the Image panel/sections and the image-* domain functions
into `plugins/image` (`@dockflow/plugin-image`, manifest + client/
server entries in the generated plugin index) importing
`@dockflow/lib/...` directly, with its shell closure (ui/progress +
progress resolvers, TeachEmptyState + empty-state model,
fetch-all-keyset-pages, format-percent-points) moved into
`packages/lib` behind shims; session, the server image API (331
procedures the panel calls, input/output types projected from the
router) and i18n language reach the panel through an image-host
registry the client registers before the panel loads, and the
server image procedures import the plugin functions; vector
tranche (2026-12-30) moved the Illustrator panel/state, vector
components and the illustrator domain functions into
`plugins/vector` (`@dockflow/plugin-vector`, manifest + client/
server entries in the generated plugin index; panel id
`illustrator` stays frozen) importing `@dockflow/lib/...`
directly, with its shell closure (prompt, confirm, profile-sync
read/write, perf/resolve-progress, account-mirror
remove-scoped-mirror) moved into `packages/lib` behind shims; the
server illustrator API (64 procedures the panel calls, input/
output types projected from the router) and i18n translate reach
the panel through a vector-host registry the client registers
before the panel loads, and the server illustrator procedures
import the plugin functions. Issue #319.
procedures import the plugin functions; code tranche (2026-12-30)
moved the Problems panel (the smallest remaining panel, folded
into `code` per the inventory) into `plugins/code`
(`@dockflow/plugin-code`) importing `@dockflow/lib/...` directly,
with its shell closure (AppSearchInput, the app-search-input
visibility hook + resolvers) moved into `packages/lib` behind
shims and the shell host gaining omnibar-location members;
session, the server `lsp.diagnostics` API and editor navigation
reach the panel through a typed code-host registry the client
registers before the panel loads, and the severity/text filtering
is a pure plugin function; code editor-chrome tranche (2026-12-30)
moved the editor breadcrumbs + external-change banner and the
breadcrumb-segment function into `plugins/code`, with Explorer
reveal and the shell-owned file/folder icons reaching the
breadcrumbs through the same code-host registry (registered before
the editor file panel loads too); terminal tranche (2026-12-30)
moved the Terminal panel + command-blocks/history drawers and
the terminal functions (blocks/history/profiles/scrollback/
tab-title/bell/find/link/screen-reader) into `plugins/terminal`
(`@dockflow/plugin-terminal`) importing `@dockflow/lib/...`
directly, with the shell closure (terminal session-id contract,
close-socket-quietly) moved into `packages/lib` outright;
session, imperative translation, background-task notification,
browser-tab opening and new-session tabs reach the panel through
a typed terminal-host registry the client registers before the
panel loads, and resolved theme/active panel come from the lib
shell host; appearance tranche (2026-12-30) moved the Appearance
panel, theme editor + structured var editor and the theme-var
functions (classify/parse/serialize/history) into
`plugins/appearance` (`@dockflow/plugin-appearance`) importing
`@dockflow/lib/...` directly, with the shell closure (contrast
check/fix/pairs/resolve, normalize-search-text, the generated
theme-var usage index, ui switch/separator) moved into
`packages/lib` outright; the shell-owned settings surface reaches
the panel through a typed appearance-host registry the client
registers before the panel loads, and the resolved theme comes
from the lib shell host; git tranche (2026-12-30) moved the Source Control
panel, unified SourceControl surface, GitHub section, hunk review
and the git functions (rebase todo, conflict classification,
commit-graph lanes, error guidance, stash parsing, commit-message
validation, blame, optimistic staging, diff request, autofetch
period) into `plugins/git` (`@dockflow/plugin-git`) importing
`@dockflow/lib/...` directly, with the shell closure (scroll area
+ scroll shadow, form recovery, confirm dialog state, milestone <!-- req:multipackage-workspace-0004 -->
celebration/success toast, branch-name smart defaults, context-bus <!-- req:multipackage-workspace-0005 -->
core contract) moved into `packages/lib` outright; session, the
typed git/integrations/files/context tRPC API (queryOptions/
mutationOptions, router shapes asserted at registration),
navigation, context bus, Monaco theme/options, forge remote
parsing and the shell-owned empty-state/inline-AI/file-icon
components reach the panel through a typed git-host registry the
client registers before the panel loads; forge tranche
(2026-12-30) moved the Repository panel, GitHub browser/connect
dialog, repo selector/icon, the github component tree and the
github functions (route/shell/remote/search/security/triage/pat
plus the panel-ux github helpers and connect step id) into
`plugins/forge` (`@dockflow/plugin-forge`) importing
`@dockflow/lib/...` directly, with the shell closure (multi-step
progress/summary + flow helpers, relative time, panel-state
badges, ui avatar/command/input-group/tabs, date-time file-size/
relative, number-format count, panel-ux triage/filter helpers,
prompt queue, file-name smart default) moved into `packages/lib`
behind shims; session, the typed integrations/githubAuth/repos
tRPC API (330 procedures, queryOptions/mutationOptions/pathFilter,
every router shape asserted at registration), navigation, context
bus, Monaco theme/options/clipboard, the active-repo store slice
and the shell-owned empty-state/Markdown/brand-icon components
reach the panel through a typed forge-host registry the client
registers before the panel, sidebar, connect dialog or repo
selector loads, and the server github procedures import the plugin
functions. Issue #319.
functions; vector tranches (2026-12-30) moved the illustrator
functions (lib/illustrator, 81 files) and then the Illustrator
panel + components (54 files) into `plugins/vector`
(`@dockflow/plugin-vector`) importing `@dockflow/lib/...`
directly (shell components ColorPicker/NumericInput/Tip/
FormErrorSummary/ui, account-mirror, confirm, prompt, toolbar),
with remove-scoped-mirror + perf/resolve-progress moved into
`packages/lib` behind shims; session, the typed illustrator
tRPC API (list/fonts/glyphs queries, create/update mutations,
59 imperative engine mutations by router name, shapes asserted
at registration) and shell translation reach the panel through
a typed vector-host registry the client registers before the
panel loads. Client vector inventory 54 → 0. Pcb functions tranche
(2026-12-30) moved lib/kicad (96 files) into `plugins/pcb`
(`@dockflow/plugin-pcb`) importing `@dockflow/lib/...` directly,
and client/server import the rest.
Client pcb inventory 147 → 51. Pcb panel tranche (2026-12-30)
moved the PCB panel + components (components/kicad 44 files, the
six Kicad panel files) and lib/kicad/zones into `plugins/pcb`
importing `@dockflow/lib/...` directly (shell components
ColorPicker/NumericInput/Tip/FormErrorSummary/PanelSidebar/
PanelSkeleton/ui, account-mirror, context-target, form-errors,
keybindings, omnibar, toolbar), with PanelSkeleton +
format-percent-points moved into `packages/lib` and the shared
Clipper2 boolean contract (Ring/ClipperLike/boolRings/pathfinder)
moved from plugin-vector into `packages/lib`
(`@dockflow/lib/clipper-boolean`, vector/server/test consumers
rewritten) so zones imports lib and plugin→plugin edges stay
zero; session, the typed kicad tRPC API (38 mutations, 3 queries,
2 imperative view3d queries by router name, names asserted at
registration), browser-tab opening and the shell-owned empty
state reach the panel through a typed pcb-host registry the
client registers before the panel loads, and the active panel
comes from the lib shell host. Client pcb inventory 51 → 0.
Keychain functions tranche
(2026-12-30) moved lib/keychain* + lib/service-keys (123 files)
into `plugins/keychain` (`@dockflow/plugin-keychain`) importing
`@dockflow/lib/...` directly, and server imports the
service-keys/sharing functions. Client keychain inventory
148 → 25. Keychain panel tranche (2026-12-30) moved the Keychain
panel + components (components/keychain 22 files, KeychainPanel +
service-keys section + panel hook) into `plugins/keychain`
importing `@dockflow/lib/...` directly (shell components
AppSearchInput/Tip/FormErrorSummary/NumericInput/PanelStates/ui,
account-mirror, clipboard, confirm, context-target, keybindings,
omnibar, settings, toolbar), with ui alert-dialog/dropdown-menu/
progress, the progress resolvers and panel-ux countdown-seconds
moved into `packages/lib` behind shims and vault-password-change
validation into the plugin functions; session, the typed
serviceKeys tRPC API (list query, 5 mutations, pathFilter), the
imperative vault/items/hibp/shares client (17 procedures by router
name, names asserted at registration) and the Browser-panel bridge
+ frame registry reach the panel through a typed keychain-host <!-- req:multipackage-workspace-0006 -->
registry the client registers before the panel, bridge host or <!-- req:multipackage-workspace-0007 -->
share-redeem host loads, and the active panel comes from the lib
shell host. Client keychain inventory 25 → 0. 3d functions tranche (2026-12-30) moved lib/blender
(111 files) into `plugins/3d` (`@dockflow/plugin-3d`) importing
`@dockflow/lib/...` directly; blender components + Blender panels
stay in client importing the plugin functions, and server imports
the scene functions. Client 3d inventory 156 → 45. Preferences
functions tranche (2026-12-30) moved lib/workbench-options
(24 files) into `plugins/preferences`
(`@dockflow/plugin-preferences`) importing `@dockflow/lib/...`
directly; the seven workbench-options shims are deleted with
consumers on the `@dockflow/lib/workbench-options/...` originals,
editor-status + locale-text/compare-locale-text moved into
`packages/lib` as shared. Client
preferences inventory 53 → 22. Preferences panel tranche
(2026-12-30) moved the SettingsPanel + panel hook/nav/lazy editors
and the 18 settings components (incl. LanguageServersSettings and
the shell SettingsButton) into `plugins/preferences`
(`@dockflow/plugin-preferences`) importing `@dockflow/lib/...`
directly, with the shell closure (ui field/sheet/sidebar,
DatePicker + date-time grid helpers, use-mobile, dock-preview,
editor-options preview, font-picker, help app-version,
keybinding-conflict, keybindings-json, palette settings requests,
pinned-placement, plugins rows/order, settings-history view model,
settings-intent-group, settings-save-queue, settings-search,
settings-surface, settings-validation, setting context actions,
sync-conflict settings save, undo target/shortcut, window-rules/
types, dangerous-setting change, is-css-color) moved into
`packages/lib` behind shims; session, the typed
settings/admin/plugins/wallpaper/lsp tRPC API (12 procedures,
queryOptions/mutationOptions/queryKey, names asserted at
registration) plus the imperative settings.get client, the shell
store slices (pinned/active panel, shell layout), panel
opening/titles/icons, the window-rules store and the lazily loaded
shell/appearance editors (theme, profile stack, context menu, host
access, account erasure, workspace invites, remote servers, Monaco
JSON values) reach the panel through a typed preferences-host
registry the client registers before the panel, appearance surface
or settings button loads, and shell edit mode/auth dialog come
from the lib shell host. Client preferences inventory 22 → 0. 3d panel tranche
(2026-12-30) moved the BlenderPanel + object/scene properties +
panel types + toolbar hook and components/blender (40 files) into
`plugins/3d` (`@dockflow/plugin-3d`) importing `@dockflow/lib/...`
directly (shell ColorPicker/FormErrorSummary/NumericInput/
PanelSidebar/PanelStates/ui button/input/progress, account-mirror,
caught-error, account-locale, form-errors, theme, toolbar and
content-keys already live in `packages/lib`); session and the typed
blender tRPC API (88 procedures: 4 queries, 84 mutations, names
asserted at registration) reach the panel through a typed 3d-host
registry the client registers before the panel loads. Client 3d
inventory 45 → 0. Document functions tranche
(2026-12-30) moved lib/document (89 files) + document-outline +
markdown/split-markdown-blocks +
document-collaboration-client/connect-document-collaboration
(92 files) into `plugins/document` functions importing
`@dockflow/lib/...` directly; detect-shell-kind and the
document page-setup block (PaperSizeId/PAPER_SIZES/PageMargins/
MarginPresetId/MARGIN_PRESETS/DocumentPageSetup/
DEFAULT_DOCUMENT_PAGE_SETUP/pageMargins/withPageMargins/
applyMarginPreset/marginPresetFor/wirePageSetup) moved into
`packages/lib` as shared, with `lib/document` re-exporting the
page-setup block; server imports the document functions. Client
document inventory 181 → 89. Document components/panel tranche
(2026-12-30) moved components/document (77), the Document panels
(10), lib/document (handoff + command dispatch, now
functions/document) and lib/document-mirror into
`plugins/document` importing `@dockflow/lib/...` directly
(shell ColorPicker/DatePicker/FormErrorSummary/MultiStep*/
NumericInput/PanelSidebar/PanelStates/version-history-dialog/ui
primitives, account-mirror, caught-error, confirm, date-time,
form-errors, keybindings, omnibar, save-queue, settings,
toolbar, version-history and content-keys already live in
`packages/lib`); session, the typed imperative document tRPC API
(16 procedures) plus the existing PDF API (14 procedures, 30
counted, names asserted at registration), active panel, Monaco
surface and the code-mode editor loader reach the panel through
the typed document-host registry the client registers before the
panel loads (loaders and prefetch). Client document inventory
89 → 0. Image functions tranche
(2026-12-30) moved the lib/image-* functions (97 files, incl.
HDR/ICC colour code, move-only) into `plugins/image`
(`@dockflow/plugin-image`) importing `@dockflow/lib/...`
directly (omit-undefined already lives in `packages/lib`);
image components (36), ImagePanelIcon and the Image panels (6)
stay in client importing the plugin functions, and server
imports the image functions. Client image inventory 140 → 43.
Image components/panel tranche (2026-12-30) moved the Image
panel + sections (components/image 36, ImagePanelIcon, the six
Image panel files) into `plugins/image` importing
`@dockflow/lib/...` directly (shell ColorPicker/NumericInput/
Tip/FormErrorSummary/PanelStates/AnimatedIcon/ui button+progress,
account-mirror, caught-error, account-locale, form-errors,
toolbar, content-keys and icon-size-token already live in
`packages/lib`), with TeachEmptyState + build-empty-state-model
moved into `packages/lib` behind shims; session, the typed image
tRPC API (127 queries, 190 mutations, queryOptions/
mutationOptions/queryKey) and the imperative image client
(7 queries, 324 counted, names asserted at registration) reach
the panel through a typed image-host registry the client
registers before the panel loads (loader and prefetch).
Client image inventory 43 → 0.
Cad functions tranche (2026-12-30) moved lib/cad + cad-types
(82 files) into `plugins/cad` (`@dockflow/plugin-cad`) importing
`@dockflow/lib/...` directly (caught-error, form-errors,
omit-undefined already live in `packages/lib`); cad components
(36), the Cad panels (5) and lib/cad accessibility + electronics
stay in client importing the plugin functions — accessibility
reuses the music-accessibility helpers and electronics imports
plugin-pcb board/interchange/view3d, so both move with the
components/panel tranche behind the typed cad host (pcb board
functions injected, never a plugin→plugin edge), and server
imports the cad functions. Client cad inventory 125 → 43.
Cad components/panel tranche (2026-12-30) moved the CAD panel +
sections (components/cad 36, the five Cad panel files) and
lib/cad accessibility + electronics into `plugins/cad` importing
`@dockflow/lib/...` directly (shell ColorPicker/NumericInput/
FormErrorSummary/PanelSidebar/PanelStates/ui button+input+
progress, account-mirror, caught-error, account-locale,
form-errors, keybindings, omit-undefined, toolbar and
content-keys already live in `packages/lib`), with
ConflictChooser + resolve-conflict-choice moved into
`packages/lib` behind shims; session, the typed cad tRPC API
(20 queries, 92 mutations, queryOptions/mutationOptions/
queryKey, names asserted at registration) and the injected
plugin-pcb board functions + music-accessibility helpers reach
the panel and the functions engine through a typed cad-host
registry the client registers before the panel loads (loader
and prefetch) and the server cad router registers for the
helpers. Client cad inventory 43 → 0.
Browser functions tranche (2026-12-30) moved the lib/browser-*
cluster (66 files) into `plugins/browser`
(`@dockflow/plugin-browser`) importing `@dockflow/lib/...`
directly (account-mirror, caught-error and switcher
record-recent-entity already live in `packages/lib`); browser
components (18), BrowserPanel and lib/browser-client (tRPC
router-derived entry types) stay in client importing the plugin
functions, and server imports the browser blocklist. The
Scramjet assets stay at `packages/client/assets/scramjet`,
served from `/scramjet/sw.js` unchanged. Client browser
inventory 86 → 20.
Browser components/panel tranche (2026-12-30) moved the browser
components (18) and BrowserPanel into `plugins/browser` importing
`@dockflow/lib/...` directly (shell AnimatedIcon/PanelSidebar/
PanelStates/Tip, ui alert-dialog/button/dialog/input/progress/
skeleton/switch/toast, account-mirror, caught-error, clipboard,
keybindings, omnibar, prompt, remote-server endpoint, settings,
toolbar and zoom-steps already live in `packages/lib`), with the
microcopy personality-day/personality-line-key helpers moved into
`packages/lib` behind shims; session, the typed imperative browser
tRPC client (4 queries, 11 mutations, names asserted at
registration), the layout openers, the app-store selected-file
setter and plugin-document's isDocumentPath (injected, never a
plugin→plugin edge) reach the panel through a typed browser-host
registry the client registers before the panel loads (loader and
prefetch), and the router-derived entry types now live in the
browser host types. The Scramjet assets stay at
`packages/client/assets/scramjet`, served from `/scramjet/sw.js`
unchanged. Client browser inventory 20 → 0.
Slide functions tranche (2026-12-30) moved the lib/slide-*
cluster (36 files) into `plugins/slide`
(`@dockflow/plugin-slide`) importing `@dockflow/lib/...`
directly (caught-error and omit-undefined already live in
`packages/lib`); slide components (30) and the SlidePanel
files (3) stay in client importing the plugin functions, and
server imports the slide functions. Client slide inventory
69 → 33.
Slide components/panel tranche (2026-12-30) moved the slide
components (30) and the SlidePanel files (3) into `plugins/slide`
importing `@dockflow/lib/...` directly (shell AnimatedIcon/
ColorPicker/FormErrorSummary/NumericInput/PanelSidebar/PanelStates/
Tip, ui button/input/toast, account-mirror, caught-error, confirm,
date-time account locale, form errors, omnibar, omit-undefined,
toolbar, toolbar focus and with-content-keys already live in
`packages/lib`), with the paragraph-align-for-key-event helper
moved into `packages/lib` behind a shim; session and the typed
presentations tRPC surface (3 queries, 11 mutations,
queryOptions/mutationOptions/queryKey, names asserted at
registration) reach the panel through a typed slide-host registry
the client registers before the panel loads (loader and prefetch).
Client slide inventory 33 → 0.
Remote functions tranche (2026-12-30) moved the
lib/native-update, lib/remote-servers and lib/tailscale
clusters plus lib/tailscale-types (54 files) into
`plugins/remote` (`@dockflow/plugin-remote`) importing
`@dockflow/lib/...` directly (caught-error, help
commit-count, omit-undefined and the shell-closure
remote-server active-endpoint/types/endpoints already live
in `packages/lib`; their client shims are deleted and
consumers import lib directly); remote components (4) and
the RemotePanel files (3) stay in client importing the
plugin functions, and server imports the tailscale
functions. Client remote inventory 64 → 7.
Remote components/panel tranche (2026-12-30) moved the remote
components (4: HostAccessAdmin, HostSwitcher,
RemoteServerSwitcher, SshIdentitySettings) and the RemotePanel
files (3) into `plugins/remote` importing `@dockflow/lib/...`
directly (shell FormErrorSummary/NumericInput/PanelStates/Tip, ui
button/dialog/dropdown-menu/input/select/switch/textarea/toast,
account-mirror, caught-error, confirm, form errors, settings,
shell-layout and toolbar already live in `packages/lib`), with
host-types and validate-host-draft moved into `packages/lib`
behind shims; session, the typed admin/hosts/remote tRPC surface
(7 queries, 35 mutations, queryOptions/mutationOptions/queryKey/
pathFilter, names asserted at registration), the layout opener,
the app-store shell placement and auth-dialog setter, and
plugin-keychain's useVaultStore (injected, never a plugin→plugin
edge) reach the surfaces through a typed remote-host registry the
client registers before they load (panel loader and prefetch,
shell-element/account-menu surfaces, App and preferences
loaders). Live Tailscale auth remains a human action; per-user
SSH identity is preserved server-side. Client remote inventory
7 → 0.
Explorer functions tranche (2026-12-30) moved the
lib/file-tree and lib/workspace-search clusters (28 files)
into `plugins/explorer` (`@dockflow/plugin-explorer`)
importing `@dockflow/lib/...` directly (caught-error and
is-control-character already live in `packages/lib`);
explorer components (8), the FileExplorerPanel and
SearchEditorPanel files and lib/file-icons stay in client
importing the plugin functions, and server imports the
workspace-search functions. Client explorer inventory
40 → 12.
Explorer components/panel tranche (2026-12-30) moved the
FileExplorerPanel and SearchEditorPanel files, the explorer
components (FileTree cluster, SearchView, WorkspaceSearch,
NodeTrashDialog) and lib/file-icons (12 files) into
`plugins/explorer` importing `@dockflow/lib/...` directly,
with the shell closure (ChunkedRows, CustomSvgIcon,
ui/collapsible, sanitize-svg, icon-theme, icon-pack subset,
vscode-format icon-theme subset, perf intent-prefetch/render
chunk, panel-states batch, is-binary-file-name, color
mix-colors) moved into `packages/lib` outright; session, the
typed files/git/music/nodes tRPC surface, layout openers,
editor line-reveal, music-shell playback, the app-store
slice, plugin-preferences' explorer helpers and
plugin-forge's monacoLanguageForPath reach the surfaces
through a typed explorer-host registry the client registers
before they load (panel loaders and prefetch, sidebar shell
surface). Client explorer inventory 12 → 0: explorer is
fully extracted. Agent functions tranche (2026-12-30) moved the
lib/agent-attachments, lib/agent-drafts and
lib/agent-notifications clusters (9 files) into `plugins/agent`
(`@dockflow/plugin-agent`) importing `@dockflow/lib/...`
directly (account-epoch and caught-error already live in
`packages/lib`); agent components (17), McpUiCommandHost and
the AgentPanel file stay in client importing the plugin
functions, and the shell background-notifications resolver
imports the agent notification rule. Client agent inventory
28 → 19.
Agent components/panel tranche (2026-12-30) moved the
AgentPanel file, McpUiCommandHost and the agent components
(19 files) into `plugins/agent` importing `@dockflow/lib/...`
directly, with the shell closure (panel-ux agent subset,
perf remove-optimistic-message, send-key) moved into
`packages/lib` outright; session, the typed
agent/acp/assistant/context/files/chat/mcp tRPC surfaces,
context bus + capture, layout openers, the app-store slice,
i18n, undo toast, Hairline vendor components and
plugin-document's splitMarkdownBlocks reach the surfaces
through a typed agent-host registry the client registers
before they load (panel loaders and prefetch, App MCP host
loader, forge host glue for the shared Markdown renderer).
Client agent inventory 19 → 0: agent is fully extracted.
Issue #319.
Database functions tranche (2026-12-30) moved the database
functions (lib/database plus the pure component .ts files:
types, column types, draft/format/parse value, mutation
toast, connection/create-table draft validation) into
`plugins/database` (`@dockflow/plugin-database`) importing
`@dockflow/lib/...` directly (form-errors, toast already
live in `packages/lib`); the database components, the
use-invalidate-db hook and the DatabasePanel file stay in
client importing the plugin functions. Client database
inventory 27 → 16.
Plugin runtime/lifecycle/cooperation contract:
`cordis-plugin-system.md` (issue #570) — core boots
with any plugin absent, manifest projection, typed services.
Form follows function.

## Decided shape <!-- req:multipackage-workspace-0008 -->

<!-- req:multipackage-workspace-0009 -->

```text
apps/
  native/            Tauri only app. No cli/mcp apps for now;
                     MCP stays the server's auto-projection.
packages/
  client/            shell mount, panel registry, Rsbuild app
  server/            Bun API: tRPC, MCP projection, auth, host
                     access, db (schema + migrations live here)
  lib/               shell + ui merged, contracts, settings/
                     theme engine, i18n init, shared components
                     and functions
plugins/
  document/ sheet/ slide/ image/ vector/ 3d/ cad/ pcb/
  music/ video/ forge/ git/ explorer/ code/ browser/ agent/
  database/ diagram/ keychain/ remote/ preferences/
  appearance/ layout/ terminal/
resourcepacks/
  dockflow/ vscode/ macos/ windows/ windows-xp/ claude/
  chatgpt/ zed/      each pack its own package, each with its
                     own translations (UI text differs per pack)
.agents/ .dev/ops/ .dev/scripts/ .dev/tests/
package.json bun.lock
```

Naming settled in the same pass: blender → `3d`, github → <!-- req:multipackage-workspace-0010 -->
`forge`, editor (Monaco) → `code` with Problems folded in,
kicad → `pcb`, flow → `diagram`, web → `packages/client`,
server → `packages/server`. `database` plugin is the DB editor;
the actual db is inside `packages/server`. `preferences` plugin is
the Preferences editor (panel id `settings` stays frozen);
the settings engine is in `lib`. `appearance` and `layout`
plugins own the Appearance and layout-editor panels. Keychain
exists once, as a plugin. No `core` package, no core- prefixes.

Every package and plugin is: <!-- req:multipackage-workspace-0011 -->

<!-- req:multipackage-workspace-0012 -->

```text
<name>/
  package.json       private, workspace:*, exports map
  components/        React components (client side only)
  functions/         pure + server functions, one file per
                     feature
  .dev/tests/             unit tests colocated with what they test
```

One file per feature. Components and functions, not views and <!-- req:multipackage-workspace-0013 -->
actions. There are no "engine files": domain logic is
`functions/`, domain UI is `components/`.

## Contracts <!-- req:multipackage-workspace-0014 -->

### Dependency direction (enforced, not aspirational) <!-- req:multipackage-workspace-0015 -->

<!-- req:multipackage-workspace-0016 -->

```text
lib                 <- plugins, client, server, resourcepacks
                       (resourcepacks: types/schema only, data)
plugins (functions) <- server
plugins (components)<- client
client (built)      <- apps/native (frontendDist)
server              <- nobody (client imports AppRouter type
                       only, through lib/contracts)
.dev/scripts/ .dev/ops/       inspect/run the repo, depend on nothing
                       internal at runtime
```

Hard edges, each a manifest fact plus a boundary-gate rule: <!-- req:multipackage-workspace-0017 -->

- `client` never depends on `server` runtime code or db. <!-- req:multipackage-workspace-0018 -->
  The one sanctioned edge is the type-only `AppRouter` import,
  re-exported from `lib` contracts so the DAG stays clean.
- `server` never depends on `client`, plugin `components/`, <!-- req:multipackage-workspace-0019 -->
  or keychain crypto. Keychain is client-only zero-knowledge;
  its `functions/` are pure crypto the client runs, and the
  server manifest simply cannot see them.
- Plugins never import each other. Cooperation is typed <!-- req:multipackage-workspace-0020 -->
  Cordis services/events/contribution points (`inject`,
  optional = degrade when absent); shared contracts live in
  `lib`. This keeps 24 plugins from becoming a second
  monolith while letting them cooperate.
- `lib` never depends on plugins/client/server. The registry <!-- req:multipackage-workspace-0021 -->
  types live in `lib`; composition is the generated plugin
  index (manifest projection) plus persisted enable
  state — core imports no plugin, any plugin can be absent.
  Runtime `.data` drop-in plugins are decision D2 there, approved.
- Resourcepacks are data + translations only. No code imports <!-- req:multipackage-workspace-0022 -->
  from a pack except through the pack's exports map (profile,
  layout, theme, icons, keybindings, context-menu, language
  resources), validated against `lib` schemas at load.

### Plugin contract <!-- req:multipackage-workspace-0023 -->

Each plugin declares, in one manifest file in `lib` types: <!-- req:multipackage-workspace-0024 -->

- panels (id, title key, icon, lazy component import), <!-- req:multipackage-workspace-0025 -->
- toolbar/context-menu/omnibar/keybinding contributions, <!-- req:multipackage-workspace-0026 -->
- settings schema fragment (keys namespaced by plugin), <!-- req:multipackage-workspace-0027 -->
- server functions exposed as tRPC procedures, auto-projected <!-- req:multipackage-workspace-0028 -->
  to MCP with the same permissions/confirmation gates
  (entire-API-as-MCP rule; tool count is a migration gate),
- resourcepack layer kinds it consumes, if any. <!-- req:multipackage-workspace-0029 -->

Processing stays server-side (binding rule): plugin <!-- req:multipackage-workspace-0030 -->
`functions/` run on the server; `components/` render and send
edits. Exceptions stay exactly the existing ones: keychain
crypto and UI state on the client.

Exports maps expose subpaths (`./components/*`, <!-- req:multipackage-workspace-0031 -->
`./functions/*`), never a mega-barrel `index.ts` re-exporting
everything — barrels defeat tree-shaking and bloat the bundle.
Source-first in phase 1: exports point at TypeScript source,
Rsbuild/Bun transpile workspace TS directly, no per-package
build step, no stale dist. Per-package `tsconfig` extends one
root base; client/plugin-components get DOM types and no Bun
types, server/plugin-functions the reverse — that split alone
catches a class of client/server leaks the single config
cannot.

### Resourcepacks and translations <!-- req:multipackage-workspace-0032 -->

Each pack is a package under root `resourcepacks/` (today: <!-- req:multipackage-workspace-0033 -->
`.data/resourcepacks/<pack>/`), carrying its profiles,
layouts, themes, icons, keybindings, context-menu layers —
and its own translations per language, so UI text can differ
per pack (VS Code pack says VS Code words, macOS pack says
macOS words). The i18n init (i18next setup, language
detection, fallback chain) lives in `lib`; the strings live
in packs. Fallback order: active pack + language → dockflow
pack + language → dockflow pack + en → key. Pack ids and
persisted settings/layout keys do not change during the move,
so saved user state survives untouched. A parity gate checks
every pack's en keys against the dockflow pack; cs/sk may lag
en in non-dockflow packs only via the fallback, never via
missing-key rendering.

### Workspace mechanics <!-- req:multipackage-workspace-0034 -->

Bun workspaces (already package manager + runtime; no new <!-- req:multipackage-workspace-0035 -->
tool): root `package.json` holds `workspaces`
(`apps/*`, `packages/*`, `plugins/*`, `resourcepacks/*`), the
catalog (single version source for every dep used by 2+
packages: react, zod, tRPC, drizzle, tiptap, three, …),
`trustedDependencies`, and delegating root scripts. Internal
references are `workspace:*`, all packages `private: true`,
version `0.0.0`. One lockfile. Biome stays one root config
(vendor exemptions move with the vendor code into `lib`).
Knip gains workspace entries; its ignore list should shrink
as deps get owners.
Isolated linker adopted 2026-12-29 (`bunfig.toml`
`[install] linker = "isolated"`, spike-proven on Bun 1.4.4):
clean install 1,187 packages in 4.0 s from cache,
`node_modules` 1.9 GB in the `.bun` store (same as the
default linker), cross-workspace phantom imports blocked
(server cannot import client-only `zustand`/`dockview`,
client cannot import server-only `octokit`), client
production build green under it (49,899 kB total,
13,848 kB gzip). Root-declared deps stay visible to every
workspace by parent traversal, so root `devDependencies`
are tooling plus test imports only as extraction proceeds.
Current packages (`client`, `lib`, `server`) are private
with publishable-clean exports: `types` + `default`
conditions on every subpath, `./package.json` exported,
`files` declared, no `./*` mega-wildcard (server exposes
its used subpaths explicitly), gate-tested in
`.dev/tests/unit/workspace-packages.test.ts`. No task runner in phase 1: `bun run
--filter` plus existing verify/heavy-gate and the own
batcher/integrator landing mechanism.
Turborepo vs moon is a phase-2 spike against the real graph,
only if affected/cached runs measurably matter.

## Current → target mapping <!-- req:multipackage-workspace-0036 -->

<!-- req:multipackage-workspace-0037 -->

| Today | Target |
| --- | --- |
| `apps/native` | stays | <!-- req:multipackage-workspace-0085 -->
| `packages/client/src/App.tsx`, `packages/client/src/index.*`, `packages/client/src/store`, `packages/client/src/hooks`, panel registry, `rsbuild.config.ts`, `public/` | `packages/client` | <!-- req:multipackage-workspace-0086 -->
| `packages/server/src/**`, `packages/client/src/db/**`, `drizzle.config.ts` | `packages/server` (db inside) | <!-- req:multipackage-workspace-0087 -->
| `packages/client/src/components/**` (shell, ui primitives, vendor hairline/react-bits), `packages/client/src/lib/**` shared (shell layout, theme/settings engine, contracts/zod, i18n init, toolbar/context/keybinding registries) | `packages/lib` | <!-- req:multipackage-workspace-0088 -->
| `packages/client/src/panels/<X>Panel*` + `packages/client/src/lib/<domain>/**` + `packages/server/src/<domain>*` + domain components | `plugins/<domain>` (`components/` + `functions/`) | <!-- req:multipackage-workspace-0089 -->
| `.data/resourcepacks/<pack>` + `packages/client/src/i18n/{en,cs,sk}` strings | `resourcepacks/<pack>` (strings split per pack) | <!-- req:multipackage-workspace-0090 -->
| `.dev/scripts/`, `.dev/ops/`, `.dev/tests/acceptance`, `.agents/` | stay root | <!-- req:multipackage-workspace-0091 -->

Plugin inventory (24) covers every current panel <!-- req:multipackage-workspace-0038 -->
(`PANEL_IDS` in `packages/client/src/lib/layout/panel-ids.ts`): explorer
(files), git, forge (github), diagram (flow), database
(data), agent, browser, keychain, document, image, slide,
sheet, vector (illustrator), terminal, code (Monaco +
Problems), remote, 3d (blender), pcb (kicad), cad, music,
video, preferences (settings), layout, appearance. Panel
ids stay frozen; plugin folder names are the readable names.
PDF viewing and search are capabilities inside document/
explorer/omnibar surfaces, not panels, so they live in
those plugins (or `lib` when shared), not as plugins.
Anything not in a plugin, client, server, or lib does not
exist: the phase-0 inventory script must account for 100% of
`packages/client/src/` files before the first move, and its unmapped count is
a gate that only shrinks.

## Migration (strangler, each step shippable) <!-- req:multipackage-workspace-0039 -->

Ground rules for every step: branch off `dev`, one package <!-- req:multipackage-workspace-0040 -->
per merge, `git mv` to preserve history, import codemod in
the same commit as the move, dependency assignment derived
from an import scan of the moved files (not by hand), full
gate for the step (below). A step that cannot go green does
not merge; the previous state is always a working app.
Temporary re-export shims at old paths are allowed inside a
step only, with a shim-count gate that must reach zero before
the next step starts — shims never become the architecture.
The programme starts after the current freeze lifts (TODO
zero + client tested); inside the programme, short
announced windows cover steps 1 and 5, other work keeps
landing, and plugin extraction rides touch order.

0. **Prep, no moves.** Inventory script mapping every `packages/client/src/` <!-- req:multipackage-workspace-0041 -->
   file to its target package (unmapped = 0 required) — landed as
   `.dev/scripts/package-inventory.ts` + unit gate (3,719 files,
   unmapped 0, all 24 plugins counted; new domain segments fail
   by name until classified);
   baselines recorded (bundle JS/CSS, typecheck time/memory,
   verify duration, MCP tool count, panel list); import
   codemod + dep-assignment scripts in `.dev/scripts/`;
   import-boundaries extended to package names; known leaks
   (`lib → store/components/i18n` edges) given proper homes.
1. **Workspace skeleton.** Root workspaces + catalog with the <!-- req:multipackage-workspace-0042 -->
   current single package still in place. Prove `bun
   install`, CI, the desktop host scaffold (`.dev/ops/host/`),
   and the worktree flow survive workspaces before anything
   moves. The VM serving stack stays stopped; the desktop
   serves the live client.
   Spike the worktree `node_modules` symlink first: workspace
   links are symlinks inside `node_modules`, a symlinked root
   may resolve packages back to the main checkout. Fallback is
   per-worktree `bun install` from cache, measured.
2. **`packages/lib`, in substeps.** Contracts + settings <!-- req:multipackage-workspace-0043 -->
   schema first, then ui primitives/tokens/vendor, then i18n
   init, then shell (layout/toolbar/context/keybindings/
   theme). Shell is the most coupled; it goes last inside
   lib, after its dependencies are already in lib. CSS order
   and Tailwind `@source` are the risk: screenshot-diff the
   shell each substep.
3. **`resourcepacks/*`.** Move `.data/resourcepacks/<pack>` <!-- req:multipackage-workspace-0044 -->
   to root `resourcepacks/<pack>` as packages; split
   `packages/client/src/i18n` strings into the dockflow pack, other packs
   inherit via fallback until they override. Profile loading
   resolves by package exports, not relative paths. Pack ids
   and persisted keys unchanged.
4. **`packages/server`.** `packages/server/src` + `packages/client/src/db` move; <!-- req:multipackage-workspace-0045 -->
   entry point, drizzle config, .dev/ops/host paths updated;
   MCP tool count before = after; health + one procedure per
   domain verified. Native deps (pg, sharp, dugite,
   embedded-postgres, parcel watcher) get their honest
   manifest here.
5. **`packages/client`.** App shell, registry, Rsbuild <!-- req:multipackage-workspace-0046 -->
   config, `public/`, index.css move. Unextracted panels
   stay temporarily under `client` and leave one by one in
   step 6; the registry imports plugin components as they
   land. `apps/native` frontendDist updated and Mac build
   verified.
6. **Plugins, one merge each.** Pilot first: `pdf` <!-- req:multipackage-workspace-0047 -->
   (self-contained panel + lib, clear boundaries) end to end,
   retrospective, then `keychain` (proves the client-only
   boundary), then touch order for the rest, heaviest last:
   document/sheet/slide, image/vector, music/video, then
   3d/cad/pcb (WASM/native workers, parity checklists).
   Each extraction moves panel + domain lib + domain server
   procedures together — a plugin is never half-moved.
7. **Cleanup.** `@/` alias deleted, shims at zero, `packages/client/src/` <!-- req:multipackage-workspace-0048 -->
   gone, boundary baseline zero for client/server/keychain
   edges, Knip ignores shrunk, docs/AGENTS/PRD updated.
8. **Phase 2.** Task-runner spike, <!-- req:multipackage-workspace-0049 -->
   declaration emit/project references if typecheck still
   hurts, third-party plugin loading, cli/mcp apps if wanted.

Rough sizing in merges, not calendar: prep 2–3, skeleton 1, <!-- req:multipackage-workspace-0050 -->
lib 4–6, resourcepacks 2, server 2, client 2, pilot 2, each
further plugin 1 (23), cleanup 1–2. Total ≈ 40 merges spread
over normal work. That is the honest cost of 24 plugins;
the payoff is dependency ownership, affected-only typecheck,
and agent slices that stop colliding in one manifest.

## Gates (every step, no exceptions) <!-- req:multipackage-workspace-0051 -->

- Package typecheck + full typecheck (heavy-gate), unit <!-- req:multipackage-workspace-0052 -->
  tests colocated with moved code, Biome, Knip, boundary
  script, bundle size measured and reported (no arbitrary
  budgets), verify, health green, headless root +
  the moved panel actually rendering (panels, not just
  shell), hard-reload note for the maintainer.
- Singleton check: react/zustand/i18next resolve to one path <!-- req:multipackage-workspace-0053 -->
  per app. Install-from-clean check in CI for steps touching
  native deps. MCP tool count and panel list identical
  before/after steps 4–6.
- Import scan proves the moved package's manifest: every <!-- req:multipackage-workspace-0054 -->
  imported dep declared, every declared dep imported.
- Docs same-change: this plan's step status, AGENTS.md <!-- req:multipackage-workspace-0055 -->
  architecture, the PLAN TODO rows for this plan,
  ops/CI paths.

## Risks and mitigations <!-- req:multipackage-workspace-0056 -->

- **Duplicate singletons** (React, zustand, i18next) via <!-- req:multipackage-workspace-0057 -->
  linker giving two copies → broken hooks/context. Catalog
  pins + linker spike in step 1 + singleton gate.
- **Worktree flow breaks** (symlinked `node_modules`, slot <!-- req:multipackage-workspace-0058 -->
  allocator, integrator assumptions). Step-1 spike before
  moves; per-worktree install fallback measured.
- **Path-relative runtime lookups** (profiles, settings, <!-- req:multipackage-workspace-0059 -->
  pandoc/typst binaries, scramjet assets, data mirrors)
  silently miss after moves. Resolve via package exports /
  `import.meta.resolve`; grep gate for `../` escapes from
  packages; health + headless + one document conversion in
  every step's gate.
- **Plugin-to-plugin coupling** recreating the monolith. <!-- req:multipackage-workspace-0060 -->
  Hard rule above: shared part moves to `lib` first;
  boundary gate fails on plugin→plugin imports, no baseline.
- **Client/server leaks** through plugin `functions/` <!-- req:multipackage-workspace-0061 -->
  importing DOM or `components/` importing Bun/pg. Split
  tsconfigs + exports subpaths + boundary gate.
- **CSS/Tailwind drift**: `@source` lines, index.css import <!-- req:multipackage-workspace-0062 -->
  order, vendor exemptions. Visual baseline + shell
  screenshot diff in steps 2, 3, 5.
- **Bundle regressions** from barrels. Subpath exports, no <!-- req:multipackage-workspace-0063 -->
  mega-barrels; bundle size measured per step.
- **Translation drift** across packs. En-key parity gate <!-- req:multipackage-workspace-0064 -->
  against dockflow pack; fallback chain tested; missing key
  renders fallback, never the raw key, in any pack/language.
- **Persisted-state breakage**: profile ids, settings keys, <!-- req:multipackage-workspace-0065 -->
  layout records, panel ids are frozen during migration;
  a rename is a separate data migration, never a side
  effect of a file move.
- **Agent contention**: parity slices landing in old paths <!-- req:multipackage-workspace-0066 -->
  mid-extraction. Touch-order extraction, rerunnable
  codemod, the integrator serialises landing, short windows
  for steps
  1 and 5. Pre-rewrite branches cherry-pick, never merge.
- **Lockfile/catalog drift**: one lockfile, catalog for <!-- req:multipackage-workspace-0067 -->
  shared deps, Renovate updated to workspace paths.
- **God-files** (`layout.ts`, `index.css`, part-* splits) <!-- req:multipackage-workspace-0068 -->
  move as-is; splitting them is separate work, not smuggled
  into a move commit. Mutable module state across part-*
  files stays a known constraint (state-object refactor
  first where needed).

## Rollback <!-- req:multipackage-workspace-0069 -->

Every step is one direct-push batch on `dev` with no data <!-- req:multipackage-workspace-0070 -->
migration, no persisted-key change, and no schema change,
so rollback is `git revert` of that batch — the previous
state is a working
app by construction. Steps are ordered so a revert never
strands later work: nothing outside a step depends on it
until the next step merges. If a step goes red after merge
(dev CI, live client), revert first, diagnose on the branch,
re-land fixed; never fix-forward through a broken live
client. `main` only ever receives promotions of green `dev`,
so a bad step cannot reach a release. The one irreversible
surface is none: package names are private and unpublished,
pack ids unchanged, `apps/native` already moved and proven.

## Decisions <!-- req:multipackage-workspace-0071 -->

Decision: the tree above, plugins not <!-- req:multipackage-workspace-0072 -->
packages for domains, components/functions, one file per
feature, db in server, contracts in lib, translations per
resourcepack, i18n init in lib, no cli/mcp apps for now,
renames (3d/forge/code/pcb/diagram, Problems into code).

Still open, needed before step 1: <!-- req:multipackage-workspace-0073 -->

Review verdict: the tree, contracts and strangler order <!-- req:multipackage-workspace-0074 -->
are sound; the cost is honest (~40 merges) and every step
reverts cleanly. The two real risks are the linker
(singletons/worktree flow) and agent contention, both
gated by spikes before moves. Nothing starts until the
freeze lifts and the maintainer approves.

<!-- req:multipackage-workspace-0075 -->

| # | Decision | Options | Recommendation | While deferred |
|---|---|---|---|---|
| D1 | Linker | Bun isolated linker / default hoisted | **Isolated, spike-proven** | TODO | <!-- req:multipackage-workspace-0092 -->
| D2 | Cadence | Strangler riding other work / big-bang | **Strangler, extraction and plugin conversion together** | TODO | <!-- req:multipackage-workspace-0093 -->
| D3 | Publishing | Private / publish now | **Private now, exports publishable-clean** | TODO | <!-- req:multipackage-workspace-0094 -->
| D4 | Third-party plugins/packs | In-tree only / runtime drop-in | **Runtime user-editable drop-in plugins in `.data` from the start; no marketplace, sandbox or signing gate** | Same decision as Cordis D2 | <!-- req:multipackage-workspace-0095 -->
| — | Whole plan | Approve / defer / reject | **Approved 2026-12-29** | TODO implementation | <!-- req:multipackage-workspace-0096 -->

Sequencing: Cordis spike/facade rides steps 0-2 and its <!-- req:multipackage-workspace-0076 -->
pilot is step 6's pilot (one programme, two plans). Deep
links (HTTPS form) and host update (manifest + server
apply) are independent and can land before step 1; host
update's staging layout must stay path-agnostic so the
step-4 server move does not strand it.

## Acceptance criteria <!-- req:multipackage-workspace-0077 -->

- Clean-checkout `bun install`; dev stack, health, headless <!-- req:multipackage-workspace-0078 -->
  panels, e2e green; desktop live client loads; native
  build verified on Mac/CI.
- Tree exactly as decided; `packages/client/src/` and `@/` gone; every file <!-- req:multipackage-workspace-0079 -->
  accounted for by the inventory gate.
- Per-package affected typecheck works; full typecheck no <!-- req:multipackage-workspace-0080 -->
  longer OOMs under normal parallel load (measured).
- Boundary gate enforces the DAG with zero baseline for <!-- req:multipackage-workspace-0081 -->
  client/server/keychain/plugin→plugin edges.
- Bundle size and latency measured and reported, no <!-- req:multipackage-workspace-0082 -->
  regression left unexplained; MCP tool count
  and panel list identical to pre-migration.
- Every dependency has exactly one owning package (shared <!-- req:multipackage-workspace-0083 -->
  via catalog); Knip ignore list shrunk, not grown.
- Each resourcepack loads with its own translations; <!-- req:multipackage-workspace-0084 -->
  fallback chain verified per pack/language.
