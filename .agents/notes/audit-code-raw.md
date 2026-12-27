# Code audit — raw findings (no fixes)

Scope: `src/` excluding vendor `src/components/hairline/` + `src/components/react-bits/` (208 files: 135 tsx, 70 ts, 3 css), plus `settings.json`, `docs/parity/document.md` (read-only). Rules: `AGENTS.md` (read first). Method: grep/import-graph approximation; every claim carries file:line. Counts are raw grep counts unless labelled curated.

## 1) TODO / FIXME / HACK / XXX in src (vendor excluded)

- **Total: 0** (case-sensitive word-boundary; also 0 case-insensitive). Grouped: none.
- Near-miss markers (not TODO-family): 1
  - src/lib/browser-bridge.ts:201 `/** Extension detection stub: page global + shell global. */`
- Note: repo-root `TODO.md` exists but is outside `src/` scope; `biome-ignore` suppressions in src: 95 occurrences (not counted above).

## 2) Dead code (approx. via grep / import graph)

### 2a. Files never imported by any other src file: 32
- shadcn/ui primitives never imported: **28** files, 3667 lines (AGENTS.md: all shadcn components installed deliberately — library inventory, but dead weight in tree/bundle graph if tree-shaken):
  - src/components/ui/accordion.tsx (69 lines)
  - src/components/ui/aspect-ratio.tsx (22 lines)
  - src/components/ui/attachment.tsx (195 lines)
  - src/components/ui/breadcrumb.tsx (102 lines)
  - src/components/ui/bubble.tsx (123 lines)
  - src/components/ui/button-group.tsx (78 lines)
  - src/components/ui/calendar.tsx (184 lines)
  - src/components/ui/card.tsx (87 lines)
  - src/components/ui/carousel.tsx (228 lines)
  - src/components/ui/chart.tsx (336 lines)
  - src/components/ui/code-block.tsx (236 lines)
  - src/components/ui/combobox.tsx (272 lines)
  - src/components/ui/direction.tsx (4 lines)
  - src/components/ui/drawer.tsx (208 lines)
  - src/components/ui/hover-card.tsx (45 lines)
  - src/components/ui/input-otp.tsx (83 lines)
  - src/components/ui/item.tsx (188 lines)
  - src/components/ui/marker.tsx (67 lines)
  - src/components/ui/message-scroller.tsx (127 lines)
  - src/components/ui/message.tsx (84 lines)
  - src/components/ui/native-select.tsx (54 lines)
  - src/components/ui/navigation-menu.tsx (160 lines)
  - src/components/ui/pagination.tsx (117 lines)
  - src/components/ui/questionnaire.tsx (314 lines)
  - src/components/ui/radio-group.tsx (35 lines)
  - src/components/ui/spinner.tsx (16 lines)
  - src/components/ui/toggle-group.tsx (85 lines)
  - src/components/ui/trace.tsx (148 lines)
- Non-ui never imported: **4** (2 are entry points, expected):
  - src/hooks/use-highlighted-code.ts (72 lines)
  - src/index.tsx (14 lines)
  - src/rsbuild-env.d.ts (8 lines)
  - src/server/index.ts (230 lines)
  - Real dead file: `src/hooks/use-highlighted-code.ts:5` `useHighlightedCode` — no importer; its dependency `src/lib/highlighter.tsx:111` `highlightCode` is likewise only reachable through it (check: highlighter importers = ['src/hooks/use-highlighted-code.ts']).

