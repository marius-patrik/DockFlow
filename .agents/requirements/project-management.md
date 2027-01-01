# Project Management — Jira + Linear + Asana + ClickUp + MS Project Parity Checklist <!-- req:project-management-0001 -->

> **Status (2026-12-29): parity deferred.** Freeze until the TODO issues are zero and the maintainer has tested the client; open boxes below are the BACKLOG inventory, not the current queue. GitHub issues are canonical for sequencing. A box flips only when implemented + verified. <!-- req:project-management-0002 -->

> **Parity = every box checked + verified.** Checked only when working <!-- req:project-management-0003 -->
> end-to-end and verified against reference behaviour, not UI-only.
> Work top-down by slice (plan: `.agents/requirements/project-management.md`).
> Reference union: Jira (issues/workflows/boards/reports), Linear
> (speed/keyboard/cycles/triage), Asana (tasks/timeline/portfolios/goals),
> ClickUp (custom fields/views/docs), MS Project (scheduling/Gantt/EVM),
> Monday (boards/automations), Notion (docs/databases). Dockflow-native:
> server-side processing, whole API as MCP, ultracustomizable, no profile
> special cases, EN/CS/SK, anyone-app (no person/project hardcoding).

## 1. Workspaces, projects, portfolios <!-- req:project-management-0004 -->
- [ ] Workspace create/rename/archive/delete, icon/colour, description <!-- req:project-management-0005 -->
- [ ] Multiple workspaces per account, switcher, per-workspace settings <!-- req:project-management-0006 -->
- [ ] Project create from blank/template/import, key prefix (e.g. ABC-123) <!-- req:project-management-0007 -->
- [ ] Project types: software, business, marketing, ops, personal, custom <!-- req:project-management-0008 -->
- [ ] Project status (on track/at risk/off track/on hold/done), health updates <!-- req:project-management-0009 -->
- [ ] Project lead/owner, members, watchers, favourites, pinning <!-- req:project-management-0010 -->
- [ ] Project overview page: description, milestones, members, links, status <!-- req:project-management-0011 -->
- [ ] Project archive/restore/delete with retention + confirmation <!-- req:project-management-0012 -->
- [ ] Project duplication (with/without tasks, assignees, dates shift) <!-- req:project-management-0013 -->
- [ ] Folders/spaces grouping projects, nested hierarchy <!-- req:project-management-0014 -->
- [ ] Portfolios: cross-project rollup, health, workload, timeline <!-- req:project-management-0015 -->
- [ ] Programmes/initiatives grouping projects with objectives <!-- req:project-management-0016 -->
- [ ] Goals/OKRs: objectives, key results, progress rollup from projects/tasks <!-- req:project-management-0017 -->
- [ ] Project templates library, save-as-template, template variables <!-- req:project-management-0018 -->
- [ ] Project permissions: private/shared/public, role per project <!-- req:project-management-0019 -->
- [ ] Guest access scoped to project/task, expiry, revoke <!-- req:project-management-0020 -->
- [ ] Cross-project dependencies and links <!-- req:project-management-0021 -->
- [ ] Project budget/cost fields, currency, rollup <!-- req:project-management-0022 -->
- [ ] Project custom fields and metadata schema per type <!-- req:project-management-0023 -->

## 2. Tasks / issues core <!-- req:project-management-0024 -->
- [ ] Task create quick-add (title only), full form, keyboard shortcut <!-- req:project-management-0025 -->
- [ ] Issue types: task, bug, story, epic, subtask, milestone, custom types <!-- req:project-management-0026 -->
- [ ] Unique human key per project, stable URL/deep link <!-- req:project-management-0027 -->
- [ ] Title, rich description (Markdown/Tiptap), checklists in description <!-- req:project-management-0028 -->
- [ ] Status from workflow, priority, severity, labels/tags, components <!-- req:project-management-0029 -->
- [ ] Assignee (single/multi), reporter, watchers, collaborators <!-- req:project-management-0030 -->
- [ ] Start date, due date, time-of-day, timezone-aware, recurring tasks <!-- req:project-management-0031 -->
- [ ] Estimates: story points, hours, t-shirt, custom scale <!-- req:project-management-0032 -->
- [ ] Time tracking: log work, timers, remaining estimate, timesheets <!-- req:project-management-0033 -->
- [ ] Progress % (manual + derived from subtasks/checklists) <!-- req:project-management-0034 -->
- [ ] Subtasks nested unlimited, convert task<->subtask, promote <!-- req:project-management-0035 -->
- [ ] Checklists with assignee/due per item, templates <!-- req:project-management-0036 -->
- [ ] Dependencies: blocks/blocked-by, relates, duplicates, clones, parent/child <!-- req:project-management-0037 -->
- [ ] Dependency types FS/SS/FF/SF with lag/lead (MS Project) <!-- req:project-management-0038 -->
- [ ] Attachments: upload, link, preview, version, drag-drop, paste image <!-- req:project-management-0039 -->
- [ ] Comments: rich text, mentions, reactions, edit/delete, pin, resolve thread <!-- req:project-management-0040 -->
- [ ] Activity/history log per task, field-level diffs, audit trail <!-- req:project-management-0041 -->
- [ ] Custom fields: text, number, date, select, multi, user, checkbox, URL, <!-- req:project-management-0042 -->
      currency, rating, formula, rollup, relation, file, location, progress
