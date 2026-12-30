# Requests — Patrik's messages, verbatim

Every Dockflow-related message Patrik gives Percy is recorded here
verbatim (Patrik, 2026-12-28). This log is the source of truth for what
was actually asked; rules in `.agents/AGENTS.md`, rows in
`.agents/PLAN.md` and parity checklists are audited
against it.

## Format

- One file per day: `YYYY-MM-DD.md` (Patrik's local date), append-only.
- Entry: `## HH:MM CET` heading, then the message as a blockquote,
  exact wording/spelling/punctuation/line breaks, one `> ` per line.
- Relayed messages attributed to Patrik are marked `(relayed via <name>)`
  in the heading. Other people's own words are not recorded here.
- Attachments/screenshots: `[attachment: <description>]` after the quote.
- Secrets, tokens, passwords and device codes are never recorded; the
  value is replaced with `[redacted]` and the redaction noted.
- Recording happens the same turn the message arrives and never blocks
  the work; entries commit with the next atomic commit on a branch off
  `dev`, pushed to GitHub and landed by the integrator like everything
  else (batch-merged into `dev`, pushed directly).

Skill: `~/workspace/custom-skills/record_dockflow_requests/SKILL.md`
(Percy's Muse custom skill) mirrors this spec.
