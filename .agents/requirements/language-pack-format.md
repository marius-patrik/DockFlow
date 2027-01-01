# Language packs — VS Code format, extended <!-- req:language-pack-format-0001 -->

Preserved contract detail (former plan: language-pack-format.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:language-pack-format-0002 -->

Status: plan (Decision: “language packs should be <!-- req:language-pack-format-0003 -->
swappable also vscode format if one exists”; 2026-12-28 13:53–13:55:
“translations belong in resourcepacks”, “each resource pack is
suppused to get its own translations so ui text can differ”).
Settled: translations live inside each resourcepack — there are no
separate en/cs/sk language packs — so the same key renders with the
active pack's wording (VS Code profile says VS Code's words, macOS
profile says macOS's words, Dockflow says Dockflow's). Approved 2026-12-29 as runtime-editable locale files with no
compile step. Implemented: the ICU MessageFormat approach (§3/§8.5 —
parser, Intl-backed formatter, validator, configurable
`general.icuMissingValue`, `packages/client/src/lib/language-pack/`) and distribution
(§5/§6 — `.vsix`/`.zip`/bare-file import with code-free + archive
safety validation, `.vsix` export round-trip, installed-pack registry
layering per key over built-in locales, install from file or
`general.languagePackSourceUrl`, optional auto-update via pack
`updateUrl`). EN/CS/SK still ship from `packages/client/src/i18n/`. Canonical payload
(§8.1 decision, row 75): `translations/*.i18n.json` `contents` modules
grouped `dockflow/<namespace>` by first key segment, sorted keys,
`{name}` placeholders, duplicate-key refusal on import, manifest
`namespaces` projection, export from the language menu configurable via
`general.languagePackPayload` (canonical|flat)
(`packages/client/src/lib/language-pack/build-canonical-payload.ts`).
RTL approach (§8.4) is implemented: `dockflow.localization.direction`
is validated on import, stamped on export when absent and unanimous,
and resolved for the active language with precedence user setting
(`general.layoutDirection` auto|ltr|rtl) > serving pack's declared
direction (later enabled packs win, §4.3 layering) > derivation from
the BCP-47 id (explicit script subtag, maximised right-to-left
script, `Intl.Locale` textInfo, primary-subtag table); the result
applies to `<html dir>` alongside `lang` on language change, pack
install and settings apply
(`packages/client/src/lib/layout-direction/resolve-layout-direction.ts`,
`packages/client/src/lib/language-pack/resolve-pack-direction.ts`).
Rows 85/86 completion: ICU packs render live through an i18next
post-processor (raw patterns registered, missing values degrade to
kept placeholders), `key#few` suffix keys map to i18next plural
suffixes, resolution and `fallbackLng` walk progressive BCP-47
truncation plus declared pack fallbacks before English, first-run
discovery matches `navigator.languages` against built-in + installed
languages, duplicate JSON keys are refused by a real token scan,
non-Dockflow translation ids are preserved verbatim and re-exported
(§6.1), `bundle.l10n.<locale>.json` harvests through the source
catalogue and `package.nls[.locale].json` round-trips (§6.2),
placeholder inventories validate against the catalogue at install,
packs can be enabled/disabled/removed from the language menu, and
the active built-in locale exports as a runtime-editable pack.
Built-in-pack folder migration (§7.2) remains its own PLAN row. Built-in packs land under
`.data/resourcepacks/<pack>/languages/`, not a top-level
`language-packs/` tree. Sibling plans cover themes, icon/file
icon themes, settings, profiles and declarative layout in the same
“VS Code format, extended” family; this plan is the language member and
shares their rules: a pack is a valid VS Code artefact first, Dockflow
extensions live in namespaced fields VS Code ignores, import/export is
lossless (unknown fields preserved), and no profile gets a special case.

## 1. The VS Code format exists — two mechanisms, adopt both <!-- req:language-pack-format-0004 -->

VS Code has two distinct localisation mechanisms. They solve different <!-- req:language-pack-format-0005 -->
problems and Dockflow adopts each for its own job:

### 1.1 Language packs (the swappable pack container) <!-- req:language-pack-format-0006 -->

A language pack is a code-free extension whose `package.json` declares <!-- req:language-pack-format-0007 -->
`contributes.localizations`:

<!-- req:language-pack-format-0008 -->