### 2b. Exports never imported elsewhere (excl. ui/): 278
- **Truly dead (name occurs only at its definition in all of src): 54**
  - src/components/LanguageMenu.tsx:79 `TitlebarLanguageMenu`
  - src/components/LanguageMenu.tsx:92 `StatusBarLanguageMenu`
  - src/components/Omnibar.tsx:468 `HeaderOmnibar`
  - src/components/Omnibar.tsx:474 `StatusBarOmnibar`
  - src/components/Omnibar.tsx:507 `SidebarOmnibar`
  - src/components/SettingsButton.tsx:22 `HeaderSettingsButton`
  - src/components/SettingsButton.tsx:42 `StatusBarSettingsButton`
  - src/components/ThemeEditor.tsx:398 `currentThemeOverrides`
  - src/components/chat/api.ts:51 `ChatClient`
  - src/db/browser-schema.ts:40 `BrowserHistoryRow`
  - src/db/browser-schema.ts:60 `BrowserBookmarkRow`
  - src/db/browser-schema.ts:84 `BrowserDownloadRow`
  - src/db/browser-schema.ts:100 `BrowserSessionRow`
  - src/db/clipboard-schema.ts:41 `ClipboardItemRow`
  - src/db/document-schema.ts:45 `DocumentStateRow`
  - src/db/document-schema.ts:46 `NewDocumentStateRow`
  - src/db/github-auth-schema.ts:31 `GithubConnection`
  - src/db/github-auth-schema.ts:32 `NewGithubConnection`
  - src/db/keychain-schema.ts:37 `KeychainVault`
  - src/db/keychain-schema.ts:38 `NewKeychainVault`
  - src/db/keychain-schema.ts:70 `KeychainItem`
  - src/db/keychain-schema.ts:71 `NewKeychainItem`
  - src/db/pdf-schema.ts:42 `PdfAnnotationRow`
  - src/db/pdf-schema.ts:43 `NewPdfAnnotationRow`
  - src/hooks/use-highlighted-code.ts:5 `useHighlightedCode`
  - src/lib/browser-blocklist.ts:132 `isBlockedUrl`
  - src/lib/browser-bridge.ts:141 `autofillBrowserPage`
  - src/lib/browser-url.ts:17 `BROWSER_ASSETS_PATH`
  - src/lib/browser-url.ts:18 `BROWSER_WISP_PATH`
  - src/lib/browser-url.ts:45 `unproxiedUrl`
  - src/lib/clipboard.ts:166 `getClipboardHistory`
  - src/lib/clipboard.ts:325 `clipboardSupported`
  - src/lib/clipboard.ts:329 `clipboardPermission`
  - src/lib/document.ts:26 `LEGACY_PDF_PANEL_ID`
  - src/lib/document.ts:249 `openDocumentUrl`
  - src/lib/highlighter.tsx:111 `highlightCode`
  - src/lib/keychain-autofill.ts:141 `buildFillScript`
  - src/lib/keychain-passkey.ts:236 `parseAuthenticatorData`
  - src/lib/keychain-passkey.ts:299 `KeychainHostMessage`
  - src/lib/layout.ts:655 `getDockviewApi`
  - src/lib/layout.ts:892 `closeSecondarySidebar`
  - src/lib/layout.ts:898 `edgeAreaOfGroup`
  - src/lib/omnibar.ts:295 `isOmnibarPaletteOpen`
  - src/lib/pdf.ts:18 `PDF_FILE_COMPONENT`
  - src/lib/pdf.ts:25 `pdfPathFromPanelId`
  - src/lib/pdf.ts:29 `isPdfPath`
  - src/lib/pdf.ts:88 `openPdfPath`
  - src/lib/pdf.ts:92 `openPdfUrl`
  - src/lib/theme.ts:520 `EMPTY_THEME_OVERRIDES`
  - src/panels/PdfPanel.tsx:1857 `PdfFilePanel`
  - src/server/browser.ts:323 `browserAssetPaths`
  - src/server/browser.ts:664 `browserDownloadFileResponse`
  - src/server/document-tools.ts:21 `TYPST_VERSION`
  - src/server/keychain.ts:309 `KeychainRouter`