- [ ] Required fields per type/status, field validation, defaults <!-- req:project-management-0043 -->
- [ ] Task templates, recurring templates, task duplication <!-- req:project-management-0044 -->
- [ ] Bulk edit: status, assignee, labels, dates, delete, move project <!-- req:project-management-0045 -->
- [ ] Multi-select in every view, shift-range, keyboard selection <!-- req:project-management-0046 -->
- [ ] Archive/trash/restore, permanent delete, retention policy <!-- req:project-management-0047 -->
- [ ] Task merge/dedupe, duplicate detection suggestions <!-- req:project-management-0048 -->
- [ ] SLA fields: response/resolution targets, breach timers, escalation <!-- req:project-management-0049 -->
- [ ] Approvals: request/approve/reject, multi-step, approver rules <!-- req:project-management-0050 -->
- [ ] Forms intake: public/internal form creates task, field mapping <!-- req:project-management-0051 -->
- [ ] Email-in: create/comment by email, per-project address <!-- req:project-management-0052 -->
- [ ] Quick actions everywhere: assign to me, snooze, remind, follow <!-- req:project-management-0053 -->
- [ ] Reminders/notifications per task, digest control <!-- req:project-management-0054 -->
- [ ] Task relations to Dockflow artefacts: file, commit, PR, document, <!-- req:project-management-0055 -->
      sheet, diagram, chat, calendar event, database row (typed links)
- [ ] Effort/capacity fields, billable flag, cost rate rollup <!-- req:project-management-0056 -->

