# Plan + contract: context bus <!-- req:context-bus-0001 -->

Preserved contract detail (former plan: context-bus.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:context-bus-0002 -->

Status: slices 1–5 implemented 2026-12-27 (contract, producers, Send-to, composer chips + @file/@diff/@selection/@terminal/@page mentions, chat/Assistant/ACP consumers, create-PR branch card/dialog, branch-from-issue, PR checks + send-failing-checks, per-hunk review, omnibar/palette/toolbar actions). ADR-0030. Positive statements <!-- req:context-bus-0003 -->
only; this file is the contract the code is built against.

## Goal <!-- req:context-bus-0004 -->

Anything the maintainer is looking at in Dockflow reaches an agent in one action: <!-- req:context-bus-0005 -->
editor selection, file, git diff, terminal output, DB result, browser page,
diagram, document selection. One "Send to …" surface routes context to the
Chat tab (LiteLLM models), the Assistant bridge conversation, or an ACP agent
session. The same loop closes on the way out: Source Control creates pull
requests, shows PR status/checks, and branches from issues, so work an
agent produces lands as a reviewable PR without leaving Dockflow.

## Contract <!-- req:context-bus-0006 -->

### 1. Context item — the unit that travels <!-- req:context-bus-0007 -->

`packages/client/src/lib/context-bus.ts` (types + client registry) and <!-- req:context-bus-0008 -->
`packages/server/src/context-bus.ts` (validation + rendering). One item per thing
sent; a send carries one or more items plus the user's message.

<!-- req:context-bus-0009 -->

```ts
export type ContextKind =
  | 'selection'      // editor/document/diagram text selection
  | 'file'           // whole file or @mention reference
  | 'diff'           // git diff (file, staged set, commit, branch range)
  | 'terminal'       // terminal selection or recent output tail
  | 'db-result'      // query + result rows (capped)
  | 'db-schema'      // table structure/DDL
  | 'page'           // browser page: url, title, extracted text/selection
  | 'issue'          // GitHub issue
  | 'pull-request'   // GitHub PR summary/checks
  | 'image'          // screenshot/diagram export (attachment part)
  | 'text';          // freeform (clipboard item, note)

export interface ContextItem {
  id: string;                    // uuid, stable across resend
  kind: ContextKind;
  /** Chip label: `App.tsx:12–40`, `diff: 3 files`, `terminal output`. */
  label: string;
  /** Origin panel id + target type, aligned with context-target types. */
  source: { panelId: string; targetType: string };
  /** Where it points, when it points somewhere durable. */
  ref?: {
    path?: string;               // workspace-relative
    range?: { startLine: number; endLine: number };
    url?: string;
    repo?: { owner: string; name: string };
    number?: number;             // issue/PR number
    commit?: string;
  };
  /** Rendered body. Server fills/truncates; client preview uses the same. */
  body: string;
  language?: string;             // fence language for code/diff/sql
  truncated?: { originalBytes: number; keptBytes: number };
  capturedAt: string;            // ISO timestamp
}
```

Rules: <!-- req:context-bus-0010 -->

- Bodies cap at 64 KiB per item and 256 KiB per send; truncation keeps <!-- req:context-bus-0011 -->
  head + tail with an explicit marker line and sets `truncated`.
- `ref` is the durable pointer; `body` is the snapshot the agent reads. <!-- req:context-bus-0012 -->
  A `file` item sent as an @mention carries `ref.path` and an empty body;
  the server hydrates the body at send time from the workspace (fresh
  content, `.env*` and keychain material always excluded by the existing
  workspace-path guards).
- Sensitive sources are excluded at capture: keychain items, `.env*` <!-- req:context-bus-0013 -->
  contents, clipboard items flagged sensitive, and browser pages on
  keychain-autofill origins produce no context item and the menu entry
  explains why in its tooltip.
- Items render to one canonical markdown block per item (header line with <!-- req:context-bus-0014 -->
  label + ref, fenced body) in `renderContextItems()` on the server; the
  Chat UI chip preview, Assistant bridge text, and ACP prompt all use that
  exact rendering, so every consumer sees identical context.

### 2. Producers — capture hooks <!-- req:context-bus-0015 -->

Panels register producers the same way they register context actions: <!-- req:context-bus-0016 -->

<!-- req:context-bus-0017 -->

```ts
export interface ContextProducer {
  /** Context-target types this producer serves (`file`, `git-change`, …). */
  targetTypes: string[];
  /** Build items for a resolved target; null declines. */
  capture(target: ContextTarget): Promise<ContextItem[] | null>;
}
export function useContextProducer(producer: ContextProducer): void;
export function captureContext(target: ContextTarget): Promise<ContextItem[]>;
```

- The global context menu gains a "Send to" submenu on every target a <!-- req:context-bus-0018 -->
  producer serves; the global toolbar gains the same action for the
  focused target; keybinding `mod+shift+a` (rebindable) sends the focused
  target. All three call `captureContext` — one path, three doors.
- Producer coverage at launch: <!-- req:context-bus-0019 -->
  - Editor: selection (with path + line range), whole file, diagnostics <!-- req:context-bus-0020 -->
    line under cursor when present.
  - Files: file/folder (folder = tree listing + file count, bodies only <!-- req:context-bus-0021 -->
    for files the maintainer expands in the preview).
  - Source Control: selected change diff, all staged diff, commit diff, <!-- req:context-bus-0022 -->
    branch-vs-base diff.
  - Terminal: selection; "recent output" = last 200 lines of scrollback <!-- req:context-bus-0023 -->
    with the last command line marked.
  - Database: current query + result page (rows capped at 100, values <!-- req:context-bus-0024 -->
    capped at 200 chars), table schema/DDL.
  - Browser: page URL + title + readability-extracted text (server-side <!-- req:context-bus-0025 -->
    extraction through the existing proxy transport), or page selection
    when text is selected.
  - Diagram: Mermaid source + node/edge selection summary; PNG export as <!-- req:context-bus-0026 -->
    an `image` item on request.
  - Document: selection with document path; whole document as markdown. <!-- req:context-bus-0027 -->
  - GitHub: issue, PR (body + checks + changed-file list). <!-- req:context-bus-0028 -->
  - Chat: any message re-sent to another conversation/agent. <!-- req:context-bus-0029 -->
- Capture runs client-side for state the client owns (selection, <!-- req:context-bus-0030 -->
  scrollback) and server-side for state the server owns (diff, file
  hydration, page extraction, DB rows) via `context.capture` tRPC —
  server-processing rule holds.

### 3. Composer — preview before send <!-- req:context-bus-0031 -->

- "Send to" opens the Chat tab composer with context chips attached <!-- req:context-bus-0032 -->
  (label, kind icon, remove, expand-to-preview with the exact rendered
  markdown). The maintainer types the instruction and picks the destination:
  current conversation, new Chat conversation (model picker), Assistant, or
  an ACP agent (existing session or new). Destination defaults to the
  last used; Assistant is first when the bridge is available.
- `@` in the composer opens file mention search (ripgrep-backed file <!-- req:context-bus-0033 -->
  list, same source as omnibar Code mode); selecting inserts a `file`
  item chip. `@selection`, `@diff`, `@terminal`, `@page` insert the
  current focused equivalents.
- Chips persist in the sent message as a `data-context` part alongside <!-- req:context-bus-0034 -->
  the text part, so history shows what the agent saw; re-sending a
  message reuses its items verbatim.

### 4. Consumers — one send path, three transports <!-- req:context-bus-0035 -->

`context.send` tRPC mutation (server) is the single entry: <!-- req:context-bus-0036 -->

<!-- req:context-bus-0037 -->

```ts
context.send({
  destination:
    | { kind: 'chat'; conversationId?: number; model?: string }
    | { kind: 'assistant' }
    | { kind: 'acp'; conversationId?: number; agentId?: string },
  message: string,
  items: ContextItem[],
}) => { conversationId: number; messageId: number }
```

- Server validates items (zod schema mirroring §1), hydrates `file` <!-- req:context-bus-0038 -->
  @mentions, enforces caps and sensitive exclusions again server-side,
  renders the canonical markdown, appends the user message (text part +
  `data-context` part) to the conversation, then dispatches per kind:
  - `chat`: existing `POST /api/chat` streaming path with the rendered <!-- req:context-bus-0039 -->
    context prepended to the user turn.
  - `assistant`: existing bridge inbox file; `text` = instruction + rendered <!-- req:context-bus-0040 -->
    context; bridge protocol gains an optional `context` array field
    (additive; Assistant reads items structurally when present).
  - `acp`: existing `acp.prompt` with rendered context as the prompt <!-- req:context-bus-0041 -->
    prefix; ACP resource-link content blocks carry `ref.path` files
    natively when the agent advertises support, markdown otherwise.
- Ownership: conversations stay owner-scoped exactly as today; Assistant <!-- req:context-bus-0042 -->
  destination keeps the owner-only bridge gate; ACP sessions keep their
  workspace-root fs/terminal restrictions.
- Failures surface as typed errors (`context-too-large`, <!-- req:context-bus-0043 -->
  `sensitive-source`, `destination-unavailable`) rendered as toasts with
  the chip set preserved in the composer for retry.

### 5. Create-PR flow (Git + GitHub loop) <!-- req:context-bus-0044 -->

Source Control gains a GitHub section (same unified component in tab and <!-- req:context-bus-0045 -->
sidebar; GitHub panel remains the browsing surface):

- Current branch card: branch name, ahead/behind, upstream, and PR state <!-- req:context-bus-0046 -->
  for the branch (`github.branchPullRequest` query: number, title,
  state, checks summary, review decision, URL) polled with the existing
  query defaults and refreshed on push.
- "Create pull request" action (toolbar, context menu on branch, <!-- req:context-bus-0047 -->
  palette): dialog with base branch picker (default: repo default
  branch), title (prefilled from branch name / last commit), body
  (prefilled with commit list; "Draft with Assistant/agent" fills it through
  the context bus with the branch diff as a `diff` item), draft toggle,
  labels/reviewers pickers when the token scopes allow. Submit pushes
  the branch first when it has no upstream (explicit checkbox, default
  on), then `github.createPullRequest` (Octokit `pulls.create`) returns
  the PR; success toast links to it and the branch card updates.
- Branch from issue: issue rows (GitHub panel + omnibar) gain "Create <!-- req:context-bus-0048 -->
  branch" — name prefilled `issue-<n>-<slug>`, created from the default
  branch via `git.createBranch` + checkout; the issue becomes a context
  item offered to Assistant/ACP in the same dialog ("Send issue to agent").
- PR checks in Source Control: failing check names link out; "Send <!-- req:context-bus-0049 -->
  failing checks to agent" captures PR + check output as context items.
- Agent diff review ties in: ACP/Assistant edits appear in Source Control as <!-- req:context-bus-0050 -->
  ordinary changes; per-hunk accept/reject is the follow-up slice (§7),
  and commit → push → create-PR completes the loop from the same panel.

Server contract additions (`packages/server/src/github.ts`, Octokit, existing <!-- req:context-bus-0051 -->
device-flow token; token scopes already cover repo write):

<!-- req:context-bus-0052 -->

```ts
integrations.githubBranchPullRequest({ owner, repo, branch })
  => { unavailable: string | null, pullRequest: { number, title, state, draft, url, baseRef, checks: { passing, failing, pending, failingNames }, checkRuns[], reviewDecision } | null }
  (ambient card + 60s poll: GitHub not connected is typed `unavailable`, never a 412; the card stops polling while unavailable)
integrations.githubCreatePullRequest({ owner, repo, head, base, title, body, draft, labels[], reviewers[], dryRun })
  => { number, url, dryRun }
integrations.githubRepoMeta({ owner, repo }) => { unavailable: string | null, defaultBranch: string | null, labels[], collaborators[] }
git.pushBranch({ branch? }) / git.branchCommits({ base }) => { commits[], diff, filesChanged }
git.hunks({ path, staged }) / git.applyHunk({ path, staged, hunkIndex, action: accept|reject })
context.capture({ kind: 'branch-diff', base }) => diff item vs base
```

Repo identity resolves from the workspace `origin` remote <!-- req:context-bus-0053 -->
(`git.remotes` + URL parse); a non-GitHub or missing remote hides the
GitHub section and the create-PR action explains itself in its tooltip.

### 6. Persistence, settings, customisation <!-- req:context-bus-0054 -->

- No new tables: context rides in `chat_messages.parts` as a <!-- req:context-bus-0055 -->
  `data-context` part (jsonb, additive). Composer draft chips persist in
  localStorage per account like other UI state.
- Settings: `chat.contextDestination` (last-used default), <!-- req:context-bus-0056 -->
  `chat.contextBodyCapKiB` (default 64), `chat.sendContextShortcut`
  through the keybinding registry. "Send to" menu placement follows the
  existing context-menu customisation (group/order/hide per target).
- i18n: all new strings in EN/CS/SK. <!-- req:context-bus-0057 -->

### 7. Slices (each shippable, verified before the next) <!-- req:context-bus-0058 -->

1. Types + registry + capture for editor selection/file/diff/terminal; <!-- req:context-bus-0059 -->
   "Send to" submenu + composer chips; `context.send` to chat + Assistant.
2. ACP destination + `@` mentions + DB/page/diagram/document producers. <!-- req:context-bus-0060 -->
3. Create-PR: branch card, dialog, `github.*` additions, branch-from-issue. <!-- req:context-bus-0061 -->
4. PR checks + send-failing-checks; agent per-hunk diff review surface. <!-- req:context-bus-0062 -->
5. Polish: omnibar "Send … to Assistant" actions, palette entries, profile <!-- req:context-bus-0063 -->
   defaults, docs (PRD row, ADR, AGENTS.md) updated per slice.

### 8. Verification <!-- req:context-bus-0064 -->

- `.dev/scripts/context-bus-smoke.ts`: item validation, caps/truncation, <!-- req:context-bus-0065 -->
  sensitive exclusion, canonical rendering, @mention hydration, send to
  each destination against mock ACP + bridge tmp dirs.
- Headless flows: select code → Send to Assistant → chip + message in Chat; <!-- req:context-bus-0066 -->
  staged diff → Send to chat; create-PR dialog against a scratch repo
  (dry-run mode flag stops before `pulls.create`).
- `bun run verify` green; bundle budgets unchanged (producers lazy with <!-- req:context-bus-0067 -->
  their panels; composer chips in the Chat chunk).

### 9. Dependencies <!-- req:context-bus-0068 -->

None new. Octokit, AI SDK parts, ACP SDK, ripgrep and the bridge already <!-- req:context-bus-0069 -->
cover every transport; readability extraction reuses the browser proxy
transport with a small in-repo extractor (flag if a library proves
necessary — discuss first per standing rule).

## Preserved contract detail — remainder <!-- req:context-bus-0070 -->

Contract detail from the former plan that the rows above do not carry <!-- req:context-bus-0071 -->
verbatim, preserved here so deleting the plans directory loses no
contract content. The rows above are the current state; this section
is the preserved detail behind them.

Chat tab (LiteLLM models), the Assistant conversation, or an ACP agent <!-- req:context-bus-0072 -->

  Chat UI chip preview, Assistant message text, and ACP prompt all use that <!-- req:context-bus-0073 -->

  last used; Assistant is first when the Assistant is available. <!-- req:context-bus-0074 -->

  - `assistant`: persisted conversation message; text = instruction + rendered <!-- req:context-bus-0075 -->