- Exported but only used inside its own file (unnecessary export, not dead code): 224 — sample: src/components/AnimatedIcon.tsx:95 `AnimatedIconHandle`, src/components/AnimatedIcon.tsx:134 `useIconAnimationEnabled`, src/components/AnimatedIcon.tsx:243 `PanelRightOpen`, src/components/GroupHeaderActions.tsx:37 `TabPlusAlignment`, src/components/LanguageMenu.tsx:26 `LanguageMenuLocation`, src/components/LanguageMenu.tsx:28 `LANGUAGES`, src/components/LanguageMenu.tsx:34 `useLanguageMenuLocation`, src/components/SettingsButton.tsx:12 `SettingsButtonLocation`, src/components/SettingsButton.tsx:14 `useSettingsButtonLocation`, src/components/ShellLayout.tsx:76 `applyShellLayout`, src/components/SidebarSection.tsx:53 `SidebarSectionView`, src/components/ThemeEditor.tsx:44 `ThemeEditor`, src/components/Tip.tsx:16 `registerTooltip`, src/components/Tip.tsx:20 `TooltipOptions`, src/components/Tip.tsx:27 `useTooltip`, src/components/browser/icons.tsx:46 `BrowserIcon`, src/components/browser/use-browser-address.ts:15 `UseBrowserAddressOptions`, src/components/chat/api.ts:21 `ConversationKind`, src/components/chat/api.ts:94 `ChatMirror`, src/components/chat/chat-view.tsx:40 `GatewayModels`, src/components/chat/composer.tsx:9 `MAX_ATTACHMENT_BYTES`, src/components/chat/composer.tsx:11 `Attachment`, src/components/chat/composer.tsx:89 `AttachmentChips`, src/components/chat/composer.tsx:128 `ChatComposerProps`, src/components/chat/message-view.tsx:31 `JsonDetails` …
- Caveat: name-based grep; dynamic/string references and re-export barrels can false-positive. Types included.

### 2c. Panels registered but unreachable
- Registered panels: 12 in `PANEL_IDS` src/lib/layout.ts:76 / `PANEL_REGISTRY` src/lib/layout.ts:105: files, git, github, editor, flow, data, chat, browser, keychain, document, terminal, settings. All 12 also appear as `general.startPanel` options in settings.json and are openable via pinned/start/omnibar paths — **none fully unreachable** by this check.
- `PdfPanel`/`PdfFilePanel` (src/panels/PdfPanel.tsx:1812, src/panels/PdfPanel.tsx:1857): **not registered** — legacy `pdf`/`pdf-file` component slots route to DocumentPanel (src/lib/layout.ts:220, src/lib/layout.ts:216); only `PdfViewer` is reused by DocumentPanel (src/panels/DocumentPanel.tsx:100). The standalone PdfPanel shell (own mode/search bars, upload, toolbar contributions) is dead surface inside a live file.
- `editor` panel vs `editor-file`: generic EditorPanel registered at src/lib/layout.ts:116 and per-file at src/lib/layout.ts:224 — both reachable (start panel / openFile), not dead, but duplicate registration to be aware of.

### 2d. Settings fields not wired
- Schema fields: 70 in settings.json. With **zero references in src: 1**
  - `chat.gatewayUrl` (settings.json:819) — zero src references. Description itself admits it: 'stored for reference… editing it here does not reroute requests'; server reads `LITELLM_BASE_URL` instead (src/server/chat.ts:25).
- All other 69 keys have ≥1 src reference (many applied centrally in `src/lib/settings.ts`, e.g. omnibar backdrop `src/lib/settings.ts:427`, secondary-panel toggle seed `src/lib/settings.ts:481`).
- Reverse gap: `appearance.animateIcons` IS in settings.json and read at src/components/AnimatedIcon.tsx:88 but its comment claims 'not in settings.json yet' (src/components/AnimatedIcon.tsx:135) — stale comment, field is wired.

## 3) Client-side processing vs server-processing rule
Rule (AGENTS.md): 'Everything through the server, client frontend only… formula calc, file parsing/conversion/export, search, git, DB, AI, browser proxy, rendering heavy work on the server. Exceptions: keychain vault crypto + UI state.' Keychain crypto/OTP/passkey (`src/lib/keychain-*.ts`) exempt, not listed. Curated heavy parse/compute/conversion in client:

