import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * RTL logical-properties ratchet (PLAN 54, language-pack plan §8.4):
 * chrome surfaces convert from physical Tailwind utilities
 * (ml-/mr-/pl-/pr-/left-/right-/text-left/border-r) to logical ones
 * (ms-/me-/ps-/pe-/start-/end-/text-start/border-e) as they are
 * touched, so `dir="rtl"` mirrors them. Canvas/editor surfaces stay
 * physical by design and are out of scope. A surface joins the scope
 * list in the same change that converts it, and stays at zero.
 * Intentionally physical and therefore unlisted: `left-1/2`
 * centring paired with `-translate-x-1/2` (dialog, alert-dialog,
 * resizable) and utilities keyed to an explicit physical
 * `side=left|right` API (sheet, sidebar, tooltip arrow), which must
 * not mirror when the document direction flips.
 */
const CONVERTED_SURFACES = [
  'packages/lib/src/components/AppSearchInput.tsx',
  'plugins/code/components/EditorBreadcrumbs.tsx',
  'packages/lib/src/components/FormErrorSummary.tsx',
  'plugins/forge/components/GitHubBrowser.tsx',
  'packages/lib/src/components/NumericInput.tsx',
  'packages/lib/src/components/PanelSidebar.tsx',
  'plugins/layout/components/ShellEditPanel.tsx',
  'plugins/appearance/components/ThemeEditor.tsx',
  'packages/client/src/components/WindowOverview.tsx',
  'packages/client/src/components/WorkspaceInvites.tsx',
  'plugins/layout/components/shell-edit-generated-forms.tsx',
  'packages/client/src/components/LanguageMenu.tsx',
  'plugins/diagram/components/diagram/Palette.tsx',
  'packages/lib/src/components/ui/alert.tsx',
  'packages/lib/src/components/ui/badge.tsx',
  'packages/lib/src/components/ui/button.tsx',
  'packages/client/src/components/ui/command.tsx',
  'packages/lib/src/components/ui/dropdown-menu.tsx',
  'packages/lib/src/components/ui/field.tsx',
  'packages/client/src/components/ui/input-group.tsx',
  'packages/client/src/components/ui/menubar.tsx',
  'packages/lib/src/components/ui/popover.tsx',
  'packages/client/src/components/ui/preview-card.tsx',
  'packages/lib/src/components/ui/progress.tsx',
  'packages/lib/src/components/ui/scroll-area.tsx',
  'packages/lib/src/components/ui/select.tsx',
  'packages/lib/src/components/ui/switch.tsx',
  'packages/client/src/components/ui/table.tsx',
  'packages/client/src/components/ui/tabs.tsx',
  'packages/lib/src/components/ui/toast.tsx',
];

const PHYSICAL =
  /^-?(?:ml|mr|pl|pr|left|right)-.+|^-?text-(?:left|right)$|^-?border-(?:l|r)(?:-.+)?$|^-?rounded-(?:l|r)(?:-.+)?$/;

/**
 * Vendor clusters (hairline, react-bits) convert spacing, text
 * alignment, border and radius utilities cluster-wide. The spacing
 * allowance is the exact remaining count per file, each keyed to a
 * physical mechanism: a physical edge/side API (float tuck tab,
 * sidebar drawer, BranchedMenu indent highlight), a
 * fill/gradient/connector anchored to a physical edge
 * (agent-history fade, deck-hero rail, stage-bars,
 * retrieval-results, task-log/web-research tree connectors), or a
 * centring margin paired with physical `left-1/2`/`left-0`
 * (Dock dot, ElasticSlider ticks/thumb).
 *
 * Positioning converts the safe subset: static edge anchoring
 * (scale/px offsets, full-bleed `left-0 right-0` pairs, align
 * start/end conditionals) becomes `start-`/`end-` so chrome
 * mirrors under rtl. What stays physical is keyed per file to JS
 * geometry the class anchor completes — inline `style` left/
 * transform, ref-driven glide/cursor/engine anchors, physical
 * translate-x pairing (centring, drawer/switch thumbs), fraction/
 * calc/var/% axis positions, chart-gutter and physical-axis
 * surfaces (timeline, candlestick, box-plot, pace, live-line,
 * csv-mapper ports, focal-point crop), physical side/align APIs,
 * scaleX-origin and gradient fills, physical sweep animations,
 * svg drawing anchors and flyout `left-full`/`right-full`. The
 * positioning allowance is the exact remaining count per file;
 * the classifier requires a numeric/arbitrary/full/auto/px value
 * so prose (`right-click`, `left-gutter`) never counts.
 */
const CLUSTER_DIRS = [
  'packages/client/src/components/hairline',
  'packages/client/src/components/react-bits',
];
const PHYSICAL_SPACING =
  /^-?(?:ml|mr|pl|pr)-.+|^-?text-(?:left|right)$|^-?border-(?:l|r)(?:-.+)?$|^-?rounded-(?:l|r)(?:-.+)?$/;
const CLUSTER_ALLOWANCE: Record<string, number> = {
  'packages/client/src/components/hairline/agent-history.tsx': 3,
  'packages/client/src/components/hairline/deck-hero.tsx': 1,
  'packages/client/src/components/hairline/float.tsx': 6,
  'packages/client/src/components/hairline/retrieval-results.tsx': 1,
  'packages/client/src/components/hairline/sidebar.tsx': 1,
  'packages/client/src/components/hairline/stage-bars.tsx': 1,
  'packages/client/src/components/hairline/task-log.tsx': 1,
  'packages/client/src/components/hairline/web-research.tsx': 1,
  'packages/client/src/components/react-bits/BranchedMenu.tsx': 2,
  'packages/client/src/components/react-bits/Dock.tsx': 2,
  'packages/client/src/components/react-bits/ElasticSlider.tsx': 3,
};