```jsonc
{
  "name": "dockflow-language-pack-cs",
  "displayName": "%displayName%",
  "publisher": "dockflow",
  "version": "0.1.0",
  "engines": { "vscode": "^1.90.0" },
  "categories": ["Language Packs"],
  "contributes": {
    "localizations": [
      {
        "languageId": "cs",
        "languageName": "Czech",
        "localizedLanguageName": "Čeština",
        "translations": [
          { "id": "dockflow.dockflow", "path": "./translations/main.i18n.json" },
          { "id": "vscode", "path": "./translations/vscode.i18n.json" }
        ],
        "minimalTranslations": {
          "installAndRestart": "Nainstalovat a restartovat",
          "searchMarketplace": "…"
        }
      }
    ]
  }
}
```

- `languageId` is the BCP-47-ish display-language id (`cs`, `pt-br`, <!-- req:language-pack-format-0009 -->
  `zh-cn`); `languageName` / `localizedLanguageName` are its English and
  native names.
- `translations[]` maps a translation id — `vscode` for VS Code itself, <!-- req:language-pack-format-0010 -->
  `publisher.extension` for an extension — to one JSON file. VS Code
  resolves one file per id; there is no per-key merge across packs
  (Dockflow extends this, §4.3).
- `minimalTranslations` carries the few strings VS Code needs to offer <!-- req:language-pack-format-0011 -->
  the pack in its own language before it is installed.
- Packs ship as `.vsix` (a zip) from the Marketplace or a file, are <!-- req:language-pack-format-0012 -->
  selected via Configure Display Language, and apply after restart.

Each translation file is the Microsoft i18n JSON shape: a `""` header <!-- req:language-pack-format-0013 -->
array (copyright / generated-file notices) plus `contents`, a map of
module path → message key → translated string:

<!-- req:language-pack-format-0014 -->

```jsonc
{
  "": ["Copyright …", "Do not edit this file. It is machine generated."],
  "contents": {
    "dockflow/shell": {
      "language.title": "Jazyk",
      "language.current": "Aktuální jazyk: {name}"
    },
    "dockflow/music": {
      "queue.count#one": "{count} skladba ve frontě",
      "queue.count#other": "{count} skladeb ve frontě"
    }
  }
}
```

Placeholders are VS Code style: positional `{0}` or named `{name}`. <!-- req:language-pack-format-0015 -->
Missing keys fall back to the source (English) string silently.

### 1.2 Extension-manifest and runtime bundles (the authoring format) <!-- req:language-pack-format-0016 -->

An extension localises its own strings two more ways: <!-- req:language-pack-format-0017 -->

- `package.nls.json` + `package.nls.<locale>.json`: flat key → string <!-- req:language-pack-format-0018 -->
  files; `package.json` strings reference them as `%key%`. This covers
  manifest surfaces (display name, command titles, settings
  descriptions).
- `l10n/bundle.l10n.json` + `bundle.l10n.<locale>.json`, declared by a <!-- req:language-pack-format-0019 -->
  top-level `"l10n": "./l10n"` in `package.json`: runtime strings for
  the `vscode.l10n.t()` API. Keys are the English source string (or an
  explicit id), values are a string or `{ "message": …, "comment": … }`
  carrying translator context.

Dockflow support: import and export both. `package.nls.*` is how a <!-- req:language-pack-format-0020 -->
Dockflow pack names itself in every language; `bundle.l10n.*` import
lets existing VS Code extension translations be harvested (§6.2), and
export lets a Dockflow-authored pack double as a real VS Code
extension's bundle.

## 2. Where Dockflow stands today <!-- req:language-pack-format-0021 -->

- i18next + react-i18next; EN in `packages/client/src/i18n/index.ts` (initial chunk), <!-- req:language-pack-format-0022 -->
  CS/SK lazy-loaded from `packages/client/src/i18n/cs.ts` / `sk.ts` via
  `ensureLanguage()`; ~18.7k lines across the three files, >700 keys
  (parity test floor), nested objects with some flat dotted keys mixed
  in, `{{name}}` interpolation, `fallbackLng: 'en'`.
- `.dev/tests/unit/i18n-parity.test.ts` + `packages/client/src/lib/i18n-parity/` enforce the <!-- req:language-pack-format-0023 -->
  shipped locales carry the union of all keys, non-empty, with matching
  `{{placeholder}}` names. This gate becomes the pack validator's core
  (§5).
- Language selection is a hardcoded `LANGUAGES` array (en/cs/sk) in <!-- req:language-pack-format-0024 -->
  `packages/client/src/components/LanguageMenu.tsx`, persisted as `general.language`
  (localStorage + Postgres per account), applied live with panel
  retitling and `<html lang>` sync. Several domain modules hardcode
  `'en' | 'cs' | 'sk'` unions (illustrator/cad/image/kicad locales,
  server zod enums) — those are content-language features, audited in
  §7.3.