- PDF manipulation (pdf-lib): merge/split/reorder/rotate/form-fill/redact in browser — src/lib/document-pdf.ts:13
- PDF parse/render/search/text-extract (pdf.js) in browser — src/lib/pdf-engine.ts:139
- PDF text → Tiptap conversion heuristic in browser — src/lib/pdf-engine.ts:279
- Tiptap JSON <-> Typst conversion + Typst parser in browser (532 lines) — src/lib/document-typst.ts:4
- Mermaid parse+render to SVG in browser — src/panels/FlowPanel.tsx:490
- Diagram export PNG rasterisation in browser (canvas) — src/panels/FlowPanel.tsx:748
- Mermaid flowchart parse/generate + auto-layout (layoutModel/fitGroups) in browser — src/lib/diagram-model.ts:461
- Syntax highlighting (shiki) in browser — via dead hook, see 2a — src/lib/highlighter.tsx:2
- Git diff parse + word-diff tokenize in browser — src/panels/GitPanel.tsx:4
- Chat diff parse in browser — src/components/chat/message-view.tsx:3
- Document find/replace-all + word/char counting over full doc in browser — src/components/document/WysiwygEditor.tsx:84
- Outline extraction from doc/source in browser — src/lib/document-typst.ts:495
- Keychain import parsing: Bitwarden JSON + CSV parse in browser (adjacent to exempt crypto; parsing itself not crypto) — src/lib/keychain-vault.ts:242
- QR decode (jsQR) + QR generation in browser (keychain-adjacent) — src/lib/keychain-otp.ts:1
- Password strength scoring (zxcvbn) in browser (keychain-adjacent) — src/lib/keychain-crypto.ts:5
- Monaco language tokenizers (mermaid/typst Monarch) + editor diff/search in browser — src/lib/mermaid-lang.ts:24
- Chat markdown parsing/rendering custom parser in browser — src/components/chat/markdown.tsx:210
- Clipboard rich/image conversion (blob<->dataURL, HTML) in browser — src/lib/clipboard.ts:465
- Colour parsing/conversion + theme var derivation in browser — src/lib/color.ts:16
- Browser URL codec/blocklist matching in browser (proxy itself is server) — src/lib/browser-url.ts:27
- Compliant counter-examples (server): pandoc/Typst compile src/server/document-tools.ts:195, file search ripgrep src/server/files.ts:187, git src/server/git.ts:4, browser upstream fetch src/server/browser.ts:225.
- Judgement calls: Tiptap editing/rendering, Monaco editing, xterm, React Flow interaction, virtualised grids = UI rendering/input (allowed); the items above go beyond rendering into parse/convert/compute.

## 4) AGENTS.md violations
### 4a. Native `title=` attributes (rule: custom Tip, never native title=)
- src/components/browser/BrowserSidebar.tsx:82 on <button>: `title={url}`
- src/components/browser/NewTabPage.tsx:39 on <button>: `title={url}`
- src/panels/BrowserPanel.tsx:994 on <span> (address bar): `title={url}`
- src/components/document/PdfTools.tsx:424 on <Label> (renders <label>): `title={field.name}`
- Not violations: `title=` on <iframe> is an a11y name, not a tooltip (src/components/document/SourceEditor.tsx:217, src/panels/BrowserPanel.tsx:1123); remaining `title=` are component props (PanelError/PdfTools/message-view), e.g. src/components/FileTree.tsx:379.
- Total native-tooltip violations: **4**.

### 4b. Secondary headers/toolbars inside panels (rule: tools in titlebar via contributions; no secondary headers)
- Document mode bar (h-9 border-b) — src/panels/DocumentPanel.tsx:1110
- PDF viewer chrome bar (h-9 border-b) — src/panels/PdfPanel.tsx:1252
- PDF search bar (h-9 border-b) — src/panels/PdfPanel.tsx:1468
- WYSIWYG formatting bar (h-9 border-b) — src/components/document/WysiwygEditor.tsx:288
- WYSIWYG link bar (h-9 border-b) — src/components/document/WysiwygEditor.tsx:540
- WYSIWYG find/replace bar (h-9 border-b) — src/components/document/WysiwygEditor.tsx:585
- Typst preview header (h-9 border-b) — src/components/document/SourceEditor.tsx:184
- Browser nav row (border-b) — src/panels/BrowserPanel.tsx:957
- Browser find bar (border-b) — src/panels/BrowserPanel.tsx:1019
- Browser view-source bar (border-b) — src/panels/BrowserPanel.tsx:1088
- Comments in code rationalise several as 'viewer/editor chrome'; AGENTS.md has no such exception (apps may have own *sidebars* only). Find/link bars are transient; mode/formatting/viewer/nav bars are permanent secondary toolbars. Count: **10 bars (6 permanent, 4 transient)**.