const PHYSICAL_POSITIONING = /^-?(?:left|right)-(?:[0-9]|\[|full|auto|px)/;
const CLUSTER_POSITIONING_ALLOWANCE: Record<string, number> = {
  'packages/client/src/components/hairline/activity-heatmap.tsx': 1,
  'packages/client/src/components/hairline/agent-history.tsx': 1,
  'packages/client/src/components/hairline/amount-field.tsx': 1,
  'packages/client/src/components/hairline/announcement-pill.tsx': 3,
  'packages/client/src/components/hairline/app-shell.tsx': 2,
  'packages/client/src/components/hairline/area-chart.tsx': 3,
  'packages/client/src/components/hairline/auth-card.tsx': 1,
  'packages/client/src/components/hairline/avatar-cropper.tsx': 3,
  'packages/client/src/components/hairline/away-digest.tsx': 1,
  'packages/client/src/components/hairline/boo-ghost.tsx': 3,
  'packages/client/src/components/hairline/booking.tsx': 2,
  'packages/client/src/components/hairline/box-plot.tsx': 4,
  'packages/client/src/components/hairline/button-group.tsx': 1,
  'packages/client/src/components/hairline/buy-box.tsx': 2,
  'packages/client/src/components/hairline/candlestick.tsx': 2,
  'packages/client/src/components/hairline/cart.tsx': 2,
  'packages/client/src/components/hairline/changelog-scrubber.tsx': 3,
  'packages/client/src/components/hairline/changelog-timeline.tsx': 2,
  'packages/client/src/components/hairline/changelog-trace.tsx': 1,
  'packages/client/src/components/hairline/cinema-hero.tsx': 6,
  'packages/client/src/components/hairline/color-picker.tsx': 2,
  'packages/client/src/components/hairline/combo-chart.tsx': 2,
  'packages/client/src/components/hairline/combobox.tsx': 1,
  'packages/client/src/components/hairline/command-palette.tsx': 1,
  'packages/client/src/components/hairline/compare-bars.tsx': 5,
  'packages/client/src/components/hairline/comparison-table.tsx': 3,
  'packages/client/src/components/hairline/context-menu.tsx': 1,
  'packages/client/src/components/hairline/coo-pigeon.tsx': 3,
  'packages/client/src/components/hairline/cookie-banner.tsx': 4,
  'packages/client/src/components/hairline/cookie-crumb.tsx': 1,
  'packages/client/src/components/hairline/cron-input.tsx': 4,
  'packages/client/src/components/hairline/csv-import.tsx': 1,
  'packages/client/src/components/hairline/csv-mapper.tsx': 2,
  'packages/client/src/components/hairline/date-picker.tsx': 2,
  'packages/client/src/components/hairline/date-range-picker.tsx': 3,
  'packages/client/src/components/hairline/deck-hero.tsx': 5,
  'packages/client/src/components/hairline/drop-zone-membrane.tsx': 1,
  'packages/client/src/components/hairline/dropdown-menu.tsx': 1,
  'packages/client/src/components/hairline/earnings-chart.tsx': 6,
  'packages/client/src/components/hairline/evidence-lens.tsx': 4,
  'packages/client/src/components/hairline/expandable-answer.tsx': 1,
  'packages/client/src/components/hairline/feature-tabs.tsx': 1,
  'packages/client/src/components/hairline/feedback.tsx': 1,
  'packages/client/src/components/hairline/fetch-dog.tsx': 2,
  'packages/client/src/components/hairline/file-intake.tsx': 1,
  'packages/client/src/components/hairline/filter-bar.tsx': 1,
  'packages/client/src/components/hairline/float.tsx': 7,
  'packages/client/src/components/hairline/floating-button-group.tsx': 3,
  'packages/client/src/components/hairline/focal-point.tsx': 3,
  'packages/client/src/components/hairline/goal-tape.tsx': 1,
  'packages/client/src/components/hairline/histogram-range.tsx': 3,
  'packages/client/src/components/hairline/history-scrub.tsx': 3,
  'packages/client/src/components/hairline/hover-card.tsx': 1,
  'packages/client/src/components/hairline/image-compare.tsx': 2,
  'packages/client/src/components/hairline/image-crop.tsx': 4,
  'packages/client/src/components/hairline/impact-chart.tsx': 1,
  'packages/client/src/components/hairline/impact-window.tsx': 4,
  'packages/client/src/components/hairline/inpaint-brush.tsx': 1,
  'packages/client/src/components/hairline/integrations.tsx': 1,
  'packages/client/src/components/hairline/ip-allowlist.tsx': 4,
  'packages/client/src/components/hairline/lasso.tsx': 1,
  'packages/client/src/components/hairline/leaderboard.tsx': 1,
  'packages/client/src/components/hairline/lens-bars.tsx': 3,
  'packages/client/src/components/hairline/live-activity.tsx': 2,
  'packages/client/src/components/hairline/live-cursors.tsx': 4,
  'packages/client/src/components/hairline/live-line-chart.tsx': 2,
  'packages/client/src/components/hairline/live-map.tsx': 1,
  'packages/client/src/components/hairline/magnifying-dock.tsx': 6,
  'packages/client/src/components/hairline/message-edit.tsx': 1,
  'packages/client/src/components/hairline/metric-bento.tsx': 1,
  'packages/client/src/components/hairline/mode-switcher.tsx': 1,
  'packages/client/src/components/hairline/model-picker.tsx': 3,
  'packages/client/src/components/hairline/morphing-chart.tsx': 6,
  'packages/client/src/components/hairline/morphing-nav.tsx': 2,
  'packages/client/src/components/hairline/multi-select.tsx': 1,
  'packages/client/src/components/hairline/notification-inbox.tsx': 3,
  'packages/client/src/components/hairline/order-status.tsx': 1,
  'packages/client/src/components/hairline/pace.tsx': 5,
  'packages/client/src/components/hairline/page-header.tsx': 1,
  'packages/client/src/components/hairline/page-outline.tsx': 2,
  'packages/client/src/components/hairline/pagination.tsx': 1,
  'packages/client/src/components/hairline/particle-layer.tsx': 1,
  'packages/client/src/components/hairline/pay-button.tsx': 2,
  'packages/client/src/components/hairline/pill-select.tsx': 2,
  'packages/client/src/components/hairline/pillar-chart.tsx': 2,
  'packages/client/src/components/hairline/poll.tsx': 1,
  'packages/client/src/components/hairline/popover.tsx': 1,
  'packages/client/src/components/hairline/pricing-calculator.tsx': 3,
  'packages/client/src/components/hairline/pricing-toggle.tsx': 1,
  'packages/client/src/components/hairline/progress.tsx': 1,
  'packages/client/src/components/hairline/prompt-fields.tsx': 2,
  'packages/client/src/components/hairline/proration-bar.tsx': 1,
  'packages/client/src/components/hairline/quorum-track.tsx': 1,
  'packages/client/src/components/hairline/radio-group.tsx': 1,
  'packages/client/src/components/hairline/range-brush.tsx': 1,
  'packages/client/src/components/hairline/rating-input.tsx': 1,
  'packages/client/src/components/hairline/reactions-tray.tsx': 1,
  'packages/client/src/components/hairline/reactions.tsx': 3,
  'packages/client/src/components/hairline/release-train.tsx': 1,
  'packages/client/src/components/hairline/retrieval-results.tsx': 2,
  'packages/client/src/components/hairline/revenue-chart.tsx': 3,
  'packages/client/src/components/hairline/run-pulse.tsx': 1,
  'packages/client/src/components/hairline/scale-pricing.tsx': 1,
  'packages/client/src/components/hairline/scroll-story.tsx': 1,
  'packages/client/src/components/hairline/segmented-control.tsx': 1,
  'packages/client/src/components/hairline/selection-actions.tsx': 1,
  'packages/client/src/components/hairline/settings-form.tsx': 2,
  'packages/client/src/components/hairline/share-bar.tsx': 1,
  'packages/client/src/components/hairline/sheet.tsx': 2,
  'packages/client/src/components/hairline/sidebar.tsx': 4,
  'packages/client/src/components/hairline/since-last-visit.tsx': 2,
  'packages/client/src/components/hairline/slide-to-send.tsx': 1,
  'packages/client/src/components/hairline/slider.tsx': 1,
  'packages/client/src/components/hairline/sortable-list.tsx': 1,
  'packages/client/src/components/hairline/source-thread.tsx': 1,
  'packages/client/src/components/hairline/spend-flow.tsx': 4,
  'packages/client/src/components/hairline/stage-bars.tsx': 1,
  'packages/client/src/components/hairline/status-bars.tsx': 2,
  'packages/client/src/components/hairline/steps-chart.tsx': 6,
  'packages/client/src/components/hairline/steps.tsx': 2,
  'packages/client/src/components/hairline/storage.tsx': 1,
  'packages/client/src/components/hairline/sudo-gate.tsx': 2,
  'packages/client/src/components/hairline/swipe-actions.tsx': 3,
  'packages/client/src/components/hairline/tabs.tsx': 1,
  'packages/client/src/components/hairline/tag-input.tsx': 2,
  'packages/client/src/components/hairline/task-progress.tsx': 1,
  'packages/client/src/components/hairline/team-members.tsx': 1,
  'packages/client/src/components/hairline/team-role-menu.tsx': 1,
  'packages/client/src/components/hairline/theme-toggle.tsx': 1,
  'packages/client/src/components/hairline/thinking-indicator.tsx': 2,
  'packages/client/src/components/hairline/threshold-line.tsx': 2,
  'packages/client/src/components/hairline/tick-tape.tsx': 1,
  'packages/client/src/components/hairline/time-brush.tsx': 4,
  'packages/client/src/components/hairline/time-overlap.tsx': 1,
  'packages/client/src/components/hairline/time-picker.tsx': 1,
  'packages/client/src/components/hairline/time-range-picker.tsx': 1,
  'packages/client/src/components/hairline/timeline.tsx': 10,
  'packages/client/src/components/hairline/toast-stack.tsx': 3,
  'packages/client/src/components/hairline/token-bucket.tsx': 3,
  'packages/client/src/components/hairline/tool-permissions.tsx': 1,
  'packages/client/src/components/hairline/tooltip.tsx': 1,
  'packages/client/src/components/hairline/tour-line.tsx': 1,
  'packages/client/src/components/hairline/trace-strip.tsx': 4,
  'packages/client/src/components/hairline/tree-view.tsx': 2,
  'packages/client/src/components/hairline/trend-chart.tsx': 5,
  'packages/client/src/components/hairline/username.tsx': 2,
  'packages/client/src/components/hairline/video-player.tsx': 1,
  'packages/client/src/components/hairline/voice-input.tsx': 1,
  'packages/client/src/components/hairline/voice-note.tsx': 4,
  'packages/client/src/components/hairline/voice-orb.tsx': 1,
  'packages/client/src/components/hairline/waitlist-field.tsx': 1,
  'packages/client/src/components/hairline/waitlist.tsx': 3,
  'packages/client/src/components/hairline/waterfall-bridge.tsx': 6,
  'packages/client/src/components/hairline/webhook-deliveries.tsx': 1,
  'packages/client/src/components/hairline/webhook-wire.tsx': 1,
  'packages/client/src/components/hairline/webhooks.tsx': 1,
  'packages/client/src/components/hairline/weekly-hours.tsx': 4,
  'packages/client/src/components/hairline/workflow-canvas.tsx': 2,
  'packages/client/src/components/react-bits/AccordionGallery.tsx': 1,
  'packages/client/src/components/react-bits/ActivityRibbon.tsx': 4,
  'packages/client/src/components/react-bits/BellToggle.tsx': 3,
  'packages/client/src/components/react-bits/BounceCards.tsx': 1,
  'packages/client/src/components/react-bits/BranchedMenu.tsx': 2,
  'packages/client/src/components/react-bits/CardSwap.tsx': 1,
  'packages/client/src/components/react-bits/CircularCarousel.tsx': 2,
  'packages/client/src/components/react-bits/CircularGallery.tsx': 2,
  'packages/client/src/components/react-bits/CodeSlots.tsx': 1,
  'packages/client/src/components/react-bits/DecayCard.tsx': 4,
  'packages/client/src/components/react-bits/DecryptedText.tsx': 1,
  'packages/client/src/components/react-bits/DepthCarousel.tsx': 2,
  'packages/client/src/components/react-bits/Dock.tsx': 18,
  'packages/client/src/components/react-bits/DriftWall.tsx': 1,
  'packages/client/src/components/react-bits/ElasticSlider.tsx': 6,
  'packages/client/src/components/react-bits/FlowingMenu.tsx': 1,
  'packages/client/src/components/react-bits/FluidGlass.tsx': 3,
  'packages/client/src/components/react-bits/FlyingButton.tsx': 3,
  'packages/client/src/components/react-bits/FocusLens.tsx': 1,
  'packages/client/src/components/react-bits/Folder.tsx': 3,
  'packages/client/src/components/react-bits/FolderFloat.tsx': 6,
  'packages/client/src/components/react-bits/GlareHover.tsx': 1,
  'packages/client/src/components/react-bits/GlassIcons.tsx': 1,
  'packages/client/src/components/react-bits/GlassSurface.tsx': 2,
  'packages/client/src/components/react-bits/GlideSelect.tsx': 2,
  'packages/client/src/components/react-bits/GlitchText.tsx': 1,
  'packages/client/src/components/react-bits/GooeyNav.tsx': 2,
  'packages/client/src/components/react-bits/GridMotion.tsx': 2,
  'packages/client/src/components/react-bits/ImageTrail.tsx': 1,
  'packages/client/src/components/react-bits/InfiniteMenu.tsx': 9,
  'packages/client/src/components/react-bits/InfiniteSpiral.tsx': 1,
  'packages/client/src/components/react-bits/LightPillar.tsx': 1,
  'packages/client/src/components/react-bits/LineSidebar.tsx': 2,
  'packages/client/src/components/react-bits/LiquidDrag.tsx': 4,
  'packages/client/src/components/react-bits/LogoLoop.tsx': 2,
  'packages/client/src/components/react-bits/MagicBento.tsx': 5,
  'packages/client/src/components/react-bits/MagnetLines.tsx': 1,
  'packages/client/src/components/react-bits/Masonry.tsx': 3,
  'packages/client/src/components/react-bits/OptionWheel.tsx': 2,
  'packages/client/src/components/react-bits/OrbitImages.tsx': 1,
  'packages/client/src/components/react-bits/PaperCrumple.tsx': 2,
  'packages/client/src/components/react-bits/PeekRating.tsx': 1,
  'packages/client/src/components/react-bits/PillNav.tsx': 3,
  'packages/client/src/components/react-bits/PinCluster.tsx': 2,
  'packages/client/src/components/react-bits/PromptBar.tsx': 1,
  'packages/client/src/components/react-bits/RefineFrame.tsx': 1,
  'packages/client/src/components/react-bits/ReflectiveCard.tsx': 2,
  'packages/client/src/components/react-bits/ScrubField.tsx': 1,
  'packages/client/src/components/react-bits/ShapeGrid.tsx': 1,
  'packages/client/src/components/react-bits/SlideCommit.tsx': 1,
  'packages/client/src/components/react-bits/SlingButton.tsx': 2,
  'packages/client/src/components/react-bits/SloshGauge.tsx': 1,
  'packages/client/src/components/react-bits/SourceStack.tsx': 2,
  'packages/client/src/components/react-bits/SquishSwitch.tsx': 1,
  'packages/client/src/components/react-bits/StaggeredMenu.tsx': 6,
  'packages/client/src/components/react-bits/StarBorder.tsx': 1,
  'packages/client/src/components/react-bits/Stepper.tsx': 1,
  'packages/client/src/components/react-bits/StickerPeel.tsx': 2,
  'packages/client/src/components/react-bits/SwipeRow.tsx': 4,
  'packages/client/src/components/react-bits/TargetCursor.tsx': 3,
  'packages/client/src/components/react-bits/TearTicket.tsx': 4,
  'packages/client/src/components/react-bits/TextCursor.tsx': 1,
  'packages/client/src/components/react-bits/TextType.tsx': 1,
  'packages/client/src/components/react-bits/TiltedCard.tsx': 1,
  'packages/client/src/components/react-bits/TrimRange.tsx': 2,
  'packages/client/src/components/react-bits/TrueFocus.tsx': 5,
  'packages/client/src/components/react-bits/VoicePill.tsx': 3,
  'packages/client/src/components/react-bits/WarmTooltip.tsx': 5,
};

/**
 * GitHub cluster (forge plugin github, recursive) converts cluster-wide:
 * trailing actions `ml-auto` -> `ms-auto`, row labels `text-left` ->
 * `text-start`, reply/indent rails `ml-6 border-l pl-3` ->
 * `ms-6 border-s ps-3`, search icons `left-*` paired with input
 * `pl-*` -> `start-*`/`ps-*`, aside inner edges `border-l`/`border-r`
 * -> `border-s`/`border-e`, and the diff line-number gutter
 * `pr-* text-right` -> `pe-* text-end`, so `dir="rtl"` mirrors the
 * repository chrome. The exact allowance is the `pr-file-…` DOM id
 * template in pr-files.tsx (an element id, not a utility) counted
 * twice by the classifier; the file-tree depth indent stays an
 * inline `paddingLeft` style keyed to JS tree geometry.
 */
const GITHUB_CLUSTER_DIR = 'plugins/forge/components/github';
const GITHUB_ALLOWANCE: Record<string, number> = {
  'plugins/forge/components/github/pr-files.tsx': 2,
};

/**
 * Document/music/slide clusters (plugin document/music/slide trees,
 * recursive) convert cluster-wide: trailing actions `ml-auto` ->
 * `ms-auto`, row/table labels `text-left`/`pr-*` -> `text-start`/
 * `pe-*`, indent rails `border-l-2 pl-2` -> `border-s-2 ps-2`,
 * aside inner edges `border-l`/`border-r` -> `border-s`/`border-e`,
 * numeric columns `text-right` -> `text-end`, and chrome corner
 * anchors (`right-2` page badge, `left-0` shapes popover, `right-3`
 * floating action) -> `end-2`/`start-0`/`end-3`, so `dir="rtl"`
 * mirrors the chrome. Panels stay ungated this tranche: the
 * strangler stacks are actively moving panel files.
 * The exact allowance is keyed to physical mechanisms: equation
 * justification and header/footer zones are physical left/right
 * document APIs (DocumentSymbolsBar, WysiwygEditorPage), the
 * drawing ruler and slide rotate handle centre with physical
 * `left-1/2` + translate (DocumentDrawBar, SlideShapeView), the
 * played-fill anchors to the physical timeline axis beside
 * `style.left` ranges (music-now-playing), slide footer/table
 * geometry is percentage canvas coordinates (SlideCanvas), the
 * ruler tick label anchors to a physical tick (SlideParagraphSection),
 * and the shape resize handle is the physical south-east corner
 * (SlideShapeView).
 */
const CHROME_CLUSTER_DIRS = [
  'plugins/document/components/document',
  'plugins/music/components/music',
  'plugins/slide/components/slide',
];
const CHROME_CLUSTER_ALLOWANCE: Record<string, number> = {
  'plugins/document/components/document/DocumentDrawBar.tsx': 1,
  'plugins/document/components/document/DocumentSymbolsBar.tsx': 2,
  'plugins/document/components/document/WysiwygEditorPage.tsx': 2,
  'plugins/music/components/music/music-now-playing.tsx': 1,
  'plugins/slide/components/slide/SlideCanvas.tsx': 4,
  'plugins/slide/components/slide/SlideParagraphSection.tsx': 1,
  'plugins/slide/components/slide/SlideShapeView/part-02.tsx': 2,
};

/**
 * Components-root (non-recursive), kicad and video clusters convert
 * cluster-wide: trailing actions `ml-auto` -> `ms-auto`, row labels
 * `text-left` -> `text-start`, numeric values `text-right` ->
 * `text-end`, search icons `left-*` paired with input `pl-*` ->
 * `start-*`/`ps-*`, aside inner edges `border-r` -> `border-e`,
 * list indents `pl-5` -> `ps-5`, and chrome corner anchors
 * (`right-1` badge, `right-2` board overlay, `left-0` omnibar
 * dropdown) -> `end-*`/`start-0`, so `dir="rtl"` mirrors the shell,
 * KiCad and video chrome. Kicad and video hold zero.
 * The root exact allowance is keyed to mechanisms: `left-1/2`
 * centring paired with `-translate-x-1/2` (MruSwitcher,
 * WindowModeIndicator), prose the classifier counts (`right-click`
 * and friends in GlobalContextMenu{,Host}, shell-region). The formerly deferred root chrome files
 * (AppSearchInput, EditorBreadcrumbs, FormErrorSummary,
 * GitHubBrowser, NumericInput, PanelSidebar, ShellEditPanel,
 * ThemeEditor, WindowOverview, WorkspaceInvites,
 * shell-edit-generated-forms) are converted and listed in
 * CONVERTED_SURFACES: search icon `start-2`/`ps-7`, unit suffix
 * `end-2.5`/`pe-10`, aside inner edge `border-e`, panel-sidebar
 * handle `end-0`/`start-0` with its drag/keyboard resize sign
 * flipping under rtl (`panelSidebarResizeSign`).
 */
const ROOT_CLUSTER_DIR = 'packages/client/src/components';
const ROOT_CLUSTER_ALLOWANCE: Record<string, number> = {
  'packages/client/src/components/GlobalContextMenu.tsx': 3,
  'packages/client/src/components/GlobalContextMenuHost.tsx': 2,
  'packages/client/src/components/MruSwitcher.tsx': 1,
  'packages/client/src/components/WindowModeIndicator.tsx': 1,
  'packages/client/src/components/shell-region.tsx': 1,
};
const ZERO_CLUSTER_DIRS = ['plugins/pcb/components/kicad', 'packages/client/src/components/video'];

/**
 * Illustrator/source-control/settings/agent/blender/cad clusters
 * (recursive) convert the files no active stack is touching: row
 * labels `text-left` -> `text-start`, numeric values `text-right`
 * -> `text-end`, trailing controls `ml-auto` -> `ms-auto`, search
 * icon+input `left-2`/`pl-7` -> `start-2`/`ps-7`, list indents
 * `pl-5` -> `ps-5`, aside inner edge `border-r` -> `border-e`,
 * editor-preview indent guide/cursor `border-l`/`border-l-2` ->
 * `border-s`/`border-s-2`, and the swatch corner dot `right-0` ->
 * `end-0`, so `dir="rtl"` mirrors this chrome.
 * The exact allowance is keyed to mechanisms only (row-21 closure
 * codemod, `.dev/scripts/rtl-logical-codemod.ts`, converted every
 * convertible token in these clusters): identifiers/prose the
 * classifier counts (the `pr-base`/`pr-title`/`pr-body` DOM ids
 * and field ids in GitHubSection, `right-click` and
 * `left-anchored` prose in SettingsForm, the physical brush
 * direction values in BrushesPanel), markdown table alignment the
 * author specified physically with delimiter colons
 * (`:---`/`---:` in agent/markdown; the unspecified default is
 * `text-start`), and the fill/stroke swatch corner dot in
 * ColourPanel.
 */
const PANEL_CLUSTER_DIRS = [
  'plugins/vector/components/illustrator',
  'plugins/git/components/source-control',
  'plugins/preferences/components',
  'plugins/agent/components/agent',
  'plugins/3d/components/blender',
  'plugins/cad/components/cad',
];
const PANEL_CLUSTER_ALLOWANCE: Record<string, number> = {
  'plugins/agent/components/agent/markdown.tsx': 2,
  'plugins/preferences/components/SettingsForm.tsx': 2,
  'plugins/preferences/components/SettingsPanel.tsx': 1,
  'plugins/preferences/components/settings/SettingsForm.tsx': 2,
  'plugins/git/components/source-control/GitHubSection.tsx': 20,
  'plugins/vector/components/illustrator/AppearancePanel/swatches-panel.tsx': 1,
  'plugins/vector/components/illustrator/BrushesPanel.tsx': 2,
  'plugins/vector/components/illustrator/ColourPanel.tsx': 1,
};

/**
 * Panels (src/panels), ui, database, browser, image and sheet
 * clusters (recursive) convert the files no active stack is
 * touching: row labels `text-left` -> `text-start`, trailing
 * controls `ml-auto` -> `ms-auto`, search icon+input
 * `left-*`/`pl-*` -> `start-*`/`ps-*` with trailing `pr-*` ->
 * `pe-*`, list/indent `ml-*`/`pl-*` -> `ms-*`/`ps-*`, aside inner
 * edges `border-r`/`border-l` -> `border-e`/`border-s`, and chrome
 * corner anchors (`right-*` overlays, `left-*` badges/OSD) ->
 * `end-*`/`start-*`, so `dir="rtl"` mirrors this chrome. Browser
 * and image hold zero.
 * The exact allowance is keyed to mechanisms only (row-21 closure
 * codemod converted every convertible token in these clusters,
 * including database rows-tab, the sheet sections, SheetPanel,
 * CadPanel, DocumentEmptyState/WorkspaceDialogs, MusicPanel,
 * ProblemsPanel and the terminal overlays/drawer): ui utilities
 * keyed to an explicit physical `side=left|right` API (sheet,
 * sidebar) and `left-1/2` centring paired with
 * `-translate-x-1/2` (alert-dialog, Blender, KiCad and diagram
 * overlays, CommandHistoryOverlay), the Blender `side="right"`
 * PanelSidebar inner edge `border-l`, the illustrator canvas
 * rulers anchored to the physical canvas axes and the fill/stroke
 * swatch pair's physical corner composition, the diagram
 * peer-cursor label offset, and `left-anchored` prose the
 * classifier counts (SettingsPanel).
 */
const SURFACE_CLUSTER_DIRS = [
  'packages/client/src/panels',
  'packages/client/src/components/ui',
  'packages/client/src/components/database',
  'plugins/browser/components/browser',
  'plugins/image/components',
  'plugins/sheet/components',
  'plugins/diagram/components',
  'plugins/vector/components',
  'plugins/terminal/components',
  'plugins/3d/components',
  'plugins/pcb/components',
];
const SURFACE_CLUSTER_ALLOWANCE: Record<string, number> = {
  'plugins/3d/components/BlenderPanel.tsx': 2,
  'plugins/diagram/components/DiagramVisualEditor.tsx': 2,
  'plugins/diagram/components/diagram/DiagramCursorLayer.tsx': 1,
  'plugins/pcb/components/KicadSchematicSection.tsx': 1,
  'plugins/vector/components/illustrator-canvas.tsx': 3,
  'plugins/vector/components/illustrator-view.tsx': 2,
  // Illustrator panels sit in both the panel cluster and, via the
  // vector plugin tree, this surface cluster; same allowance.
  'plugins/vector/components/illustrator/AppearancePanel/swatches-panel.tsx': 1,
  'plugins/vector/components/illustrator/BrushesPanel.tsx': 2,
  'plugins/vector/components/illustrator/ColourPanel.tsx': 1,
  'plugins/terminal/components/CommandHistoryOverlay.tsx': 1,
  'plugins/terminal/components/terminal-panel/CommandHistoryOverlay.tsx': 1,
};

/**
 * Final clusters (AuthControls, PinnedApps, ProfileStackEditor,
 * declarative-layout, diagram, flow, keychain, panel-states, pdf,
 * shell-elements, vscode, plus the zero-token GitHubBrowser,
 * context-menu, node-trash and lib clusters and the client src
 * root, all recursive except the root) convert cluster-wide:
 * trailing controls `ml-auto` -> `ms-auto`, row labels `text-left`
 * -> `text-start`, search icon+input `left-2`/`pl-8` ->
 * `start-2`/`ps-8`, password reveal `pr-9`/`right-1` -> `pe-9`/
 * `end-1`, list indent `pl-4` -> `ps-4`, aside inner edge
 * `border-l` -> `border-s`, trailing row padding `pr-1` -> `pe-1`,
 * badge/indicator corner anchors (`right-1`, `-right-0.5`,
 * `right-0.5`, `left-0`) -> `end-*`/`start-0`, the layout edit
 * badge `left-0 rounded-br-md` -> `start-0 rounded-ee-md`, and
 * inline spacing `ml-2` -> `ms-2`, so `dir="rtl"` mirrors this
 * chrome. With this tranche every `.tsx` cluster in the client
 * tree is gated (coverage test below).
 * The exact allowance is keyed to mechanisms: the pinned dock's
 * physical placement geometry (user-chosen position/align with
 * `marginLeft`/`marginRight` offsets and `left-1/2` centring
 * paired with `-translate-x-1/2`, PinnedApps), and the diagram
 * peer-cursor name label offset from the physical canvas cursor
 * glyph beside inline `style.left` coordinates
 * (DiagramCursorLayer). The pdf outline depth indent stays an
 * inline `paddingLeft` style keyed to JS tree geometry.
 */
const FINAL_CLUSTER_DIRS = [
  'packages/client/src/components/AuthControls',
  'plugins/forge/components/GitHubBrowser',
  'packages/client/src/components/PinnedApps',
  'packages/client/src/components/ProfileStackEditor',
  'packages/client/src/components/context-menu',
  'packages/client/src/components/declarative-layout',
  'plugins/keychain/components',
  'plugins/explorer/components',
  'packages/client/src/components/panel-states',
  'plugins/document/components',
  'plugins/layout/components',
  'packages/lib/src/components',
  'packages/client/src/components/shell-elements',
  'plugins/code/components/vscode',
  'packages/client/src/lib',
];
const FINAL_CLUSTER_ALLOWANCE: Record<string, number> = {
  'packages/client/src/components/PinnedApps/dock-geometry.tsx': 3,
  'packages/client/src/components/PinnedApps/part-01.tsx': 1,
  'packages/client/src/components/PinnedApps/pinned-app-button.tsx': 1,
  'packages/lib/src/components/all-settings-form.tsx': 1,
  'packages/lib/src/components/theme-variables-form.tsx': 2,
  'packages/lib/src/components/ui/alert-dialog.tsx': 1,
  'packages/lib/src/components/ui/dialog.tsx': 1,
  'packages/lib/src/components/ui/resizable.tsx': 1,
  'packages/lib/src/components/ui/sheet.tsx': 4,
  'packages/lib/src/components/ui/sidebar.tsx': 9,
  'packages/lib/src/components/ui/tooltip.tsx': 2,
  // The document plugin tree sits in both the chrome cluster and,
  // via the whole plugin tree, this final cluster; same allowance.
  'plugins/document/components/document/DocumentDrawBar.tsx': 1,
  'plugins/document/components/document/DocumentSymbolsBar.tsx': 2,
  'plugins/document/components/document/WysiwygEditorPage.tsx': 2,
  'plugins/explorer/components/FileTree.tsx': 1,
};

function countPhysicalUtilities(source: string, pattern: RegExp = PHYSICAL): number {
  let count = 0;
  for (const token of source.split(/[\s"'`]+/)) {
    const utility = token.split(':').pop() ?? '';
    if (pattern.test(utility)) count += 1;
  }
  return count;
}

describe('logical properties audit (PLAN 54)', () => {
  test('the classifier counts physical utilities and passes logical ones', () => {
    expect(countPhysicalUtilities('ml-2 mr-auto pl-4 text-left border-r left-3 hover:pr-1')).toBe(
      7,
    );
    expect(countPhysicalUtilities('ms-2 me-auto ps-4 text-start border-e start-3 hover:pe-1')).toBe(
      0,
    );
  });

  test('converted chrome surfaces carry zero physical utilities', () => {
    const root = path.join(import.meta.dir, '..', '..', '..');
    for (const surface of CONVERTED_SURFACES) {
      const source = readFileSync(path.join(root, surface), 'utf8');
      expect(countPhysicalUtilities(source)).toBe(0);
    }
  });

  test('hairline/react-bits clusters hold the exact physical-spacing allowance', () => {
    expect(countPhysicalUtilities('ml-2 text-right left-1/2', PHYSICAL_SPACING)).toBe(2);
    expect(countPhysicalUtilities('ms-2 text-end left-1/2', PHYSICAL_SPACING)).toBe(0);
    const root = path.join(import.meta.dir, '..', '..', '..');
    const actual: Record<string, number> = {};
    for (const dir of CLUSTER_DIRS) {
      for (const file of readdirSync(path.join(root, dir)).sort()) {
        if (!file.endsWith('.tsx')) continue;
        const surface = `${dir}/${file}`;
        const count = countPhysicalUtilities(
          readFileSync(path.join(root, surface), 'utf8'),
          PHYSICAL_SPACING,
        );
        if (count > 0) actual[surface] = count;
      }
    }
    expect(actual).toEqual(CLUSTER_ALLOWANCE);
  }, 30_000);

  test('hairline/react-bits clusters hold the exact physical-positioning allowance', () => {
    expect(
      countPhysicalUtilities(
        'left-3 right-[5px] -right-1 left-1/2 data-[side=left]:-left-1 right-full',
        PHYSICAL_POSITIONING,
      ),
    ).toBe(6);
    expect(
      countPhysicalUtilities(
        'start-3 end-[5px] -end-1 right-click left-gutter',
        PHYSICAL_POSITIONING,
      ),
    ).toBe(0);
    const root = path.join(import.meta.dir, '..', '..', '..');
    const actual: Record<string, number> = {};
    for (const dir of CLUSTER_DIRS) {
      for (const file of readdirSync(path.join(root, dir)).sort()) {
        if (!file.endsWith('.tsx')) continue;
        const surface = `${dir}/${file}`;
        const count = countPhysicalUtilities(
          readFileSync(path.join(root, surface), 'utf8'),
          PHYSICAL_POSITIONING,
        );
        if (count > 0) actual[surface] = count;
      }
    }
    expect(actual).toEqual(CLUSTER_POSITIONING_ALLOWANCE);
  }, 30_000);

  test('github cluster holds the exact physical allowance', () => {
    expect(
      countPhysicalUtilities('ms-auto text-start start-2 ps-7 border-s border-e pe-1 text-end'),
    ).toBe(0);
    const root = path.join(import.meta.dir, '..', '..', '..');
    const actual: Record<string, number> = {};
    const entries = readdirSync(path.join(root, GITHUB_CLUSTER_DIR), {
      recursive: true,
    }) as string[];
    for (const file of entries.sort()) {
      if (!file.endsWith('.tsx')) continue;
      const surface = `${GITHUB_CLUSTER_DIR}/${file}`;
      const count = countPhysicalUtilities(readFileSync(path.join(root, surface), 'utf8'));
      if (count > 0) actual[surface] = count;
    }
    expect(actual).toEqual(GITHUB_ALLOWANCE);
  }, 30_000);

  test('document/music/slide clusters hold the exact physical allowance', () => {
    expect(
      countPhysicalUtilities(
        'ms-auto text-start ps-4 border-s border-e pe-2 text-end end-2 start-0',
      ),
    ).toBe(0);
    const root = path.join(import.meta.dir, '..', '..', '..');
    const actual: Record<string, number> = {};
    for (const dir of CHROME_CLUSTER_DIRS) {
      const entries = readdirSync(path.join(root, dir), {
        recursive: true,
      }) as string[];
      for (const file of entries.sort()) {
        if (!file.endsWith('.tsx')) continue;
        const surface = `${dir}/${file}`;
        const count = countPhysicalUtilities(readFileSync(path.join(root, surface), 'utf8'));
        if (count > 0) actual[surface] = count;
      }
    }
    expect(actual).toEqual(CHROME_CLUSTER_ALLOWANCE);
  }, 30_000);

  test('components root holds the exact allowance; kicad/video hold zero', () => {
    expect(
      countPhysicalUtilities(
        'ms-auto text-start text-end start-2 ps-7 border-e ps-5 end-1 start-0',
      ),
    ).toBe(0);
    const root = path.join(import.meta.dir, '..', '..', '..');
    const actual: Record<string, number> = {};
    for (const file of readdirSync(path.join(root, ROOT_CLUSTER_DIR)).sort()) {
      if (!file.endsWith('.tsx')) continue;
      const surface = `${ROOT_CLUSTER_DIR}/${file}`;
      const count = countPhysicalUtilities(readFileSync(path.join(root, surface), 'utf8'));
      if (count > 0) actual[surface] = count;
    }
    expect(actual).toEqual(ROOT_CLUSTER_ALLOWANCE);
    for (const dir of ZERO_CLUSTER_DIRS) {
      const entries = readdirSync(path.join(root, dir), { recursive: true }) as string[];
      const zeroActual: Record<string, number> = {};
      for (const file of entries.sort()) {
        if (!file.endsWith('.tsx')) continue;
        const surface = `${dir}/${file}`;
        const count = countPhysicalUtilities(readFileSync(path.join(root, surface), 'utf8'));
        if (count > 0) zeroActual[surface] = count;
      }
      expect(zeroActual).toEqual({});
    }
  }, 30_000);

  test('illustrator/source-control/settings/agent/blender/cad clusters hold the exact allowance', () => {
    expect(
      countPhysicalUtilities(
        'text-start text-end ms-auto start-2 ps-7 ps-5 border-e border-s border-s-2 end-0 me-1',
      ),
    ).toBe(0);
    const root = path.join(import.meta.dir, '..', '..', '..');
    const actual: Record<string, number> = {};
    for (const dir of PANEL_CLUSTER_DIRS) {
      const entries = readdirSync(path.join(root, dir), {
        recursive: true,
      }) as string[];
      for (const file of entries.sort()) {
        if (!file.endsWith('.tsx')) continue;
        const surface = `${dir}/${file}`;
        const count = countPhysicalUtilities(readFileSync(path.join(root, surface), 'utf8'));
        if (count > 0) actual[surface] = count;
      }
    }
    expect(actual).toEqual(PANEL_CLUSTER_ALLOWANCE);
  }, 30_000);

  test('panels/ui/database/browser/image/sheet clusters hold the exact allowance', () => {
    expect(
      countPhysicalUtilities(
        'text-start ms-auto start-2 ps-7 pe-20 ms-3 ps-4 border-e border-s end-2 start-4',
      ),
    ).toBe(0);
    const root = path.join(import.meta.dir, '..', '..', '..');
    const actual: Record<string, number> = {};
    for (const dir of SURFACE_CLUSTER_DIRS) {
      const entries = readdirSync(path.join(root, dir), {
        recursive: true,
      }) as string[];
      for (const file of entries.sort()) {
        if (!file.endsWith('.tsx')) continue;
        const surface = `${dir}/${file}`;
        const count = countPhysicalUtilities(readFileSync(path.join(root, surface), 'utf8'));
        if (count > 0) actual[surface] = count;
      }
    }
    expect(actual).toEqual(SURFACE_CLUSTER_ALLOWANCE);
  }, 30_000);

  test('final clusters and client src root hold the exact allowance', () => {
    expect(
      countPhysicalUtilities(
        'ms-auto text-start start-2 ps-8 pe-9 end-1 ps-4 border-s pe-1 end-0.5 start-0 rounded-ee-md ms-2',
      ),
    ).toBe(0);
    const root = path.join(import.meta.dir, '..', '..', '..');
    const actual: Record<string, number> = {};
    for (const dir of FINAL_CLUSTER_DIRS) {
      const entries = readdirSync(path.join(root, dir), {
        recursive: true,
      }) as string[];
      for (const file of entries.sort()) {
        if (!file.endsWith('.tsx')) continue;
        const surface = `${dir}/${file}`;
        const count = countPhysicalUtilities(readFileSync(path.join(root, surface), 'utf8'));
        if (count > 0) actual[surface] = count;
      }
    }
    for (const file of readdirSync(path.join(root, 'packages/client/src')).sort()) {
      if (!file.endsWith('.tsx')) continue;
      const surface = `packages/client/src/${file}`;
      const count = countPhysicalUtilities(readFileSync(path.join(root, surface), 'utf8'));
      if (count > 0) actual[surface] = count;
    }
    expect(actual).toEqual(FINAL_CLUSTER_ALLOWANCE);
  }, 30_000);

  test('every client tsx surface sits inside a gated cluster', () => {
    const root = path.join(import.meta.dir, '..', '..', '..');
    const recursiveDirs = [
      GITHUB_CLUSTER_DIR,
      ...CHROME_CLUSTER_DIRS,
      ...ZERO_CLUSTER_DIRS,
      ...PANEL_CLUSTER_DIRS,
      ...SURFACE_CLUSTER_DIRS,
      ...FINAL_CLUSTER_DIRS,
    ];
    const directDirs = [
      ...CLUSTER_DIRS,
      ROOT_CLUSTER_DIR,
      'packages/client/src',
      'packages/client/src/store',
    ];
    const entries = readdirSync(path.join(root, 'packages/client/src'), {
      recursive: true,
    }) as string[];
    const uncovered = entries
      .filter((file) => file.endsWith('.tsx'))
      .map((file) => `packages/client/src/${file}`)
      .filter(
        (surface) =>
          !recursiveDirs.some((dir) => surface.startsWith(`${dir}/`)) &&
          !directDirs.some(
            (dir) => surface.startsWith(`${dir}/`) && !surface.slice(dir.length + 1).includes('/'),
          ),
      )
      .sort();
    expect(uncovered).toEqual([]);
  }, 30_000);

  test('ui primitives mirror under rtl: switch thumb, toast corner, inline slide-in', () => {
    const root = path.join(import.meta.dir, '..', '..', '..');
    // Parsed class-token sets: exact utility tokens, not substrings.
    const tokens = (surface: string) =>
      new Set(readFileSync(path.join(root, surface), 'utf8').split(/[\s"'`]+/));
    expect(tokens('packages/lib/src/components/ui/switch.tsx')).toContain(
      'rtl:data-checked:-translate-x-[max(0px,calc(var(--_switch-width)-var(--_switch-thumb)-2*var(--_switch-inset)))]',
    );
    const toast = tokens('packages/lib/src/components/ui/toast.tsx');
    expect(toast).toContain('sm:end-(--toast-offset)');
    expect(toast).toContain('sm:start-auto');
    expect(tokens('packages/lib/src/components/ui/dropdown-menu.tsx')).toContain(
      'rtl:data-[side=inline-end]:slide-in-from-right-2',
    );
    expect(tokens('packages/lib/src/components/ui/tooltip.tsx')).toContain(
      'data-[side=inline-end]:-start-1',
    );
  });

  test('whole tree: every physical token sits in a named allowance, ungated zero', () => {
    const root = path.join(import.meta.dir, '..', '..', '..');
    const allowances: Record<string, number> = {
      ...GITHUB_ALLOWANCE,
      ...CHROME_CLUSTER_ALLOWANCE,
      ...ROOT_CLUSTER_ALLOWANCE,
      ...PANEL_CLUSTER_ALLOWANCE,
      ...SURFACE_CLUSTER_ALLOWANCE,
      ...FINAL_CLUSTER_ALLOWANCE,
    };
    const actual: Record<string, number> = {};
    const walk = (dir: string): void => {
      for (const entry of readdirSync(path.join(root, dir), { withFileTypes: true })) {
        if (entry.name === 'node_modules') continue;
        const surface = `${dir}/${entry.name}`;
        if (entry.isDirectory()) {
          // Vendor clusters hold their own exact spacing/positioning
          // allowances above, keyed to JS geometry mechanisms.
          if (!CLUSTER_DIRS.includes(surface)) walk(surface);
        } else if (entry.name.endsWith('.tsx')) {
          const count = countPhysicalUtilities(readFileSync(path.join(root, surface), 'utf8'));
          if (count > 0) actual[surface] = count;
        }
      }
    };
    walk('packages');
    walk('plugins');
    expect(actual).toEqual(allowances);
  }, 30_000);

  test('panel/dialog/form inline styles use logical spacing keys (rows 83/84)', () => {
    // Inline style objects bypass the Tailwind classifier: depth
    // indents in panel/sidebar chrome use paddingInlineStart /
    // marginInlineStart so trees mirror under rtl, and disclosure /
    // pagination chevrons carry rtl:-scale-x-100. The exact
    // allowance is keyed to mechanisms: the document editor's
    // physical ruler offset (WysiwygEditorPage), authored slide
    // text indents/bullet spacing (SlideShapeView), and the pinned
    // dock's physical side placement (PinnedApps). Shell chrome
    // (components root, shell-elements) is row 82 and out of scope.
    const root = path.join(import.meta.dir, '..', '..', '..');
    const InlinePhysical =
      /\b(?:marginLeft|marginRight|paddingLeft|paddingRight)\s*:|textAlign\s*:\s*['"](?:left|right)['"]/g;
    const dirs = [
      ...new Set([
        GITHUB_CLUSTER_DIR,
        ...CHROME_CLUSTER_DIRS,
        ...ZERO_CLUSTER_DIRS,
        ...PANEL_CLUSTER_DIRS,
        ...SURFACE_CLUSTER_DIRS,
        ...FINAL_CLUSTER_DIRS.filter(
          (dir) => dir !== 'packages/client/src/components/shell-elements',
        ),
      ]),
    ];
    const actual: Record<string, number> = {};
    for (const dir of dirs) {
      const entries = readdirSync(path.join(root, dir), {
        recursive: true,
      }) as string[];
      for (const file of entries.sort()) {
        if (!file.endsWith('.tsx')) continue;
        const surface = `${dir}/${file}`;
        const count = (readFileSync(path.join(root, surface), 'utf8').match(InlinePhysical) ?? [])
          .length;
        if (count > 0) actual[surface] = count;
      }
    }
    expect(actual).toEqual({
      'packages/client/src/components/PinnedApps/pinned-activity-bar.tsx': 2,
      'plugins/document/components/document/WysiwygEditorPage.tsx': 1,
      'plugins/explorer/components/FileTree.tsx': 1,
      'plugins/explorer/components/FileTreeNodes.tsx': 2,
      'plugins/slide/components/slide/SlideShapeView/paragraph-text.tsx': 4,
      'plugins/slide/components/slide/SlideShapeView/part-01.tsx': 4,
    });
    const tokens = (surface: string) =>
      new Set(readFileSync(path.join(root, surface), 'utf8').split(/[\s"'`]+/));
    expect(
      readFileSync(path.join(root, 'plugins/forge/components/github/pr-files.tsx'), 'utf8'),
    ).toContain('paddingInlineStart:');
    expect(
      readFileSync(path.join(root, 'plugins/document/components/pdf/PdfSidebar.tsx'), 'utf8'),
    ).toContain('paddingInlineStart:');
    expect(tokens('plugins/agent/components/agent/message-view.tsx')).toContain('rtl:-scale-x-100');
    expect(tokens('packages/lib/src/components/DatePicker.tsx')).toContain('rtl:-scale-x-100');
  }, 30_000);

  test('root chrome surfaces mirror under rtl: search icon, unit suffix, aside and sidebar handles', () => {
    const root = path.join(import.meta.dir, '..', '..', '..');
    const tokens = (surface: string) =>
      new Set(readFileSync(path.join(root, surface), 'utf8').split(/[\s"'`]+/));
    const search = tokens('packages/lib/src/components/AppSearchInput.tsx');
    expect(search).toContain('start-2');
    expect(search).toContain('ps-7');
    const numeric = tokens('packages/lib/src/components/NumericInput.tsx');
    expect(numeric).toContain('end-2.5');
    expect(numeric).toContain('pe-10');
    const github = tokens('plugins/forge/components/GitHubBrowser.tsx');
    expect(github).toContain('border-e');
    expect(github).toContain('ms-auto');
    const sidebar = tokens('packages/lib/src/components/PanelSidebar.tsx');
    expect(sidebar).toContain('end-0');
    expect(sidebar).toContain('start-0');
    expect(tokens('plugins/layout/components/shell-edit-generated-forms.tsx')).toContain(
      'text-end',
    );
  });
});