- First-run language detection from `navigator.languages` among <!-- req:language-pack-format-0025 -->
  en/cs/sk landed in the anyone-audit slice; it generalises to
  “best installed pack for the browser's language list” (§4.4).

## 3. Canonical Dockflow pack <!-- req:language-pack-format-0026 -->

Every resourcepack carries its own translations under <!-- req:language-pack-format-0027 -->
`.data/resourcepacks/<pack>/languages/<languageId>/` — one
VS Code-shaped language pack per language the resourcepack speaks,
so UI text differs per resourcepack by data, never by
`if (profile === …)` code. The `dockflow` resourcepack is the
complete reference wording; other packs override only the keys
whose wording differs and inherit the rest (§4.3). A standalone
Dockflow language pack **is** a VS Code language-pack extension
directory, distributable as `.vsix`, `.zip`, a folder, or (for a
single-file override) a bare `*.i18n.json`; installing one adds a
language to every resourcepack through the same layering. Everything Dockflow adds
lives under one top-level `dockflow` field in `package.json`, which
VS Code ignores, plus conventions inside the standard files that stay
valid for VS Code:

<!-- req:language-pack-format-0028 -->

```jsonc
{
  "name": "dockflow-language-pack-sk",
  "publisher": "dockflow",
  "version": "1.4.0",
  "engines": { "vscode": "^1.90.0", "dockflow": ">=0.1.0" },
  "categories": ["Language Packs"],
  "contributes": { "localizations": [ /* §1.1, standard */ ] },
  "dockflow": {
    "localization": {
      "formatVersion": 1,
      "sourceLocale": "en",
      "sourceCatalogue": { "version": "0.1.0", "commitCount": 1234,
                           "keyHash": "sha256:…" },
      "direction": "ltr",
      "fallback": ["sk", "cs", "en"],
      "coverage": { "translated": 812, "total": 830 },
      "messageFormat": "vscode",
      "namespaces": ["shell", "settings", "panels", "server"],
      "authors": [{ "name": "…", "role": "translator" }],
      "license": "MIT"
    }
  }
}
```

Rules: <!-- req:language-pack-format-0029 -->

- **Translation id** for Dockflow's own strings is <!-- req:language-pack-format-0030 -->
  `dockflow.dockflow` (publisher.extension shape). A pack may also
  carry a `vscode` translation file; Dockflow uses it for VS Code
  profile surfaces whose labels are VS Code's own (§6.1), and VS Code
  itself can install the same pack.
- **Modules are namespaces.** `contents` keys are <!-- req:language-pack-format-0031 -->
  `dockflow/<namespace>` (`shell`, `settings`, `panels`, one per
  domain panel family, `server` for server-originated strings).
  Namespaces load lazily like today's CS/SK chunks; the shell
  namespace is the only one needed before first paint. Message keys
  inside a module are the existing stable dotted i18n keys, unchanged —
  no renaming during migration.
- **Stable key ids, never source-as-key.** Dockflow keys stay semantic <!-- req:language-pack-format-0032 -->
  ids (`music.queue.count`), so rewording English never orphans a
  translation. Source-as-key only appears when importing `l10n`
  bundles, resolved through the source catalogue (§6.2).
- **Placeholders are VS Code style in the file** (`{name}`, `{0}`). <!-- req:language-pack-format-0033 -->
  The runtime adapter converts to i18next `{{name}}` on load and back
  on export; named placeholders are canonical, positional accepted on
  import. This keeps packs genuinely VS Code-shaped instead of
  i18next-shaped files in a VS Code wrapper.
- **Plurals and variants are suffixed keys** — `key#one`, `key#few`, <!-- req:language-pack-format-0034 -->
  `key#many`, `key#other` (CLDR categories), `key#<context>` for
  context variants — plain strings, valid in the standard format. The
  adapter maps them to i18next plural/context suffixes. CS/SK need
  one/few/other; today's `{{count}} rule(s)` workarounds get real
  plural forms in the migration. ICU MessageFormat (select, nested
  plural) is a phase-2 extension file
  (`translations/dockflow.icu.json`, referenced only from
  `dockflow.localization`) for strings suffixes cannot express; plain
  strings remain the fallback everywhere.