### 4c. Native colour inputs (rule: react-colorful everywhere, no native colour inputs)
- `input type=color` occurrences: **0** []. Compliant: react-colorful src/components/ColorPicker.tsx:2. (Settings field type 'color' is schema, not a native input.)

### 4d. Static lucide-react icons where animated equivalent exists (sample)
- lucide-animated exports available: 440 icons. Static lucide-react imports (excl. ui/ primitives) whose exact name exists animated: **9 imports across 7 files**. Sample (first 30):
  - src/components/GlobalContextMenu.tsx:1 `Eye`
  - src/components/FileTree.tsx:2 `Copy`
  - src/components/ClipboardManager.tsx:1 `Search`
  - src/components/GitHubConnectDialog.tsx:2 `Check`
  - src/components/GitHubConnectDialog.tsx:2 `Copy`
  - src/components/GitHubConnectDialog.tsx:2 `LoaderCircle`
  - src/components/chat/message-view.tsx:1 `LoaderCircle`
  - src/components/document/DocumentSidebar.tsx:2 `Check`
  - src/lib/file-icons.tsx:1 `FolderOpen`
- Most repeated: Copy×2, Check×2, LoaderCircle×2, Eye×1, Search×1, FolderOpen×1
- Plus 24 ui/ primitive files importing static lucide-react (shadcn-generated; animated equivalents exist for e.g. ChevronDown/Check/X/Search/Copy).
- Note: some static choices are documented no-equivalent (e.g. src/components/document/WysiwygEditor.tsx:54 WysiwygEditor comment, Printer in PdfPanel) — those names are absent from the animated set and not counted.

### 4e. Alpha-tint tab styles (rule: tab pill solid button variables, no alpha tints)
- Pill active/inactive fills are solid vars (compliant). Alpha/transparent mixes in tab CSS:
  - filled active-tab button hover — src/index.css:1860 `color-mix(in oklch, var(--primary-foreground) 22%, transparent)`
  - filled+fill-highlight active-tab button hover — src/index.css:2981 `color-mix(in oklch, var(--highlight-solid-foreground) 22%, transparent)`
  - dirty dot alpha class (overridden to solid var in CSS index.css .dv-tab [class~=bg-foreground/70]) — src/components/DockviewTab.tsx:65 `bg-foreground/70`
- Solid color-mix tints (not alpha, but 'tint' in the plain sense) for filled inactive/hover tabs: src/index.css:1830, src/index.css:1857, src/index.css:2968, src/index.css:2995 in src/index.css; highlight 'fill' tinted fill for molded/flat src/index.css:2438.
- Verdict: pill itself compliant; **2 transparent-mix hovers** breach the no-alpha wording if read UI-wide; filled-style tints are by design but contradict a strict reading.

### 4f. Stacked margin+padding+gap in shell CSS (rule: one owner per container; sample worst)
- CSS rules in src/index.css declaring ≥2 of margin/padding/gap: **29**; all three: 2. Worst/sample:
  - src/index.css:1202 `[data-collapsible="icon"] [data-shell-element="toolbar-actions"] button` — margin+padding+gap
  - src/index.css:1151 `[data-collapsible="icon"] [data-sidebar="menu-button"]` — margin+padding+gap
  - src/index.css:2316 `> .dv-react-part` — margin+padding
  - src/index.css:2246 `.dockflow-main-card .dv-edge-group:not(.dv-edge-collapsed)` — margin+padding
  - src/index.css:2233 `.dockflow-main-card .dv-view:not(.dv-floating-overlay-host .dv-view)` — margin+padding
  - src/index.css:2212 `.dockflow-main-card .dv-shell-middle-column .dv-grid-view` — margin+padding
  - src/index.css:2190 `.dockflow-main-card .dv-shell-middle-column` — margin+padding
  - src/index.css:2126 `.dockflow-main-card` — margin+padding
  - src/index.css:2109 `html[data-tab-style="flat"] .dv-tabs-and-actions-container .dv-tabs-container` — padding+gap
  - src/index.css:2080 `html[data-tab-style] .dv-tabs-overflow-dropdown-default` — margin+padding
  - src/index.css:2026 `html[data-tab-style="pill"] .dv-tabs-and-actions-container [data-group-id] button` — margin+padding
  - src/index.css:1955 `html[data-tab-style] .dv-tab` — margin+padding
  - src/index.css:1949 `html[data-tab-style] .dv-tabs-and-actions-container .dv-tabs-container` — padding+gap
  - src/index.css:1840 `html[data-tab-style="molded"] .dv-tabs-and-actions-container .dv-tabs-container` — padding+gap
  - src/index.css:1834 `html[data-tab-style="filled"] .dv-tabs-and-actions-container .dv-tabs-container` — padding+gap
