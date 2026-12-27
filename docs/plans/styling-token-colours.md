# Styling: VS Code token-colour coverage (§T)

Contract for the STYLING-ENGINE §T box "Full VS Code token-colour key
coverage mapped onto editor vars".

## Problem

Syntax colouring has 11 `--editor-*` vars (keyword, keyword-control,
string, number, comment, type, function, variable, operator, tag,
attribute). VS Code themes distinguish ~30 token keys (constant,
property, parameter, namespace, enum/member, decorator, regexp,
escape, invalid, heading, link, punctuation, builtin, macro, label,
unit, selector, readonly, type parameter, event, modifier…), so a
profile cannot reproduce Dark/Light Modern token colours exactly and
several Monaco tokens (regexp, annotation, string.escape, invalid)
borrow unrelated vars.

## Vars

New Editor-group colour vars, each defaulting to a `var()` chain into
the existing var that paints it today, so stock rendering is
unchanged: `--editor-constant` (← number), `--editor-property` and
`--editor-parameter` (← variable), `--editor-namespace`,
`--editor-enum`, `--editor-type-parameter`, `--editor-builtin`
(← type), `--editor-enum-member` and `--editor-readonly`
(← constant), `--editor-decorator` and `--editor-macro`
(← function), `--editor-regexp` (← tag), `--editor-escape` and
`--editor-unit` (← number), `--editor-invalid` (← destructive),
`--editor-heading` (← keyword), `--editor-link` (← string),
`--editor-punctuation` (← operator), `--editor-label` and
`--editor-selector` (← attribute), `--editor-event` (← property),
`--editor-modifier` (← keyword). Registry + both `index.css` mode
blocks, Settings → Theme editable like every other var.

## Consumption

`buildMonacoTokenRules` maps the full Monaco token-name set onto the
vars (base names, dotted specifics, CSS/SQL/HTML/Pug/SCSS/Swift
variants, markdown heading/link), longest-prefix wins. Monaco's
standalone theme data has no `semanticTokenColors` field, so semantic
types are covered by naming their token rules (namespace, class,
interface, enum, enumMember, typeParameter, parameter, property,
event, macro, decorator, modifier, readonly variants); LSP semantic
tokens resolve through the same rule names.

## Profile data

VS Code ships Dark Modern / Light Modern exact hex for every new var
in both colour modes as colour-layer data. No profile branches.

## Verification

Unit tests pin registry + CSS chain defaults, rule coverage for every
new var (each var consumed by at least one rule, no rule borrowing a
sibling var for its own key), and VS Code hex in both modes.
Theme-stack suite green; theme-drift unchanged apart from
pre-existing FAILs; profile-identity grep clean.