- **Rich text stays out of translations.** Values are plain text; <!-- req:language-pack-format-0035 -->
  markup is composed by components around placeholders, exactly as
  today. A pack can never inject HTML.
- **Metadata VS Code has no field for** — direction (rtl), script, <!-- req:language-pack-format-0036 -->
  fallback chain, coverage, source-catalogue fingerprint, authors,
  licence — lives in `dockflow.localization`. Region formatting
  (dates, numbers, currency, first weekday, units) derives from the
  BCP-47 id via `Intl`, with per-pack overrides in the same block for
  locales where the platform default is wrong.

## 4. Runtime: registry, layering, switching <!-- req:language-pack-format-0037 -->

### 4.1 Pack registry <!-- req:language-pack-format-0038 -->

Installed packs are account data (“data everywhere”): manifest + <!-- req:language-pack-format-0039 -->
translation files stored per account in Postgres, cached in
localStorage/IndexedDB for first paint, listed/managed in
Settings → Language (install from file/URL, enable/disable, remove,
coverage, update check) and in the language menu. Built-in EN/CS/SK
ship as packs in the app bundle (§7) and appear in the same registry
marked built-in. The whole surface is tRPC procedures
(`languagePacks.list/install/remove/setActive/coverage/export`),
auto-projected to MCP like every other procedure.

### 4.2 Source catalogue <!-- req:language-pack-format-0040 -->

The English source strings become a generated catalogue artefact: <!-- req:language-pack-format-0041 -->
every key, its source text, placeholder names, namespace, and a
content hash, stamped with app version + commit count (versioning is
commit-count based). The catalogue is what pack authors translate
against, what the validator checks coverage/staleness against, and
what `bundle.l10n.json` export emits. A pack whose `keyHash` predates
the running catalogue still loads; missing/changed keys fall back to
English and the pack shows its real coverage percentage instead of
silently rotting.

### 4.3 Layering (extension over VS Code) <!-- req:language-pack-format-0042 -->

VS Code resolves one file per translation id, no per-key merge. <!-- req:language-pack-format-0043 -->
Dockflow layers per key, highest first:

1. User string overrides (Settings → Language → customise strings; <!-- req:language-pack-format-0044 -->
   stored per account, exportable as a bare `*.i18n.json`).