- Caveat: the 2 all-three rules are zero-resets (padding:0/gap:0/margin-inline:auto, collapsed rail), not additive stacking. Margin on a rule may target children vs container padding/gap; geometry verification (AGENTS.md maintenance log) claims de-stacked shell spacing — these are textual candidates, not measured double-spacing. Tailwind class stacking in shell TSX not sampled here.

## 5) docs/parity/document.md — unchecked boxes existing features already (at least partly) satisfy
- Parity file: 789 unchecked, 0 checked. **Not edited.** Candidates below = feature exists in code; 'satisfy' still needs Word-behaviour verification per parity header, so treat as flip-candidates pending verification, not proof. Partial = core exists, box wording broader.
- [ ] parity:40 'New blank document' — full; DocumentPanel new/template blank — src/panels/DocumentPanel.tsx:849
- [ ] parity:41 'New from template gallery (built-in templates)' — partial (4 templates, no gallery/search/preview); DOCUMENT_TEMPLATES blank/report/letter/resume — src/lib/document.ts:279
- [ ] parity:44 'Open local file' — partial (upload/drag-drop + workspace path + URL; format set §22 subset); uploadAndOpen — src/panels/DocumentPanel.tsx:655
- [ ] parity:50 'Save (in place, current format)' — full-ish; file.save contribution — src/panels/DocumentPanel.tsx:868
- [ ] parity:51 'Save As (new name, location, format)' — partial (path+ext, no location picker); SaveAs dialog — src/panels/DocumentPanel.tsx:194
- [ ] parity:53 'AutoSave toggle + interval' — partial (toggle via document.autosave, no interval UI); autosave effect — src/panels/DocumentPanel.tsx:151
- [ ] parity:71 'Export to PDF' — partial (no range/markup/bookmark options); exportAs('pdf') — src/panels/DocumentPanel.tsx:760
- [ ] parity:73 'Export: change file type' — partial (pandoc formats md/html/latex/typst/docx/odt/plain/pdf); exportItems — src/panels/DocumentPanel.tsx:820
- [ ] parity:116 'Bold, Italic, Underline' — full; toggleBold/Italic/Underline — src/components/document/WysiwygEditor.tsx:326
- [ ] parity:119 'Strikethrough' — partial (single only); toggleStrike — src/components/document/WysiwygEditor.tsx:347
- [ ] parity:122 'Text highlight colour' — partial (default highlight, no palette); Highlight extension — src/components/document/WysiwygEditor.tsx:353
- [ ] parity:139 'Bullets: toggle' — partial (toggle only, no library/define); toggleBulletList — src/components/document/WysiwygEditor.tsx:366
- [ ] parity:140 'Numbering: toggle' — partial (toggle only); toggleOrderedList — src/components/document/WysiwygEditor.tsx:372
- [ ] parity:145 'Align left / center / right / justify' — full; setTextAlign ×4 — src/components/document/WysiwygEditor.tsx:391
- [ ] parity:154 'Horizontal line insertion' — full; setHorizontalRule — src/components/document/WysiwygEditor.tsx:438
- [ ] parity:180 'Find (Ctrl+F)' — partial (find bar + next, no nav-pane results); findInEditor/find bar — src/components/document/WysiwygEditor.tsx:84
- [ ] parity:182 'Replace (Ctrl+H), Replace All' — partial (replace one/all, no formatting/wildcards); replaceOne/replaceAll — src/components/document/WysiwygEditor.tsx:231
- [ ] parity:184 'Select: all (Ctrl+A)' — full (editor default); Tiptap/ProseMirror default — src/components/document/WysiwygEditor.tsx:9
- [ ] parity:189 'Undo (Ctrl+Z)' — partial (no history dropdown); chain().undo() — src/components/document/WysiwygEditor.tsx:454
- [ ] parity:190 'Redo / Repeat (Ctrl+Y' — partial (redo, no repeat F4); chain().redo() — src/components/document/WysiwygEditor.tsx:461
- [ ] parity:212 'Insert table grid picker' — partial (3×3 header row insert; add/delete row/col/table); insertTable — src/components/document/WysiwygEditor.tsx:432
- [ ] parity:223 'Pictures: insert from file' — partial (file picker, base64 embed); setImage — src/components/document/WysiwygEditor.tsx:534
- [ ] parity:264 'Hyperlink insert/edit/remove' — partial (URL set/unset; check exact box wording); setLink/unsetLink — src/components/document/WysiwygEditor.tsx:551
- [ ] parity:273 'New comment on selection' — partial (quote-anchored comments, resolve/delete, sidebar); addComment/comments sidebar — src/panels/DocumentPanel.tsx:900
- [ ] parity:278 'Header gallery + insert; edit header' — partial (pageSetup header/footer text, Typst preamble); PageSetup header/footer — src/lib/document.ts:152
- [ ] parity:280 'Page number: top/bottom/margins/current position' — partial (pageNumbers toggle in page setup); pageNumbers — src/lib/document.ts:154
- [ ] parity:366 'Margins presets' — partial (marginCm single value); marginCm — src/lib/document.ts:149
- [ ] parity:369 'Paper size presets' — partial (a4/us-letter/a5/a3); paper union — src/lib/document.ts:148
- [ ] parity:533 'Status-bar word count live' — partial (words+chars in status, no dialog breakdown); counts status — src/panels/DocumentPanel.tsx:1042
- [ ] parity:600 'Navigation pane: headings, pages' — partial (outline sidebar + jump + omnibar); outlineFromDoc + DocumentSidebar — src/components/document/DocumentSidebar.tsx:14
- [ ] parity:606 'Zoom slider + percentage' — partial (PDF zoom; WYSIWYG page width fixed); pdf.defaultZoom/PdfViewer — src/panels/PdfPanel.tsx:24
- [ ] parity:861 'Print preview (Backstage)' — partial (PDF print button; check box scope); Printer button — src/panels/PdfPanel.tsx:24
- Candidate count: **32** boxes with existing implementation (majority partial). Architecture boxes at parity top (server-side processing) are NOT satisfied — see §3.