## 3. Workflows & statuses <!-- req:project-management-0057 -->
- [ ] Custom statuses per project/type, categories todo/doing/done <!-- req:project-management-0058 -->
- [ ] Workflow editor: states, transitions, guards, validators, post-functions <!-- req:project-management-0059 -->
- [ ] Transition screens: required fields, comment, resolution <!-- req:project-management-0060 -->
- [ ] Resolutions (done/won't fix/duplicate…), reopen flow <!-- req:project-management-0061 -->
- [ ] WIP limits per status/column, violation warnings <!-- req:project-management-0062 -->
- [ ] Board columns mapped to statuses, swimlanes by assignee/epic/priority <!-- req:project-management-0063 -->
- [ ] Automation on transition (assign, notify, create subtask, webhook) <!-- req:project-management-0064 -->
- [ ] SLA/workflow timers, time-in-status reporting <!-- req:project-management-0065 -->
- [ ] Workflow schemes shared across projects, versioning, migration of tasks <!-- req:project-management-0066 -->
- [ ] Triage inbox: unassigned/new queue, accept/decline/merge (Linear) <!-- req:project-management-0067 -->
- [ ] Backlog state separate from board, ranking, refinement flags <!-- req:project-management-0068 -->

## 4. Views <!-- req:project-management-0069 -->
- [ ] Board/Kanban: drag-drop, columns, swimlanes, card fields config, WIP <!-- req:project-management-0070 -->
- [ ] List/table: inline edit, grouping, sorting, column config, virtualised <!-- req:project-management-0071 -->
- [ ] Backlog list: rank drag, epic grouping, sprint assignment <!-- req:project-management-0072 -->
- [ ] Timeline/Gantt: bars, dependencies arrows, milestones, critical path, <!-- req:project-management-0073 -->
      baseline, drag reschedule, zoom day-week-quarter-year, today line
- [ ] Calendar: month/week/day, drag reschedule, deadlines vs scheduled <!-- req:project-management-0074 -->
- [ ] Roadmap: epics/initiatives over quarters, now/next/later <!-- req:project-management-0075 -->
- [ ] Workload/capacity: per-person allocation, over-allocation heatmap <!-- req:project-management-0076 -->
- [ ] Dashboard widgets: counts, charts, burndown, activity, custom query <!-- req:project-management-0077 -->
- [ ] My work: assigned to me across projects, grouped by due/status <!-- req:project-management-0078 -->
- [ ] Inbox/notifications view, unread, snooze, archive <!-- req:project-management-0079 -->
- [ ] Saved views per user/project/shared, view permissions, default view <!-- req:project-management-0080 -->
- [ ] Filters: field operators, AND/OR groups, saved filters, quick filters <!-- req:project-management-0081 -->
- [ ] Sorting/grouping multi-level, collapsed groups persisted <!-- req:project-management-0082 -->
- [ ] Search within view + global search (full-text, key lookup, operators) <!-- req:project-management-0083 -->
- [ ] Mind-map / dependency graph view <!-- req:project-management-0084 -->
- [ ] Docs/wiki view per project (pages linked to tasks) <!-- req:project-management-0085 -->
- [ ] Form view, gallery/card view, map view (location fields) <!-- req:project-management-0086 -->
- [ ] Print/export view to PDF/CSV/XLSX/JSON, scheduled exports <!-- req:project-management-0087 -->
- [ ] Embed/share view link read-only with expiry/password <!-- req:project-management-0088 -->
- [ ] View customisation through Dockflow theme/layout system, density <!-- req:project-management-0089 -->

## 5. Agile: sprints, cycles, releases <!-- req:project-management-0090 -->
- [ ] Sprints/cycles: create, dates, goal, start/complete, carry-over rules <!-- req:project-management-0091 -->
- [ ] Sprint planning: capacity, velocity forecast, drag from backlog <!-- req:project-management-0092 -->
- [ ] Burndown/burnup charts, scope change tracking <!-- req:project-management-0093 -->
- [ ] Velocity chart, predictability, cycle-time/lead-time, throughput <!-- req:project-management-0094 -->
- [ ] Cumulative flow diagram, control chart, ageing WIP <!-- req:project-management-0095 -->
- [ ] Epics with progress rollup, epic roadmap, child issues <!-- req:project-management-0096 -->
- [ ] Releases/versions: fix versions, release notes generation, changelog <!-- req:project-management-0097 -->
- [ ] Milestones with dates, completion criteria, timeline markers <!-- req:project-management-0098 -->
- [ ] Estimation poker / planning sessions, async voting <!-- req:project-management-0099 -->
- [ ] Retrospectives: board, actions become tasks <!-- req:project-management-0100 -->
- [ ] Standup helper: yesterday/today/blockers from activity <!-- req:project-management-0101 -->
- [ ] Kanban metrics + Scrum board modes per project <!-- req:project-management-0102 -->
- [ ] Release calendar, freeze windows, deployment markers (GitHub link) <!-- req:project-management-0103 -->

## 6. Scheduling engine (MS Project depth) <!-- req:project-management-0104 -->
- [ ] Auto-scheduling from dependencies, constraints (ASAP/ALAP/MSO/MFO…) <!-- req:project-management-0105 -->
- [ ] Working calendars: project/resource/task calendars, holidays, shifts <!-- req:project-management-0106 -->
- [ ] Critical path calculation, float/slack, critical highlighting <!-- req:project-management-0107 -->
- [ ] Resource levelling, over-allocation resolution suggestions <!-- req:project-management-0108 -->
- [ ] Baselines (multiple), variance vs baseline, earned value (PV/EV/AC, <!-- req:project-management-0109 -->
      CPI/SPI), % complete methods
- [ ] Task types fixed units/duration/work, effort-driven scheduling <!-- req:project-management-0110 -->
- [ ] Summary tasks rollup dates/cost/work, outline levels WBS codes <!-- req:project-management-0111 -->
- [ ] Recurring tasks in schedule, hammock tasks, milestones zero-duration <!-- req:project-management-0112 -->
- [ ] Schedule health checks: dangling logic, leads/lags, constraints audit <!-- req:project-management-0113 -->
- [ ] What-if scenarios, schedule compare, Monte Carlo risk (later slice) <!-- req:project-management-0114 -->
- [ ] Import/export MS Project XML, Primavera XER (later), CSV schedule <!-- req:project-management-0115 -->

## 7. People, teams, capacity <!-- req:project-management-0116 -->
- [ ] Teams, departments, org chart, team capacity/velocity <!-- req:project-management-0117 -->
- [ ] Member roles: admin, manager, member, guest, viewer, custom roles <!-- req:project-management-0118 -->
- [ ] Permissions matrix per project/field/action, permission schemes <!-- req:project-management-0119 -->
- [ ] Availability: working hours, PTO/holidays, focus time, timezone <!-- req:project-management-0120 -->
- [ ] Allocation % per project, capacity planning across portfolio <!-- req:project-management-0121 -->
- [ ] Skills/tags on people, assignment suggestions by skill/load <!-- req:project-management-0122 -->
- [ ] Delegation, out-of-office reassignment rules <!-- req:project-management-0123 -->
- [ ] People directory, profile with assigned work and workload <!-- req:project-management-0124 -->
- [ ] Invite by email/link, domain auto-join, SCIM/SSO later slice <!-- req:project-management-0125 -->

## 8. Collaboration & communication <!-- req:project-management-0126 -->
- [ ] @mentions users/teams, mention notifications, autocomplete <!-- req:project-management-0127 -->
- [ ] Real-time presence: who viewing/editing, live updates (SSE/WS) <!-- req:project-management-0128 -->
- [ ] Simultaneous edit conflict handling, optimistic UI + revision check <!-- req:project-management-0129 -->
- [ ] Comments threads, internal vs external visibility <!-- req:project-management-0130 -->
- [ ] Project discussions/announcements, status updates feed <!-- req:project-management-0131 -->
- [ ] Chat integration: task thread in Dockflow Chat, share to chat <!-- req:project-management-0132 -->
- [ ] Meeting notes linked to project/tasks, action items extraction <!-- req:project-management-0133 -->
- [ ] Decision log per project <!-- req:project-management-0134 -->
- [ ] Email notifications: instant/digest/off per type, reply-by-email <!-- req:project-management-0135 -->
- [ ] Push/in-app notifications, notification centre, quiet hours <!-- req:project-management-0136 -->
- [ ] Watchers auto-add on comment/assign/mention, unwatch <!-- req:project-management-0137 -->
- [ ] Share task/project link with permission picker <!-- req:project-management-0138 -->

## 9. Automations & integrations <!-- req:project-management-0139 -->
- [ ] Rule builder: trigger/condition/action, no-code, templates <!-- req:project-management-0140 -->
- [ ] Triggers: created, status, assignee, due approaching, field change, <!-- req:project-management-0141 -->
      comment, schedule/cron, webhook-in
- [ ] Actions: assign, transition, comment, create task/subtask, notify, <!-- req:project-management-0142 -->
      set field, move project, call webhook, run Dockflow command/MCP tool
- [ ] Automation audit log, dry-run, disable on error loop protection <!-- req:project-management-0143 -->
- [ ] Webhooks out (signed), REST/tRPC API parity, API tokens scoped <!-- req:project-management-0144 -->
- [ ] GitHub: link PR/commit/branch, auto-transition on merge, issue sync <!-- req:project-management-0145 -->
- [ ] GitLab/Bitbucket later, branch naming with task key, smart commits <!-- req:project-management-0146 -->
- [ ] Calendar sync Google/Apple/Outlook: due dates, time blocking <!-- req:project-management-0147 -->
- [ ] Importers: Jira, Linear, Asana, ClickUp, Trello, Monday, Notion, <!-- req:project-management-0148 -->
      MS Project, CSV/JSON — mapping preview + report
- [ ] Exporters same set + full workspace backup/restore <!-- req:project-management-0149 -->
- [ ] Slack/Discord/Teams notifications later slice <!-- req:project-management-0150 -->
- [ ] Zapier/Make-style generic webhook recipes documented <!-- req:project-management-0151 -->
- [ ] MCP: every pm.* procedure auto-exposed, agent assignment, agent <!-- req:project-management-0152 -->
      assignee type with run status linked to task (Dockflow-native)
- [ ] AI assist via MCP only: summarise, breakdown, estimate, triage <!-- req:project-management-0153 -->
      suggestions — same API/permissions as humans, confirmation gates

## 10. Reporting & analytics <!-- req:project-management-0154 -->
- [ ] Dashboards per project/portfolio/user, widget catalogue, sharing <!-- req:project-management-0155 -->
- [ ] Charts: bar/line/pie/funnel, created-vs-resolved, status distribution <!-- req:project-management-0156 -->
- [ ] Reports: burndown, velocity, cycle time, SLA, workload, overdue, <!-- req:project-management-0157 -->
      completed per person/team, custom field aggregations
- [ ] Query language (JQL-like): fields, operators, functions, saved queries <!-- req:project-management-0158 -->
- [ ] Scheduled report emails/exports, report subscriptions <!-- req:project-management-0159 -->
- [ ] Portfolio health, risk register, RAID log (risks/assumptions/issues/deps) <!-- req:project-management-0160 -->
- [ ] Budget vs actual, time/cost reports, billable hours export <!-- req:project-management-0161 -->
- [ ] Goal progress reports, initiative status rollups <!-- req:project-management-0162 -->
- [ ] Audit log export, admin analytics (active users, automation usage) <!-- req:project-management-0163 -->

## 11. Docs, knowledge, files <!-- req:project-management-0164 -->
- [ ] Project wiki/pages (Document panel reuse), page tree, task embeds <!-- req:project-management-0165 -->
- [ ] Whiteboard/diagram embeds (Diagram panel), decision records <!-- req:project-management-0166 -->
- [ ] File library per project, versioning, preview, search inside files <!-- req:project-management-0167 -->
- [ ] Meeting/recording attachments, transcripts linked <!-- req:project-management-0168 -->
- [ ] Templates for docs, status updates, retros, specs <!-- req:project-management-0169 -->
- [ ] Knowledge search across tasks+docs+comments <!-- req:project-management-0170 -->

## 12. Personal productivity <!-- req:project-management-0171 -->
- [ ] My tasks, today/upcoming/anytime/someday (GTD), focus list <!-- req:project-management-0172 -->
- [ ] Time blocking on calendar, pomodoro/focus timer linked to task <!-- req:project-management-0173 -->
- [ ] Inbox capture quick-add global shortcut, omnibar create/search <!-- req:project-management-0174 -->
- [ ] Keyboard-first: shortcuts for every action, command palette entries <!-- req:project-management-0175 -->
- [ ] Saved searches, smart lists (overdue, unassigned, blocked, stale) <!-- req:project-management-0176 -->
- [ ] Personal dashboard, daily digest, weekly review flow <!-- req:project-management-0177 -->

## 13. Platform, quality, Dockflow integration <!-- req:project-management-0178 -->
- [ ] Panel `ProjectsPanel`, sidebar section, titlebar toolbar contributions <!-- req:project-management-0179 -->
- [ ] Context menus target-aware (task/project/column/person), customisable <!-- req:project-management-0180 -->
- [ ] Settings registry entries, generated forms, per-profile layers <!-- req:project-management-0181 -->
- [ ] Theme vars for board/status/priority colours, icon sizes tokenised <!-- req:project-management-0182 -->
- [ ] i18n EN/CS/SK every string, pluralisation, date/number locale <!-- req:project-management-0183 -->
- [ ] Accessibility: keyboard drag alternative, ARIA, focus ring, contrast <!-- req:project-management-0184 -->
- [ ] Performance: virtualised lists/boards, server pagination, indexes, <!-- req:project-management-0185 -->
      optimistic mutations, bundle budget, lazy panel chunk prefetch
- [ ] Persistence Postgres per account + localStorage UI state, offline <!-- req:project-management-0186 -->
      queue with conflict retry (reuse save-queue), revision numbers
- [ ] Permissions enforced server-side every procedure, RLS-ready scoping <!-- req:project-management-0187 -->
- [ ] Soft delete/trash, audit log, backup/restore, data export GDPR <!-- req:project-management-0188 -->
- [ ] Seed/demo project optional, empty states, onboarding tour <!-- req:project-management-0189 -->
- [ ] Unit/smoke/e2e: scheduling engine, workflow guards, permissions, <!-- req:project-management-0190 -->
      import mapping, board drag, query language; headless verification
- [ ] Docs: user guide, API/MCP reference, whats-new, PLAN row updates <!-- req:project-management-0191 -->
