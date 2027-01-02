---
title: Internationalisation and help requirements
status: implemented for EN/CS/SK, installed language packs and in-app help; built-in pack folder migration remains
updated: 2026-12-29
# req:i18n-help-0001
---

# Internationalisation and help <!-- req:i18n-help-0002 -->

Status: implemented. EN/CS/SK ship today through i18next, and the <!-- req:i18n-help-0003 -->
in-app help system is live (PRD §3–§4). Language packs install,
layer per key over the built-in locales and export losslessly;
translations inside resource packs (§7.2 of the plan) are the
remaining migration.

## Purpose <!-- req:i18n-help-0004 -->

The app explains itself in-app, in the user's language: help, <!-- req:i18n-help-0005 -->
shortcuts, what's new, and contextual guidance cover core tasks with
no external docs, and locale, region, and timezone are per-account
product settings.

## Behaviour and interfaces <!-- req:i18n-help-0006 -->

- Languages EN/CS/SK ship from `packages/client/src/i18n/` (i18next), with a <!-- req:i18n-help-0007 -->
  language-button location setting and immediate application. New
  strings land in all three locales together; count strings use CLDR
  plural forms, and microcopy follows one voice across locales.
- Layout direction is a setting (`general.layoutDirection`: <!-- req:i18n-help-0008 -->
  auto/left-to-right/right-to-left) so chrome mirrors for
  right-to-left locales. Auto resolves the serving language pack's
  declared `dockflow.localization.direction` first, then derives
  direction from the locale id (script subtag, `Intl.Locale`
  textInfo); `<html dir>` and `lang` follow the active language on
  switch, pack install and settings apply. Chrome markup uses
  logical Tailwind utilities (`ms-`/`me-`/`ps-`/`pe-`/`start-`/
  `end-`/`text-start`/`text-end`/`border-s`/`border-e`) so it
  mirrors under `dir="rtl"`; the logical-properties audit
  (`.dev/tests/unit/logical-properties-audit.test.ts`) holds every
  converted surface and cluster at its exact remaining physical
  count, with physical utilities remaining only where the mechanism
  is physical (centring pairs, canvas/editor geometry, explicit
  physical side APIs). The panel-sidebar resize handle sits on the
  logical inner edge and its drag/keyboard sign flips under rtl.
- First run is guided: a dismissible welcome surface, a setup <!-- req:i18n-help-0009 -->
  checklist (account → profile/theme → GitHub connect → AI provider
  key → first file/chat/document) deep-linking to the exact control,
  an empty-workspace launchpad, clearly labelled sample content with
  one-click delete, and a profile picker with live preview.
- The Help menu and Help centre provide keyboard shortcuts, guided <!-- req:i18n-help-0010 -->
  tour replay, the setup checklist, what's new, about/version, and
  report-a-problem with a redacted diagnostics bundle. Contextual
  help (`?` on complex surfaces, `help.contextual` command) opens the
  Help centre context section for the active panel.
- Help search indexes shipped help content — sections, contextual <!-- req:i18n-help-0011 -->
  topics, tour steps, what's-new, shortcuts, and the generated PRD
  corpus — in the active locale with English keyword synonyms and
  diacritics folding, deep-linking from the command palette and
  omnibar; it works offline and signed out.
- Interactive tutorials cover every registered panel with tick-off <!-- req:i18n-help-0012 -->
  steps, progress, and reset. What's-new entries carry typed deep
  links to the changed surface, badge the Help menu while unseen,
  and toast once on update.
- Progressive disclosure: advanced surfaces introduce themselves on <!-- req:i18n-help-0013 -->
  first open with a one-line purpose and a help link; coach marks
  teach the omnibar, context menus, global toolbar, and pinned
  placement one at a time, respecting reduced motion.

## Data and persistence <!-- req:i18n-help-0014 -->