## 6) Security smells
### 6a. .env exposure paths
- Guards present (basename check `.env`/`.env.*` except `.env.example`): files src/server/files.ts:32, document src/server/document.ts:76, pdf src/server/pdf.ts:53, git path validation src/server/git.ts:72, ACP fs src/server/acp.ts:191, watcher src/server/index.ts:65, ripgrep exclusions src/server/files.ts:205.
- **Symlink-alias bypass (all file APIs):** guards check the *requested* basename; `assertRealPathInside` only checks the real path stays inside root, never re-checks env basename of the resolved target (src/server/files.ts:84). A symlink `notes.txt -> .env` (or hardlink) inside root therefore passes files.read/copy, document.readFile, pdf read, ACP read. Same pattern in document/pdf/acp realpath helpers.
- **Git whole-diff leak:** `git.diff` with no path returns full worktree/staged diff with no env filtering (src/server/git.ts:143); if `.env` is tracked/staged/modified its content is in the response. `git.status` also lists `.env` path (src/server/git.ts:86). Path-scoped diff/show are guarded.
- **Terminal inherits full server env:** PTY spawn `env: {...process.env}` (src/server/index.ts:190) — any authenticated account gets shell + every secret in env + can `cat .env`; auth-gated (src/server/index.ts:97) but no per-user isolation. By-design for single owner; smell for multi-account.
- ACP agents: env allowlisted (good, src/server/acp.ts:40) but agent fs read shares symlink bypass above; agent terminal tool scope should be re-checked against .env.
- Pandoc `--sandbox` (src/server/document-tools.ts:195) + Typst `--root` temp dir (src/server/document-tools.ts:13) — no .env include path found. Browser assets route serves only allowlisted bundles (src/server/browser.ts:310).