2. Active resourcepack + active language <!-- req:language-pack-format-0045 -->
   (`<pack>/languages/<languageId>/` — the pack's own wording).
3. `dockflow` resourcepack + active language (complete reference <!-- req:language-pack-format-0046 -->
   wording for every key the active pack does not override).
4. Installed standalone language packs for the active language, in <!-- req:language-pack-format-0047 -->
   user order (e.g. a community pack under an official one).
5. Fallback chain from the pack/`Intl` (`sk-SK → sk → cs → en`), <!-- req:language-pack-format-0048 -->
   applied at each layer above.
6. `dockflow` resourcepack + English source; the key itself is the <!-- req:language-pack-format-0049 -->
   final fallback and a validator error in shipped packs.

Layering is the same stack model as themes/profiles: data layers over <!-- req:language-pack-format-0050 -->
shared components, order user-visible and reorderable.

### 4.4 Switching <!-- req:language-pack-format-0051 -->

Live, no restart (a deliberate improvement over VS Code): select → <!-- req:language-pack-format-0052 -->
load namespace bundles → `i18next` resource swap → retitle panels,
sync `<html lang>` and `<html dir>`, switch `Intl` locale for
formatting. `general.language` becomes a BCP-47 id validated against
installed packs (today's en/cs/sk keep working as ids). First run:
match `navigator.languages` against installed packs by exact id, then
language subtag, then English. Language stays a global user setting
that profiles inherit (existing theme-stack rule); switching
resourcepack re-resolves the same language through that pack's
wording layer (§4.3) live, with no language change. A profile may
*recommend* a language, never force one — no profile special cases.

### 4.5 Server strings <!-- req:language-pack-format-0053 -->

Server-originated user-visible text (errors, notifications, MCP tool <!-- req:language-pack-format-0054 -->
descriptions, emails when a mail sender exists) moves to stable keys +
params over the wire; the client renders through the active pack, and
the server holds the same packs for headless rendering (CLI/MCP
responses in the account's language). The `server` namespace in the
pack is the contract; procedures return `{ key, params }`, never
pre-rendered English, for anything a user reads.

## 5. Validation and safety <!-- req:language-pack-format-0055 -->

Installing a pack runs the validator (also a CLI: <!-- req:language-pack-format-0056 -->
`.dev/scripts/language-pack.ts validate|coverage|import|export`):

- Manifest schema (standard fields + `dockflow.localization`), <!-- req:language-pack-format-0057 -->
  `languageId` is valid BCP-47, referenced paths exist inside the
  package.
- **Code-free enforcement:** a language pack contributes <!-- req:language-pack-format-0058 -->
  localizations only. `main`, activation events and other contribution
  points are refused, not ignored — a pack is data, and installing one
  never executes anything.
- Archive safety: zip-slip/path traversal refused, entry count and <!-- req:language-pack-format-0059 -->
  uncompressed size capped, JSON parsed with duplicate-key detection,
  `__proto__`-class keys refused.
- Message checks reusing `packages/client/src/lib/i18n-parity/`: unknown keys reported <!-- req:language-pack-format-0060 -->
  (kept, for forward compatibility), missing keys counted into
  coverage, placeholder-name mismatches are errors for the affected
  string (falls back to English, listed in the install report),
  empty strings treated as missing.
- Provenance: publisher + version + licence shown before install; <!-- req:language-pack-format-0061 -->
  signature/hash recorded per account so an updated pack is a visible
  change. Marketplace/gallery distribution is a later decision (§8);
  file/URL install is the baseline and works offline.

## 6. Interop: real VS Code packs in, Dockflow packs out <!-- req:language-pack-format-0062 -->

### 6.1 Importing an official/community VS Code language pack <!-- req:language-pack-format-0063 -->

A `vscode-language-pack-cs` `.vsix` installs as-is. Its `vscode` <!-- req:language-pack-format-0064 -->
translation file feeds the semantic-equivalence map: Dockflow keys
whose meaning is VS Code's own (common commands, settings labels,
workbench chrome in the VS Code profile) resolve from the pack's
module/key pairs via a maintained mapping table
(`dockflow key ↔ vscode module + key`). Everything unmapped is
preserved verbatim in the stored pack and re-exported losslessly; the
coverage report states plainly what fraction of Dockflow the imported
pack actually translates. It will not magically translate Music or
KiCad strings — the report says so instead of implying otherwise.

### 6.2 Importing `l10n` / `package.nls` bundles <!-- req:language-pack-format-0065 -->

`bundle.l10n.<locale>.json` (source-as-key) imports by matching source <!-- req:language-pack-format-0066 -->
strings against the catalogue (exact, then normalised whitespace/
placeholder form); unmatched entries are reported, not dropped.
`package.nls.<locale>.json` imports as manifest strings for the
pack's own metadata. This is the harvest path for translations that
already exist in the VS Code ecosystem for shared vocabulary.

### 6.3 Exporting <!-- req:language-pack-format-0067 -->

Any installed/built-in pack exports as a standards-valid `.vsix`: <!-- req:language-pack-format-0068 -->
`contributes.localizations`, `translations/*.i18n.json` with header,
`package.nls.json` + per-locale files for its own name/description,
README. The `dockflow` extension block rides along; VS Code installs
the pack and uses its `vscode` file if present. Round-trip test:
export → import → byte-stable messages, unknown fields preserved.

## 7. Migration from today's i18n <!-- req:language-pack-format-0069 -->

1. **Catalogue generation.** Script extracts EN resources into the <!-- req:language-pack-format-0070 -->
   source catalogue (keys, namespaces by first key segment refined by
   hand where a segment spans panels, placeholder inventory). Mixed
   flat/nested keys normalise to dotted ids; the flattening already
   exists in `packages/client/src/lib/i18n-parity/flatten-translations.ts`.
2. **Built-in packs.** CS/SK resources convert to the `dockflow` <!-- req:language-pack-format-0071 -->
   resourcepack's language folders
   (`.data/resourcepacks/dockflow/languages/cs/`, `.../sk/`, EN
   catalogue as `.../en/`) in canonical format; placeholder conversion
   `{{name}} → {name}`, plural suffixes introduced where CS/SK grammar
   needs them. Every other built-in resourcepack (vscode, macos,
   windows, windows-xp, claude, chatgpt, zed) gains
   `languages/<languageId>/` override packs holding only keys whose
   wording differs in that profile, seeded from that product's own
   vocabulary. The i18n-parity test retargets at the `dockflow` pack
   files (complete) and validates override packs as subsets with
   matching placeholders, so the gate survives the move.
3. **Runtime adapter.** `ensureLanguage()` generalises to <!-- req:language-pack-format-0072 -->
   `ensureLanguagePack(languageId)`: resolve layers (§4.3), convert
   placeholders/suffixes, `addResourceBundle` per namespace. The
   hardcoded `LANGUAGES` array becomes a registry query; the language
   menu lists installed packs by `localizedLanguageName`.
4. **Hardcoded locale unions.** The `'en' | 'cs' | 'sk'` domain types <!-- req:language-pack-format-0073 -->
   (vector/cad/image/kicad announcement locales, server zod enums)
   split into two kinds: display-language consumers, which take any
   installed pack id; and content-language features (hyphenation,
   dictation, document language), which keep their own capability
   lists and gain languages by capability, not by pack. The audit
   classifies each site; none silently widens.
5. **Settings.** `general.language` values en/cs/sk are already valid <!-- req:language-pack-format-0074 -->
   ids — no data migration. New settings: enabled packs + order, user
   overrides, formatting-locale override (display language ≠ region
   formatting, e.g. English UI with Slovak dates).

Each step is a slice with the parity gate green; the client keeps <!-- req:language-pack-format-0075 -->
working in EN/CS/SK throughout.

## 8. Decisions for the maintainer <!-- req:language-pack-format-0076 -->

1. **Canonical payload:** `translations/*.i18n.json` `contents` <!-- req:language-pack-format-0077 -->
   (recommended — it is the actual language-pack format) vs
   `bundle.l10n.*` as the primary file (authoring format, source-as-
   key). Plan assumes the former, latter import/export only.
2. **Layering:** per-key layering with user overrides (recommended, <!-- req:language-pack-format-0078 -->
   matches theme stacks) vs VS Code's one-pack-per-language purity.
3. **Distribution:** file/URL install baseline; a Dockflow pack <!-- req:language-pack-format-0079 -->
   gallery/marketplace later, or piggyback VS Code Marketplace
   conventions (publisher + `.vsix`) from day one?
4. **RTL scope (resolved, implemented):** `dir` plumbing, the <!-- req:language-pack-format-0080 -->
   logical-properties audit, and the closure codemod
   (`.dev/scripts/rtl-logical-codemod.ts`, `--check` is the zero
   gate for convertible classes). Flex/grid layout mirrors
   automatically under `dir="rtl"`; every convertible physical
   spacing/alignment/border/radius utility in the client tree is
   converted to its logical form (`ms-`/`me-`/`ps-`/`pe-`/
   `text-start`/`text-end`/`border-s`/`border-e`), and every
   remaining physical token sits in a named exact allowance in
   `.dev/tests/unit/logical-properties-audit.test.ts` keyed to its
   mechanism (vendor JS geometry, physical side APIs, `left-1/2`
   centring, canvas/editor axes, author-specified alignment,
   prose/DOM ids) — whole-tree ungated count is zero. The live
   pack check is `applyHtmlDirection`
   (`packages/lib/src/layout-direction/apply-html-direction.ts`,
   called by the i18n language-change hook and settings apply)
   plus `.dev/scripts/rtl-pack-headless.ts`, which installs a
   fixture Arabic pack, flips `dir` live and asserts the chrome
   mirrors. Directional icons and canvas/editor surfaces stay
   physical by design.
5. **ICU phase 2** as planned, or suffix-keys only indefinitely? <!-- req:language-pack-format-0081 -->

## 9. Verification (when built) <!-- req:language-pack-format-0082 -->

- Golden fixtures: built-in CS pack round-trips export→import with <!-- req:language-pack-format-0083 -->
  identical messages; a real VS Code CS language pack imports with a
  coverage report and lossless re-export; a hostile pack (code
  contributions, zip-slip, placeholder mismatch, duplicate keys) is
  refused/reported per §5.
- Parity gate on shipped packs (union of keys, placeholders, plural <!-- req:language-pack-format-0084 -->
  categories present for CS/SK in the `dockflow` pack; every other
  resourcepack's override keys exist in the catalogue with matching
  placeholders).
- Wording test: a key overridden in the vscode pack renders VS <!-- req:language-pack-format-0085 -->
  Code's wording under that resourcepack and Dockflow's wording
  under the dockflow resourcepack, same language, live switch.
- Headless: install a fixture pack (e.g. a partial German pack), <!-- req:language-pack-format-0086 -->
  switch live, shell + panel titles + settings render translated with
  English fallback on missing keys, `<html lang/dir>` correct,
  reload persists per account.
- Bundle budget: shell namespace only in initial chunk; other <!-- req:language-pack-format-0087 -->
  namespaces lazy, same discipline as today's CS/SK split.