Language, region, and timezone persist per account with the rest of <!-- req:i18n-help-0015 -->
settings (see [settings-theme.md](settings-theme.md)). Onboarding
progress, dismissed intros and coach marks, tutorial progress, and
unseen what's-new state persist on device and survive reload and
sign-in where the surface requires it.

## Configuration <!-- req:i18n-help-0016 -->

`general.language` selects the interface language; profiles will carry <!-- req:i18n-help-0017 -->
their own translations once language packs land, so the same key
renders with the active pack's wording. The approved pack format is
the VS Code localisation format extended: translations live inside
each resource pack under `.data/resourcepacks/<pack>/languages/`,
runtime-editable with no compile step, import/export lossless, and no
profile special cases. Until that migration lands, every pack's
`languages/` folder is empty and `packages/client/src/i18n/` is the source.

## Invariants and security <!-- req:i18n-help-0018 -->

- Every user-visible string is localised; a feature is done only when <!-- req:i18n-help-0019 -->
  its copy exists in EN/CS/SK and i18n parity checks pass.
- Help content ships with the app and works offline and signed out; <!-- req:i18n-help-0020 -->
  diagnostics bundles are redacted before they leave the client.
- Help and onboarding never block: every surface is dismissible and <!-- req:i18n-help-0021 -->
  re-openable from Help.

## Verification <!-- req:i18n-help-0022 -->

`bun run verify` runs i18n parity checks, help-search and <!-- req:i18n-help-0023 -->
tutorial-progress unit tests, and the shipped PRD-corpus freshness
check; screenshots evidence localised surfaces. The UX checklist
(`.agents/requirements/ux.md` §1, §16) flips boxes only with
verification.

## Links <!-- req:i18n-help-0024 -->

- Product: [PRD §2–§4](../PRD.md); rules: [AGENTS.md](../AGENTS.md); <!-- req:i18n-help-0025 -->
  work list: GitHub issues
- Decisions: [ADR-0024 stacking themes](../decisions/0024-stacking-themes-profiles.md), <!-- req:i18n-help-0026 -->
  [ADR-0019 settings schema](../decisions/0019-settings-schema-custom-renderer.md)
- Contracts: [language-pack-format](language-pack-format.md), <!-- req:i18n-help-0027 -->
  [app-version-display](app-version-display.md)
- Requirements: [github.md](github.md), <!-- req:i18n-help-0028 -->
  [vscode.md](vscode.md)
- Sibling contracts: [settings-theme.md](settings-theme.md), <!-- req:i18n-help-0029 -->
  [shell.md](shell.md), [native-updates.md](native-updates.md)

## Plan-converted requirements (2026-12-30) <!-- req:i18n-help-0030 -->

Converted from former plan `language-pack-format.md` (programme <!-- req:i18n-help-0031 -->
#301, constituents #1083-#1085 RTL, #1086 pack payload/ICU, #1087
distribution/loading). Settled: translations live inside each
resourcepack — there are no separate en/cs/sk language packs — so the
same key renders with the active pack's wording. Approved 2026-12-29
as runtime-editable locale files with no compile step. A pack is a
valid VS Code artefact first, Dockflow extensions live in namespaced
fields VS Code ignores, import/export is lossless (unknown fields
preserved), and no profile gets a special case.

### Format <!-- req:i18n-help-0032 -->

- [x] Two VS Code mechanisms adopted, each for its own job: language <!-- req:i18n-help-0033 -->
  packs (code-free extension, `contributes.localizations` with
  `languageId` BCP-47-ish, `languageName`/`localizedLanguageName`,
  `translations[]` mapping translation id to one JSON file,
  `minimalTranslations`; ships as `.vsix`) as the swappable pack
  container, and extension-manifest/runtime bundles
  (`package.nls.json` + `package.nls.<locale>.json` with `%key%`
  references; `l10n/bundle.l10n.json` + per-locale, declared by
  `"l10n": "./l10n"`) as the authoring format, import and export
  both.
