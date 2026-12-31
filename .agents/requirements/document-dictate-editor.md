# Document requirements — Dictate + Editor pane <!-- req:document-dictate-editor-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:document-dictate-editor-0002 -->
parity state and open clauses live in [document.md](document.md)
(§2 Dictate / Editor pane). No profile special cases.

## Dictate <!-- req:document-dictate-editor-0003 -->

- Pure engine `packages/client/src/lib/document/dictation.ts`: <!-- req:document-dictate-editor-0004 -->
  `parseDictation(transcript, language)` → ordered segments
  (`{kind:'text', text}` | `{kind:'action', action}`), actions:
  `new-paragraph`, `new-line`, `delete-word`, `delete-sentence`, `undo`,
  `capitalize-next`, `all-caps-next`. Punctuation commands in English,
  Czech and Slovak (period/full stop/bodka/tečka, comma/čiarka/čárka,
  question mark/otáznik/otazník, exclamation mark/výkričník/vykřičník,
  colon, semicolon, ellipsis, hyphen/dash, open/close quote, open/close
  parenthesis, new line/paragraph, scratch that, delete last word).
  Spoken punctuation attaches to the preceding word; the following word
  capitalises after sentence-ending punctuation. A command word only
  counts as a command when it stands alone as dictated (recognisers emit
  it as its own token run); "literal <word>" inserts the word itself.
- `dictationLanguages()` lists the recognition locales offered <!-- req:document-dictate-editor-0005 -->
  (en-GB, en-US, sk-SK, cs-CZ, de-DE, fr-FR); command tables cover
  en/cs/sk, other locales get punctuation spacing only.
- Client capture uses the Web Speech API (`SpeechRecognition` / <!-- req:document-dictate-editor-0006 -->
  `webkitSpeechRecognition`) when the browser provides it — microphone
  capture is input capture, so it stays client-side per the Document
  architecture rule. Interim results preview in the Dictate bar; final
  results insert at the cursor through the editor transaction (marks at
  the cursor apply). When recognition is unavailable the bar says so
  plainly and still accepts typed/pasted transcripts through the same
  command parser (also how agents and tests drive it).
- Server `document.dictation.parse` (protected, auto-MCP) runs the same <!-- req:document-dictate-editor-0007 -->
  engine so agents get identical command handling.

## Editor pane <!-- req:document-dictate-editor-0008 -->

- Pure engine `packages/client/src/lib/document/proofing.ts`: <!-- req:document-dictate-editor-0009 -->
  `analyzeProofing(paragraphs, options)` → `{ score, wordCount,
  categories, issues }`. Categories follow Word Editor: spelling,
  grammar, clarity, conciseness, formality, vocabulary, punctuation.
  Rules are deterministic and explainable (repeated word, sentence
  capitalisation, space before punctuation, double spaces, unbalanced
  quotes/parentheses, long sentences, filler phrases with a shorter
  replacement, contractions/informal words, over-used word, double
  punctuation, missing final punctuation, commonly confused pairs in
  unambiguous contexts). Each issue carries category, paragraph index,
  character range, excerpt, message and an optional replacement fix.
  Spelling uses a small built-in common-misspelling table (teh→the
  class) — full dictionary proofing stays a §9 item, annotated in
  parity. Score is 100 minus weighted issues per 100 words, clamped.
- Server `document.proofing.analyze` (protected, auto-MCP) runs the <!-- req:document-dictate-editor-0010 -->
  engine server-side per the Document architecture rule; the pane sends
  paragraph texts and renders the result.
- UI: transient Editor bar (find/editing-bar pattern, no in-panel <!-- req:document-dictate-editor-0011 -->
  toolbar) opened from Editing → Editor… and F7. Score + category
  counts, issue list grouped by category; clicking an issue selects
  the range in the editor, Apply fix replaces it, Ignore hides it for
  the session, Recheck re-runs. Dictate bar opened from
  Editing → Dictate… with language picker, start/stop, interim
  preview, command help, and transcript entry fallback.

## Persistence / migration <!-- req:document-dictate-editor-0012 -->

None: dictation language and ignored issues are session/localStorage <!-- req:document-dictate-editor-0013 -->
preferences; document content changes only through normal editor
transactions (autosave/mirror unchanged). No new dependencies, no
profile special cases, EN/CS/SK strings for all new copy.
