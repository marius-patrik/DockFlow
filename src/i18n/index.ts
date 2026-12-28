import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { resolvePreferredLanguage } from '../lib/resolve-preferred-language';

/**
 * Every locale, English included, loads as an async chunk (perf budget:
 * EN alone was ~352 kB eager in the initial JS). The entry point awaits
 * `i18nReady` before first render, so strings are present exactly as
 * before; language switches go through `ensureLanguage` so the bundle is
 * registered before i18next changes language.
 *
 * `en.ts` is the lazy English bundle; EN_SUPPLEMENT carries the keys
 * that landed on the other side of the merge (vectorPrint, slide,
 * video.audioCodecs, cadSurfaces, kicadView3d, testingView,
 * databasePanel, repository.minimize, document.shortcuts,
 * slide.masters, video.chapters, editorBlameUncommitted, …) plus the
 * cadForm wording update, merged over the bundle at load so EN/CS/SK
 * stay in full parity. Fold it into en.ts next time that file is
 * regenerated.
 */
const EN_SUPPLEMENT: Record<string, unknown> = {
  vectorPrint: {
    title: 'Print & prepress',
    summary: 'Summary',
    presets: 'Print presets',
    flattenerPreview: 'Flattener preview',
    attributes: 'Attributes',
    placement: 'Placement',
    tileMode: 'Tile mode',
    screening: 'Screening',
    overprintBlack: 'Overprint black',
    savePreset: 'Save preset',
    noSelection: 'Select an object to edit its attributes',
  },
  launchpad: {
    percyChat: 'Percy',
  video: {
    audioCodecs: {
      summary: '{{playable}} playable · {{partial}} partial · {{clientCommon}} commonly client-decodable',
      playable: 'playable',
      partial: 'partial',
      statusOnly: 'status only',
      codec: 'ffprobe codec_name',
      clientDirect: 'Client probes this codec',
    },
    chapters: {
      title: 'Chapters, bookmarks & editions',
      intro: 'Named chapter menu and navigation, dedicated chapter hotkeys, manual skip markers, the combined scene index, and MKV edition selection with ordered-chapter timelines.',
      position: 'Position (seconds)',
      positionPlaceholder: '800',
      current: 'Now: {{title}} · {{remaining}} left in chapter · next at {{next}}',
      hotkeys: 'Chapter hotkeys (rebindable)',
      skipLabel: 'Skip marker',
      skipPlaceholder: 'Skip marker label',
      addSkip: 'Add 30s skip marker at position',
      removeSkip: 'remove',
      skipEntry: '{{label}}: {{start}}–{{end}}',
      sceneIndex: 'Scene index: {{entries}} entries · {{thumbnails}} scheduled thumbnails',
      edition: 'Edition {{label}}: {{chapters}} chapters · {{duration}} · {{state}}',
      missingSegments: 'missing segments',
      selected: 'selected',
  slide: {
    font: 'Font',
    editing: 'Editing',
    matchCase: 'Match case',
    replace: 'Replace',
    replaceAll: 'Replace all',
    repeat: 'Repeat',
    autoCorrect: 'AutoCorrect',
    replaceFrom: 'Replace',
    insert: 'Insert',
    icons: 'Icons',
    allCategories: 'All categories',
    linkEmail: 'Email address',
    linkBookmark: 'Bookmark',
    removeLink: 'Remove link',
    comments: 'Comments',
    reply: 'Reply',
    resolve: 'Resolve',
    reopen: 'Reopen',
    delete: 'Delete',
    wordArt: 'WordArt',
    insertDateTime: 'Insert date & time',
    displayAsIcon: 'Display as icon',
    review: 'Review',
    reviewSpelling: 'Spelling',
    reviewNoSpelling: 'No spelling issues found',
    reviewIgnoreOnce: 'Ignore once',
    reviewIgnoreAll: 'Ignore all',
    reviewAddDictionary: 'Add to dictionary',
    reviewChangeAll: 'Change all',
    reviewWord: 'Word',
    reviewReplacement: 'Replacement',
    reviewAutoCorrect: 'Add AutoCorrect',
    reviewApplyAutoCorrect: 'Apply AutoCorrect',
    reviewThesaurus: 'Thesaurus',
    reviewAntonyms: 'Antonyms',
    reviewSmartLookup: 'Smart Lookup (web)',
    reviewStatistics: 'Statistics',
    reviewWords: 'words',
    reviewCharacters: 'characters',
    reviewParagraphs: 'paragraphs',
    reviewSlides: 'slides',
    reviewNotesWords: 'notes words',
    reviewAccessibility: 'Accessibility checker',
    reviewKeepChecker: 'Keep checker running',
    reviewAccessible: 'No accessibility issues found',
    reviewAltText: 'Add alt text',
    reviewReadingOrder: 'Fix reading order',
    reviewTranslate: 'Translate',
    reviewFrom: 'From',
    reviewTo: 'To',
    reviewTranslateSelection: 'Translate selection',
    reviewTranslateDeck: 'Translate presentation',
    reviewLanguage: 'Language',
    reviewProofingLanguage: 'Proofing language',
    reviewDetectLanguage: 'Detect language automatically',
    reviewDetected: 'Detected',
    reviewComments: 'Comments',
    reviewShowComments: 'Show comments',
    reviewAuthor: 'Author',
    reviewNewComment: 'New comment',
    reviewPreviousComment: 'Previous comment',
    reviewNextComment: 'Next comment',
    reviewDeleteComment: 'Delete comment',
    reviewCompare: 'Compare',
    reviewCompareJson: 'Paste other presentation deck JSON',
    reviewCompareStarted: 'Compare started — revisions listed below',
    reviewCompareInvalid: 'Invalid deck JSON — paste an exported Slide deck',
    reviewAcceptAll: 'Accept all',
    reviewRejectAll: 'Reject all',
    reviewEndReview: 'End review',
    reviewAccept: 'Accept',
    reviewReject: 'Reject',
    reviewInk: 'Ink annotations',
    reviewHideInk: 'Hide ink',
    reviewDeleteInk: 'Delete ink on slide',
    reviewDeleteAllInk: 'Delete all ink',
    reviewRestrict: 'Restrict editing',
    reviewBlockedAuthors: 'Blocked authors (comma separated)',
    reviewBlocked: 'This author is blocked from editing',
    reviewProofing: 'Proofing options',
    reviewCheckSpelling: 'Check spelling',
    reviewCheckGrammar: 'Check grammar',
    reviewCheckContextual: 'Contextual spelling',
    reviewCheckRepeated: 'Repeated words',
    reviewEditor: 'Editor',
    reviewClarity: 'Clarity',
    reviewConciseness: 'Conciseness',
    reviewFormality: 'Formality',
    reviewInspect: 'Compatibility / Inspect',
    reviewHiddenSlides: 'hidden slides',
    reviewPersonalProperties: 'personal properties',
    reviewCleanDocument: 'Clean document',
    view: 'View',
    viewMode: 'Presentation view',
    viewStatusBar: 'Status bar',
    viewComments: 'comments',
    viewFit: 'Fit slide to window',
    viewOutline: 'Outline',
    viewShowFormatting: 'Show formatting',
    viewCollapseAll: 'Collapse all',
    viewExpandAll: 'Expand all',
    viewHidden: 'hidden',
    viewPromote: 'Promote',
    viewDemote: 'Demote',
    viewCollapseLevel: 'Collapse/expand level',
    viewMoveUp: 'Move up',
    viewMoveDown: 'Move down',
    viewSorter: 'Slide Sorter',
    viewSorterZoom: 'Sorter zoom',
    viewNotesPage: 'Notes Page',
    viewNoNotes: 'No notes',
    viewNotesPane: 'Notes pane',
    viewNotesHeight: 'Notes pane height',
    viewCommentsPane: 'Comments pane',
    viewReading: 'Reading view',
    viewExit: 'to exit',
    viewGridGuides: 'Grid and Guides',
    viewRuler: 'Ruler',
    viewGridlines: 'Gridlines',
    viewGuides: 'Guides',
    viewSnapGrid: 'Snap objects to grid',
    viewSnapGuides: 'Snap to guides',
    viewSnapShapes: 'Snap to shapes',
    viewDisplayGrid: 'Display grid on screen',
    viewGridDefault: 'Default for new presentations',
    viewGridSpacing: 'Grid spacing (in)',
    viewAddVerticalGuide: 'Add vertical guide',
    viewAddHorizontalGuide: 'Add horizontal guide',
    viewGuidePosition: 'Guide position',
    viewGuideColour: 'Guide colour',
    viewDeleteGuide: 'Delete guide',
    viewZoom: 'Zoom',
    viewZoomSelection: 'Zoom to selection',
    viewColour: 'Colour/Grayscale',
    viewColourMode: 'Colour mode',
    viewObjectGrayscale: 'Object grayscale setting',
    viewPreviewFilter: 'Preview filter',
    viewSections: 'Sections',
    viewSectionName: 'Section name',
    viewAddSection: 'Add section',
    viewExpand: 'Expand',
    viewCollapse: 'Collapse',
    viewRenameSection: 'Rename section',
    viewRemoveSection: 'Remove section',
    viewRemoveSectionSlides: 'Remove section and slides',
    viewZoomLinks: 'Zoom links',
    viewChrome: 'Window and chrome',
    viewStatusNotes: 'Notes in status bar',
    viewStatusComments: 'Comments in status bar',
    viewRibbon: 'Ribbon display options',
    viewQuickAccess: 'Quick Access Toolbar',
    viewTaskPane: 'Task pane',
    viewOfficeTheme: 'Office theme',
    viewWindow: 'Arrange windows',
    viewMacros: 'Macros entry: View → Macros (§21)',
    masters: 'Layouts, Masters & Themes',
    mastersCount: 'masters',
    mastersLayouts: 'layouts',
    mastersMaster: 'Slide master',
    mastersRenameMaster: 'Rename master',
    mastersInsertMaster: 'Insert master',
    mastersDuplicate: 'Duplicate master',
    mastersDelete: 'Delete master',
    mastersDeleteUnused: 'Delete unused masters',
    mastersPreserve: 'Preserve master',
    mastersApplySlide: 'Apply to slide',
    mastersApplyAll: 'Apply to all slides',
    mastersPropagate: 'Propagate master changes',
    mastersRenameLayout: 'Rename layout',
    mastersInsertLayout: 'Insert layout',
    mastersDuplicateLayout: 'Duplicate layout',
    mastersDeleteLayout: 'Delete layout',
    mastersApplyLayout: 'Apply layout to slide',
    mastersNewSlideLayout: 'New slide from layout',
    mastersShowGallery: 'Show in New Slide gallery',
    mastersPlaceholders: 'Placeholders',
    mastersPlaceholderType: 'Placeholder type',
    mastersInsertPlaceholder: 'Insert placeholder',
    mastersRemove: 'Remove',
    mastersPrompt: 'Placeholder prompt text',
    mastersTheme: 'Master theme',
    mastersBackgroundStyle: 'Background style',
    mastersSlideSize: 'Slide size',
    mastersSetDefault: 'Set as default',
    mastersHandout: 'Handout Master',
    mastersSlidesPerPage: 'Slides per page',
    mastersNotes: 'Notes Master',
    mastersNotesTheme: 'Use master theme for notes',
  sheet: {
    styles: {
      compact: 'Compact',
      comfortable: 'Comfortable',
      styleName: 'New style name',
      modify: 'Modify style',
      skip: 'Skip',
      overwrite: 'Overwrite',
      rename: 'Rename',
      merge: 'merge',
      category: {
        goodBadNeutral: 'Good, Bad and Neutral',
        dataModel: 'Data and Model',
        titlesHeadings: 'Titles and Headings',
        themed: 'Themed Cell Styles',
        numberFormat: 'Number Format',
        custom: 'Custom',
      },
    pageSetup: {
      done: 'Done',
    themes: {
    audit: {
      title: 'Formula Auditing',
      refPlaceholder: 'Cell (e.g. Sheet1!B2)',
      tracePrecedents: 'Trace Precedents',
      traceDependents: 'Trace Dependents',
      removeArrows: 'Remove Arrows',
      errorCheck: 'Error Checking',
      evaluate: 'Evaluate Formula',
      showFormulas: 'Show Formulas',
      watchWindow: 'Watch Window',
      addWatch: 'Add Watch',
      removeWatch: 'Remove Watch',
  contextBus: {
    cancel: 'Cancel',
  document: {
    contentControls: {
      title: 'Content controls',
      designMode: 'Design mode',
      inDocument: 'controls in document',
      selectHint: 'Select a content control to edit its properties.',
      properties: 'Properties',
      propTitle: 'Title',
      propTag: 'Tag',
      placeholder: 'Placeholder',
      lockContent: 'Lock contents',
      lockDeletion: 'Lock deletion',
      cannotDelete: 'Cannot delete',
      allowParagraphs: 'Allow paragraphs',
      showAs: 'Show as',
      showBoundingBox: 'Bounding box',
      showTags: 'Start/end tags',
      showNone: 'None',
      colour: 'Colour',
      pictureSrc: 'Picture',
      pictureAlt: 'Alt text',
      options: 'Options',
      validation: 'Invalid',
      protectedNote: 'Properties are locked while editing is restricted.',
      xmlPane: 'XML mapping',
      xmlNone: 'No mapped controls.',
      xmlPath: 'XML path',
      xmlBind: 'Bind selected',
      xmlUnbind: 'Unbind',
      xmlSyncToControls: 'XML → controls',
      xmlSyncToXml: 'Controls → XML',
      kind: {
        'rich-text': 'Rich text',
        'plain-text': 'Plain text',
        picture: 'Picture',
        'combo-box': 'Combo box',
        'drop-down-list': 'Drop-down list',
        'date-picker': 'Date picker',
        checkbox: 'Checkbox',
        'repeating-section': 'Repeating section',
        'building-block-gallery': 'Building block gallery',
        group: 'Group',
    designColour: {
      text: 'Text',
    designBackgroundKind: {
      none: 'None',
      gradient: 'Gradient',
    designBorderKind: {
      solid: 'Solid',
      double: 'Double',
      dashed: 'Dashed',
      dotted: 'Dotted',
    shortcuts: 'Keyboard shortcuts',
    shortcutsSearch: 'Search shortcuts…',
    shortcutsTemplate: 'Template',
    shortcutsAssign: 'Assign',
    shortcutsPressKeys: 'Press keys…',
    shortcutsRemove: 'Remove',
    shortcutsReset: 'Reset all',
    shortcutsConflict: 'Conflict',
    shortcutsPrint: 'Print key assignments',
    shortcutsMac: 'macOS',
    shortcutsNone: 'No shortcuts match',
  percy: 'Percy',
  percyUnavailable: 'Percy is unavailable for this account.',
  kicadView3d: {
    explode: 'Explode',
    paste: 'paste',
    quality: 'Quality',
    fast: 'Fast',
    qualityHint: 'High-quality shaded + shadow/AO approximation (not raytraced)',
    shadows: 'shadows',
    reflections: 'reflections',
    axes: 'axes',
    boundingBoxes: 'bboxes',
    background: 'Background',
    gradient: 'gradient',
    light: 'Light',
    pan: 'pan',
    measure: 'measure',
    flip: 'Flip',
    loadModel: 'Load model…',
    loadEnclosure: 'Enclosure…',
    enclosureOpacity: 'Enclosure opacity',
    exportStep: 'STEP',
    stepComponents: 'STEP components',
    pngWidth: 'PNG width',
    selected: 'Selected {{reference}}',
    components: '{{count}} components',
    collisions: 'collisions: {{list}}',
    noCollisions: 'no component collisions',
    height: 'height {{value}} mm',
    measureDistance: 'distance {{value}} mm',
    modelDiagnostics: '{{reference}}: {{message}}',
    aria: 'PCB 3D view — drag to orbit, shift-drag to pan, wheel to zoom, click a component to cross-probe',
  testingView: {
    title: 'Testing',
    run: 'Run test',
    debug: 'Debug test',
    profile: 'Profile test (coverage)',
    debugShort: 'dbg',
    profileShort: 'prof',
    runAll: 'Run all tests',
    refresh: 'Refresh test discovery',
    continuousRun: 'Continuous run: re-run a test file when it changes',
    continuousShort: 'continuous',
    filterPlaceholder: 'Filter tests (@failed, @skipped, text…)',
    runner: 'Runner',
    extraArgs: 'Extra arguments',
    debounceMs: 'Continuous debounce (ms)',
    sortBy: 'Sort by',
    sortPath: 'Path',
    sortStatus: 'Status',
    indentPx: 'Tree indent (px)',
    showDurations: 'Show durations',
    discovering: 'Discovering tests…',
    summary: '{{total}} tests discovered, {{skipped}} skipped',
    truncated: '(discovery truncated)',
    empty: 'No tests discovered in this workspace.',
  databasePanel: {
    roleHealthTitle: 'Role separation',
    roleHealthToggle: 'Role separation status',
    roleStatusSeparated: 'separated',
    roleStatusPartial: 'partial',
    roleStatusUnseparated: 'not separated',
    roleCurrent: 'app: {{role}}',
    roleMigrator: 'migrator: {{role}}',
    rolePanel: 'panel: {{role}}',
    roleMissing: 'missing',
    roleOwnedTables: 'app owns {{owned}}/{{total}} tables',
    roleWarningAppSuperuser: 'app role is superuser',
    roleWarningAppBypassRls: 'app role bypasses RLS',
    roleWarningAppCreateRole: 'app role can create roles',
    roleWarningAppOwnsTables: 'app role owns tables (migrator should)',
    roleWarningMigratorMissing: 'migrator role missing',
    roleWarningMigratorSameAsApp: 'migrator role is the app role',
    roleWarningMigrationUrlUnset: 'MIGRATION_DATABASE_URL unset',
    roleWarningMigrationUrlSameUser: 'migration and app URLs share a user',
    roleWarningPanelMissing: 'panel role missing',
    roleWarningPanelPrivileged: 'panel role is privileged or can log in',
  cadSurfaces: {
    title: 'Surfaces',
    hint: 'Sweep with rails, patch with edge conditions and guides, ruled direction types, trim keep sides, untrim, extend.',
    kind: 'Surface',
    width: 'Width (mm)',
    height: 'Height (mm)',
    edgeCondition: 'Edge condition',
    keepSide: 'Trim keep side',
    extendEdge: 'Extend edge',
    patchArea: 'Patch area',
    sections: 'Sections',
    rulings: 'Rulings',
    noTrim: 'Add a trim first; untrim restores its boundary.',
    add: 'Add surface feature',
    kind_sweepSurface: 'Sweep surface',
    kind_patch: 'Patch',
    kind_ruledSurface: 'Ruled surface',
    kind_trimSurface: 'Trim surface',
    kind_untrimSurface: 'Untrim surface',
    kind_extendSurface: 'Extend surface',
    keep_inside: 'Inside',
    keep_outside: 'Outside',
    keep_both: 'Both',
    edge_north: 'North',
    edge_south: 'South',
    edge_east: 'East',
    edge_west: 'West',
  repository: {
    minimize: {
      hidden: 'This comment was hidden.',
      hiddenAs: 'This comment was hidden as {{reason}}.',
      show: 'Show comment',
      hidePeek: 'Hide comment',
      unhide: 'Unhide',
      hideComment: 'Hide comment',
      reason: 'Reason for hiding',
      spam: 'Spam',
      abuse: 'Abuse',
      offTopic: 'Off-topic',
      outdated: 'Outdated',
      duplicate: 'Duplicate',
      resolved: 'Resolved',
      couldNotUpdate: 'Could not update comment visibility',
  editorBlameUncommitted: 'Not committed yet',
  cadForm: {
    hint: 'T-spline control net: primitives, edit-form triad with soft falloff, topology, symmetry, finish to solid or surface.',
    thicken: 'Thicken wall (mm)',
};

 * Populated when the English bundle loads (see loadLocale); kept as a
 * synchronous export for parity checks and other readers of the shipped
 * EN resource. Empty until `i18nReady` resolves.
 */
export const resources: { en: { translation: Record<string, unknown> } } = {
  en: { translation: {} },
};

const lazyLocales: Record<string, () => Promise<{ default: Record<string, unknown> }>> = {
  en: () => import('./en'),
  cs: () => import('./cs'),
  sk: () => import('./sk'),
};
const loadedLocales = new Set<string>();

async function loadLocale(code: string): Promise<void> {
  const load = lazyLocales[code];
  if (load && !loadedLocales.has(code)) {
    const bundle = await load();
    i18n.addResourceBundle(code, 'translation', bundle.default, true, true);
    loadedLocales.add(code);
  }
function deepMerge(
  base: Record<string, unknown>,
  overlay: Record<string, unknown>,
): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(overlay)) {
    const existing = merged[key];
    merged[key] =
      value !== null &&
      typeof value === 'object' &&
      existing !== null &&
      typeof existing === 'object'
        ? deepMerge(existing as Record<string, unknown>, value as Record<string, unknown>)
        : value;
  return merged;
}

  if (!load || loadedLocales.has(code)) return;
  const bundle = await load();
  const translation =
    code === 'en' ? deepMerge(bundle.default, EN_SUPPLEMENT) : bundle.default;
  if (code === 'en') resources.en.translation = translation;
  i18n.addResourceBundle(code, 'translation', translation, true, true);
  loadedLocales.add(code);
}

export async function ensureLanguage(code: string): Promise<void> {
  // English is the fallback locale: always registered alongside.
  await Promise.all([loadLocale('en'), loadLocale(code)]);
  if (i18n.language !== code) await i18n.changeLanguage(code);
}

// First run (no explicit `general.language` setting yet) follows the
// browser's language preferences; applySettings overrides this the
// moment a stored/explicit choice exists. CS/SK bundles are lazy, so a
// non-English default renders the English fallback until its bundle
// lands via ensureLanguage below.
const preferredLanguage = resolvePreferredLanguage(
  typeof navigator !== 'undefined' ? navigator.languages : undefined,
);

void i18n.use(initReactI18next).init({
  resources: {},
  lng: detectedLanguage ?? 'en',
  lng: preferredLanguage,
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

/** Resolves once the detected locale + English fallback are registered. */
export const i18nReady: Promise<void> = ensureLanguage(detectedLanguage ?? 'en');
export const i18nReady: Promise<void> = ensureLanguage(preferredLanguage);

// html lang always follows the active locale (UX P0 §8).
const syncHtmlLang = (language: string) => {
  if (typeof document !== 'undefined') document.documentElement.lang = language;
};
syncHtmlLang(i18n.language);
i18n.on('languageChanged', syncHtmlLang);

export default i18n;