- [x] Translation files are the Microsoft i18n JSON shape: a `""` <!-- req:i18n-help-0034 -->
  header array plus `contents` (module path to message key to
  string). Placeholders are VS Code style (`{name}` named canonical,
  `{0}` positional accepted on import); the runtime adapter converts
  to i18next `{{name}}` on load and back on export. Missing keys
  fall back to the source (English) string.
- [ ] Canonical Dockflow pack: every resourcepack carries its own <!-- req:i18n-help-0035 -->
  translations under
  `.data/resourcepacks/<pack>/languages/<languageId>/`, one
  VS Code-shaped language pack per language the resourcepack speaks;
  the `dockflow` resourcepack is the complete reference wording,
  other packs override only differing keys. A standalone Dockflow
  language pack is a VS Code language-pack extension directory,
  distributable as `.vsix`, `.zip`, a folder, or a bare
  `*.i18n.json`. Everything Dockflow adds lives under one top-level
  `dockflow` field in `package.json` (`dockflow.localization`:
  formatVersion, sourceLocale, sourceCatalogue version/commitCount/
  keyHash, direction, fallback, coverage, messageFormat, namespaces,
  authors, license), which VS Code ignores.
- [x] Canonical payload (decision §8.1): `translations/*.i18n.json` <!-- req:i18n-help-0036 -->
  `contents` modules grouped `dockflow/<namespace>` by first key
  segment, sorted keys, `{name}` placeholders, duplicate-key refusal
  on import, manifest `namespaces` projection, export from the
  language menu configurable via `general.languagePackPayload`
  (canonical|flat)
  (`packages/client/src/lib/language-pack/build-canonical-payload.ts`).
  Translation id for Dockflow's own strings is `dockflow.dockflow`;
  a pack may also carry a `vscode` translation file.
- [ ] Modules are namespaces (`dockflow/<namespace>`: shell, <!-- req:i18n-help-0037 -->
  settings, panels, one per domain panel family, `server`), loading
  lazily; the shell namespace is the only one needed before first
  paint. Message keys inside a module are the existing stable dotted
  i18n keys, unchanged. Stable key ids, never source-as-key;
  source-as-key only appears when importing `l10n` bundles, resolved
  through the source catalogue.
- [ ] Plurals and variants are suffixed keys (`key#one`, `key#few`, <!-- req:i18n-help-0038 -->
  `key#many`, `key#other` CLDR categories, `key#<context>`), mapped
  by the adapter to i18next plural/context suffixes; CS/SK get real
  one/few/other forms in the migration. Rich text stays out of
  translations: values are plain text, markup is composed by
  components around placeholders, a pack can never inject HTML.
  Direction, script, fallback chain, coverage, source-catalogue
  fingerprint, authors and licence live in `dockflow.localization`;
  region formatting derives from the BCP-47 id via `Intl`, with
  per-pack overrides where the platform default is wrong. Suffix
  mapping landed in PR #1501 (`key#few` registers as the i18next
  plural suffix, CS 1/2–4/5+ forms render through `count`); the
  Remaining: the CS/SK form migration and per-pack formatting
  overrides.
- [x] ICU MessageFormat: parser, Intl-backed formatter, validator, <!-- req:i18n-help-0039 -->
  configurable `general.icuMissingValue`
  (`packages/client/src/lib/language-pack/`); plain strings remain the
  fallback everywhere.

### Runtime <!-- req:i18n-help-0040 -->

- [x] Distribution: `.vsix`/`.zip`/bare-file import with code-free + <!-- req:i18n-help-0041 -->
  archive safety validation, `.vsix` export round-trip, installed-pack
  registry layering per key over built-in locales, install from file
  or `general.languagePackSourceUrl`, optional auto-update via pack
  `updateUrl`. EN/CS/SK still ship from `packages/client/src/i18n/`.
