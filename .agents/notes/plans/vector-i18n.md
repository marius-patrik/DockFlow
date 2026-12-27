# Vector §25 Internationalisation EN/CS/SK depth (slice 31)

Contract: parity §25 engine + panel + procedures. No new dependencies, no
profile special cases. Stacked on slice 30 (§24 accessibility).

## Engine `src/lib/illustrator/i18n.ts`
- Locale model en/cs/sk (+ junk fallback to en), BCP-47 tags, document
  language independent of UI language.
- Term catalogue: tool, effect, blend-mode and harmony-rule names in
  EN/CS/SK; lookup with EN fallback + missing-translation report.
- Number/date/unit formatting per locale (decimal comma CS/SK, grouping);
  measurement parsing accepting both separators and pt/mm/cm/in/px units.
- Smart quotes per language (EN “ ”, CS/SK „ “), apostrophes, punctuation
  spacing (non-breaking space before %/units in CS/SK).
- Spelling check against built-in EN/CS/SK wordlists (diacritics-aware,
  suggestions by edit distance); hyphenation points by syllable rules.
- Diacritics coverage: CS/SK glyph set check + font-fallback chain builder.
- Collation/sorting per locale (Intl.Collator) for swatches/layers/fonts.
- Shortcut display adapts to QWERTZ CS/SK layout, bindings unchanged.
- Template/preset names localised; user content never auto-translated
  (explicit guard).
- PDF/SVG language metadata from document language.
- RTL/complex-script detection independent of UI language.

## Server (auto-MCP)
`illustrator.i18nCatalogue`, `illustrator.i18nOp`
(terms/format/parse/quotes/spell/hyphenate/collate/shortcut/metadata/audit).

## Panel
WorkspacePanel Language section: UI/document locale selects, term lookup,
number+measurement demo, smart-quote conversion, spell/hyphenation check,
collation demo, shortcut display, metadata readout. EN/CS/SK keys.

## Honest partials
Full Hunspell dictionaries and complete UI-string audit remain open;
built-in wordlists cover common vocabulary, fallback reporting is the
mechanism for the rest.