### 6b. Auth gating — public tRPC procedures
- Public (`t.procedure`, no session) procedures: **3**
  - src/server/trpc.ts:29 `health: t.procedure.query(async () => ({`
  - src/server/trpc.ts:34 `me: t.procedure.query(({ ctx }) => ctx.session?.user ?? null),`
  - src/server/trpc.ts:35 `authProviders: t.procedure.query(() => configuredProviders),`
- Everything else uses `protectedProcedure` (src/server/procedure.ts:12); count of protectedProcedure references in server: 151.
- Non-tRPC public routes: `/api/health` with `access-control-allow-origin: *` (src/server/index.ts:143), browser asset bundles public by design (src/server/browser.ts:351), Better Auth handler (src/server/index.ts:93). Terminal/watch/chat/ACP-events/browser(non-asset)/pdf routes session-checked in index/handlers.
- `health` tRPC + `/api/health` disclose DB up/down + server time unauthenticated; `authProviders` discloses configured OAuth providers; `me` returns null when signed out (safe).

### 6c. SSRF guard gaps
- Browser upstream: strong guard — scheme, metadata, DNS resolve+private check, per-redirect re-check (src/server/browser.ts:111, src/server/browser.ts:267). Gaps:
  - DNS TOCTOU/rebinding: fetch re-resolves after check — documented in code (src/server/browser.ts:107).
  - IPv6 private check incomplete: only `::1`, `fe80:`, `fc`/`fd` prefixes, `::ffff:127./10./192.168.` (src/server/browser.ts:77) — misses `::` unspecified, link-local fe80::/10 beyond fe80: (fe90–febf), `::ffff:172.16–31.`, `::ffff:169.254.`, `::ffff:100.64–127.`, IPv4 192.0.0.0/24, 198.18.0.0/15.
  - `allowLocalNetwork` short-circuits after metadata-hostname check, so a public name resolving to 169.254.169.254 is allowed when local network is on (src/server/browser.ts:122).
  - Wisp `allow_private_ips` is a **global mutable** toggled per socket (src/server/browser.ts:495) — concurrent sessions with different settings race; last writer wins for all wisp connections.
- **PDF proxy weaker:** `assertProxyableUrl` checks hostname string only — no DNS resolution check, LAN/tailnet/private ranges allowed by design, and `redirect: 'follow'` with **no per-hop re-validation**, so a public URL can redirect to 127.0.0.1/metadata (src/server/pdf.ts:124, src/server/pdf.ts:155). Also misses `::ffff:127.0.0.1`, 0.0.0.0/8 variants, fe80::/10, fc00::/7. Auth-gated + PDF magic check mitigate content, not SSRF reachability (timing/error oracle + internal GET).
- Document URL open: fetches via pdf/document proxy paths above — inherits PDF-proxy gaps. Check document router fetch: no direct fetch in document.ts.
- User-supplied DB connection hosts (src/server/database.ts:20) and git remotes are intentional SSRF-shaped features (authenticated, by design); SQLite path + DB host have no private-range restriction — note only.
- Fixed-URL fetches (GitHub API, HIBP range, Google APIs, LiteLLM env URL) — no user-controlled host, no SSRF. LiteLLM base from env (src/server/chat.ts:25).

---
Summary counts: TODO-family=0; never-imported files=32 (ui 28); truly-dead exports=54; internal-only exports=224; unwired settings=1/70; client-processing items=20; native title=4; in-panel bars=10; native colour inputs=0; static-lucide-with-animated=9; parity candidates=32/789 unchecked; public tRPC=3.