- [ ] Pack registry as account data: manifest + translation files <!-- req:i18n-help-0042 -->
  stored per account in Postgres, cached in localStorage/IndexedDB
  for first paint, listed/managed in Settings, Language (install
  from file/URL, enable/disable, remove, coverage, update check)
  and in the language menu; built-in EN/CS/SK appear in the same
  registry marked built-in; the whole surface is tRPC procedures
  (`languagePacks.list/install/remove/setActive/coverage/export`),
  auto-projected to MCP.
- [ ] Source catalogue: generated artefact of every key, source <!-- req:i18n-help-0043 -->
  text, placeholder names, namespace and content hash, stamped with
  app version + commit count; pack authors translate against it, the
  validator checks coverage/staleness against it, `bundle.l10n.json`
  export emits it. A pack whose `keyHash` predates the running
  catalogue still loads; missing/changed keys fall back to English
  and the pack shows its real coverage percentage.
- [ ] Per-key layering, highest first: user string overrides <!-- req:i18n-help-0044 -->
  (Settings, Language, customise strings; per account, exportable as
  bare `*.i18n.json`); active resourcepack + active language;
  `dockflow` resourcepack + active language; installed standalone
  language packs for the active language in user order; fallback
  chain (`sk-SK`, `sk`, `cs`, `en`) at each layer; `dockflow`
  resourcepack + English source; the key itself is the final
  fallback and a validator error in shipped packs. Order is
  user-visible and reorderable, same stack model as themes/profiles.
  The fallback-chain step landed in PR #1501 (truncation, declared
  pack fallback, English last, exact language beating fallback pack
  order, in resolution and `fallbackLng`); user overrides,
  Remaining: user overrides, resourcepack layers and reorderable
  order (#1639).
- [x] Switching is live, no restart: select, load namespace bundles, <!-- req:i18n-help-0045 -->
  i18next resource swap, retitle panels, sync `<html lang>` and
  `<html dir>`, switch `Intl` locale. `general.language` is a BCP-47
  id; first run matches `navigator.languages` against installed
  packs by exact id, then language subtag, then English. Language is
  a global user setting profiles inherit; switching resourcepack
  re-resolves the same language through that pack's wording layer
  live. A profile may recommend a language, never force one.
- [x] RTL: `dockflow.localization.direction` is validated on import, <!-- req:i18n-help-0046 -->
  stamped on export when absent and unanimous, and resolved with
  precedence user setting (`general.layoutDirection` auto|ltr|rtl),
  then serving pack's declared direction (later enabled packs win),
  then derivation from the BCP-47 id (explicit script subtag,
  maximised right-to-left script, `Intl.Locale` textInfo,
  primary-subtag table); applies to `<html dir>` alongside `lang` on
  language change, pack install and settings apply. Logical
  properties: every convertible physical spacing/alignment/border/
  radius utility is converted to logical form, remaining physical
  tokens sit in named exact allowances in
  `.dev/tests/unit/logical-properties-audit.test.ts`; directional
  icons and canvas/editor surfaces stay physical by design.
- [ ] Server strings: server-originated user-visible text (errors, <!-- req:i18n-help-0047 -->
  notifications, MCP tool descriptions, emails) moves to stable
  keys + params over the wire; the client renders through the active
  pack and the server holds the same packs for headless rendering.
  The `server` namespace is the contract; procedures return
  `{ key, params }`, never pre-rendered English, for anything a user
  reads.

### Validation, safety, interop <!-- req:i18n-help-0048 -->

- [x] Installing a pack runs the validator: manifest schema <!-- req:i18n-help-0049 -->
  (standard fields + `dockflow.localization`), valid BCP-47
  `languageId`, referenced paths inside the package; code-free
  enforcement (`main`, activation events and other contribution
  points are refused, not ignored — installing a pack never
  executes anything); archive safety (zip-slip/path traversal
  refused, entry count and uncompressed size capped, JSON parsed
  with duplicate-key detection, `__proto__`-class keys refused);
  message checks reusing `packages/client/src/lib/i18n-parity/`
  (unknown keys reported and kept, missing keys counted into
  coverage, placeholder-name mismatches are errors for the affected
  string with English fallback listed in the install report, empty
  strings treated as missing); provenance (publisher + version +
  licence) shown before install, signature/hash recorded per account.
  File/URL install is the baseline and works offline.
- [ ] Language-pack gallery/marketplace — Remaining: decide and build <!-- req:i18n-help-0059 -->
  the gallery/marketplace (§8.3); file/URL install is the baseline.
- [ ] Importing an official/community VS Code language pack: a <!-- req:i18n-help-0050 -->
  `vscode-language-pack-cs` `.vsix` installs as-is; its `vscode`
  file feeds the semantic-equivalence map (maintained
  `dockflow key` to `vscode module + key` table) for VS Code-profile
  surfaces; everything unmapped is preserved verbatim and
  re-exported losslessly; the coverage report states plainly what
  fraction of Dockflow the imported pack actually translates.
  Foreign-file preservation landed in PR #1501 (non-Dockflow
  translation ids are kept verbatim, never merged into Dockflow
  keys, and re-exported); the semantic-equivalence map and the
  Remaining: the semantic-equivalence map and the plain-fraction
  coverage report (#1642).
- [x] Importing `l10n` / `package.nls` bundles: <!-- req:i18n-help-0051 -->
  `bundle.l10n.<locale>.json` (source-as-key) matches source strings
  against the catalogue (exact, then normalised
  whitespace/placeholder form), unmatched entries reported not
  dropped; `package.nls.<locale>.json` imports as manifest strings.
  Landed with the rows 85/86 completion (PR #1501): harvest runs at
  install against the English source catalogue on every install
  path, unmatched entries stay under their source text and surface
  as unknown-key warnings, and export re-emits
  `bundle.l10n.<locale>.json` plus per-locale `package.nls` files.
- [x] Exporting: any installed/built-in pack exports as a <!-- req:i18n-help-0052 -->
  standards-valid `.vsix` (`contributes.localizations`,
  `translations/*.i18n.json` with header, `package.nls.json` +
  per-locale files, README); the `dockflow` block rides along;
  round-trip export to import keeps byte-stable messages and unknown
  fields.

### Built-in pack folder migration (remaining) <!-- req:i18n-help-0053 -->

- [ ] Catalogue generation script extracts EN resources into the <!-- req:i18n-help-0054 -->
  source catalogue (keys, namespaces by first key segment refined by
  hand, placeholder inventory); mixed flat/nested keys normalise to
  dotted ids.
- [ ] CS/SK resources convert to the `dockflow` resourcepack's <!-- req:i18n-help-0055 -->
  language folders (`.data/resourcepacks/dockflow/languages/cs/`,
  `.../sk/`, EN catalogue as `.../en/`) in canonical format,
  placeholder conversion `{{name}}` to `{name}`, plural suffixes
  where CS/SK grammar needs them; every other built-in resourcepack
  gains `languages/<languageId>/` override packs holding only
  differing keys. The i18n-parity test retargets at the `dockflow`
  pack files (complete) and validates override packs as subsets.
  Until this lands, every pack's `languages/` folder is empty
  (`.gitkeep`) and `packages/client/src/i18n/` is the source.
- [ ] Runtime adapter: `ensureLanguage` generalises to <!-- req:i18n-help-0056 -->
  `ensureLanguagePack(languageId)` (resolve layers, convert
  placeholders/suffixes, `addResourceBundle` per namespace); the
  hardcoded `LANGUAGES` array becomes a registry query; the language
  menu lists installed packs by `localizedLanguageName`.
- [ ] Hardcoded locale unions (`'en' | 'cs' | 'sk'` domain types) <!-- req:i18n-help-0057 -->
  split into display-language consumers (any installed pack id) and
  content-language features (own capability lists); the audit
  classifies each site, none silently widens.
- [ ] Settings: enabled packs + order, user overrides, <!-- req:i18n-help-0058 -->
  formatting-locale override (display language is not region
  formatting). `general.language` values en/cs/sk are already valid
  ids, no data migration.
