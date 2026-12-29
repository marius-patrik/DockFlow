# Project Management — Jira + Linear + Asana + ClickUp + MS Project Parity Checklist

> **Status (2026-12-29): parity deferred.** Freeze until PLAN TODO is zero and the maintainer has tested the client; open boxes below are the BACKLOG inventory, not the current queue. `.agents/PLAN.md` is canonical for sequencing. A box flips only when implemented + verified.

> **Parity = every box checked + verified.** Checked only when working
> end-to-end and verified against reference behaviour, not UI-only.
> Work top-down by slice (plan: `.agents/notes/plans/project-management.md`).
> Reference union: Jira (issues/workflows/boards/reports), Linear
> (speed/keyboard/cycles/triage), Asana (tasks/timeline/portfolios/goals),
> ClickUp (custom fields/views/docs), MS Project (scheduling/Gantt/EVM),
> Monday (boards/automations), Notion (docs/databases). Dockflow-native:
> server-side processing, whole API as MCP, ultracustomizable, no profile
> special cases, EN/CS/SK, anyone-app (no person/project hardcoding).

## 1. Workspaces, projects, portfolios
- [ ] Workspace create/rename/archive/delete, icon/colour, description
- [ ] Multiple workspaces per account, switcher, per-workspace settings
- [ ] Project create from blank/template/import, key prefix (e.g. ABC-123)
- [ ] Project types: software, business, marketing, ops, personal, custom
- [ ] Project status (on track/at risk/off track/on hold/done), health updates
- [ ] Project lead/owner, members, watchers, favourites, pinning
- [ ] Project overview page: description, milestones, members, links, status
- [ ] Project archive/restore/delete with retention + confirmation
- [ ] Project duplication (with/without tasks, assignees, dates shift)
- [ ] Folders/spaces grouping projects, nested hierarchy
- [ ] Portfolios: cross-project rollup, health, workload, timeline
- [ ] Programmes/initiatives grouping projects with objectives
- [ ] Goals/OKRs: objectives, key results, progress rollup from projects/tasks
- [ ] Project templates library, save-as-template, template variables
- [ ] Project permissions: private/shared/public, role per project
- [ ] Guest access scoped to project/task, expiry, revoke
- [ ] Cross-project dependencies and links
- [ ] Project budget/cost fields, currency, rollup
- [ ] Project custom fields and metadata schema per type

## 2. Tasks / issues core
- [ ] Task create quick-add (title only), full form, keyboard shortcut
- [ ] Issue types: task, bug, story, epic, subtask, milestone, custom types
- [ ] Unique human key per project, stable URL/deep link
- [ ] Title, rich description (Markdown/Tiptap), checklists in description
- [ ] Status from workflow, priority, severity, labels/tags, components
- [ ] Assignee (single/multi), reporter, watchers, collaborators
- [ ] Start date, due date, time-of-day, timezone-aware, recurring tasks
- [ ] Estimates: story points, hours, t-shirt, custom scale
- [ ] Time tracking: log work, timers, remaining estimate, timesheets
- [ ] Progress % (manual + derived from subtasks/checklists)
- [ ] Subtasks nested unlimited, convert task<->subtask, promote
- [ ] Checklists with assignee/due per item, templates
- [ ] Dependencies: blocks/blocked-by, relates, duplicates, clones, parent/child
- [ ] Dependency types FS/SS/FF/SF with lag/lead (MS Project)
- [ ] Attachments: upload, link, preview, version, drag-drop, paste image
- [ ] Comments: rich text, mentions, reactions, edit/delete, pin, resolve thread
- [ ] Activity/history log per task, field-level diffs, audit trail
- [ ] Custom fields: text, number, date, select, multi, user, checkbox, URL,
      currency, rating, formula, rollup, relation, file, location, progress
- [ ] Required fields per type/status, field validation, defaults
- [ ] Task templates, recurring templates, task duplication
- [ ] Bulk edit: status, assignee, labels, dates, delete, move project
- [ ] Multi-select in every view, shift-range, keyboard selection
- [ ] Archive/trash/restore, permanent delete, retention policy
- [ ] Task merge/dedupe, duplicate detection suggestions
- [ ] SLA fields: response/resolution targets, breach timers, escalation
- [ ] Approvals: request/approve/reject, multi-step, approver rules
- [ ] Forms intake: public/internal form creates task, field mapping
- [ ] Email-in: create/comment by email, per-project address
- [ ] Quick actions everywhere: assign to me, snooze, remind, follow
- [ ] Reminders/notifications per task, digest control
- [ ] Task relations to Dockflow artefacts: file, commit, PR, document,
      sheet, diagram, chat, calendar event, database row (typed links)
- [ ] Effort/capacity fields, billable flag, cost rate rollup

## 3. Workflows & statuses
- [ ] Custom statuses per project/type, categories todo/doing/done
- [ ] Workflow editor: states, transitions, guards, validators, post-functions
- [ ] Transition screens: required fields, comment, resolution
- [ ] Resolutions (done/won't fix/duplicate…), reopen flow
- [ ] WIP limits per status/column, violation warnings
- [ ] Board columns mapped to statuses, swimlanes by assignee/epic/priority
- [ ] Automation on transition (assign, notify, create subtask, webhook)
- [ ] SLA/workflow timers, time-in-status reporting
- [ ] Workflow schemes shared across projects, versioning, migration of tasks
- [ ] Triage inbox: unassigned/new queue, accept/decline/merge (Linear)
- [ ] Backlog state separate from board, ranking, refinement flags

## 4. Views
- [ ] Board/Kanban: drag-drop, columns, swimlanes, card fields config, WIP
- [ ] List/table: inline edit, grouping, sorting, column config, virtualised
- [ ] Backlog list: rank drag, epic grouping, sprint assignment
- [ ] Timeline/Gantt: bars, dependencies arrows, milestones, critical path,
      baseline, drag reschedule, zoom day-week-quarter-year, today line
- [ ] Calendar: month/week/day, drag reschedule, deadlines vs scheduled
- [ ] Roadmap: epics/initiatives over quarters, now/next/later
- [ ] Workload/capacity: per-person allocation, over-allocation heatmap
- [ ] Dashboard widgets: counts, charts, burndown, activity, custom query
- [ ] My work: assigned to me across projects, grouped by due/status
- [ ] Inbox/notifications view, unread, snooze, archive
- [ ] Saved views per user/project/shared, view permissions, default view
- [ ] Filters: field operators, AND/OR groups, saved filters, quick filters
- [ ] Sorting/grouping multi-level, collapsed groups persisted
- [ ] Search within view + global search (full-text, key lookup, operators)
- [ ] Mind-map / dependency graph view
- [ ] Docs/wiki view per project (pages linked to tasks)
- [ ] Form view, gallery/card view, map view (location fields)
- [ ] Print/export view to PDF/CSV/XLSX/JSON, scheduled exports
- [ ] Embed/share view link read-only with expiry/password
- [ ] View customisation through Dockflow theme/layout system, density

## 5. Agile: sprints, cycles, releases
- [ ] Sprints/cycles: create, dates, goal, start/complete, carry-over rules
- [ ] Sprint planning: capacity, velocity forecast, drag from backlog
- [ ] Burndown/burnup charts, scope change tracking
- [ ] Velocity chart, predictability, cycle-time/lead-time, throughput
- [ ] Cumulative flow diagram, control chart, ageing WIP
- [ ] Epics with progress rollup, epic roadmap, child issues
- [ ] Releases/versions: fix versions, release notes generation, changelog
- [ ] Milestones with dates, completion criteria, timeline markers
- [ ] Estimation poker / planning sessions, async voting
- [ ] Retrospectives: board, actions become tasks
- [ ] Standup helper: yesterday/today/blockers from activity
- [ ] Kanban metrics + Scrum board modes per project
- [ ] Release calendar, freeze windows, deployment markers (GitHub link)

## 6. Scheduling engine (MS Project depth)
- [ ] Auto-scheduling from dependencies, constraints (ASAP/ALAP/MSO/MFO…)
- [ ] Working calendars: project/resource/task calendars, holidays, shifts
- [ ] Critical path calculation, float/slack, critical highlighting
- [ ] Resource levelling, over-allocation resolution suggestions
- [ ] Baselines (multiple), variance vs baseline, earned value (PV/EV/AC,
      CPI/SPI), % complete methods
- [ ] Task types fixed units/duration/work, effort-driven scheduling
- [ ] Summary tasks rollup dates/cost/work, outline levels WBS codes
- [ ] Recurring tasks in schedule, hammock tasks, milestones zero-duration
- [ ] Schedule health checks: dangling logic, leads/lags, constraints audit
- [ ] What-if scenarios, schedule compare, Monte Carlo risk (later slice)
- [ ] Import/export MS Project XML, Primavera XER (later), CSV schedule

## 7. People, teams, capacity
- [ ] Teams, departments, org chart, team capacity/velocity
- [ ] Member roles: admin, manager, member, guest, viewer, custom roles
- [ ] Permissions matrix per project/field/action, permission schemes
- [ ] Availability: working hours, PTO/holidays, focus time, timezone
- [ ] Allocation % per project, capacity planning across portfolio
- [ ] Skills/tags on people, assignment suggestions by skill/load
- [ ] Delegation, out-of-office reassignment rules
- [ ] People directory, profile with assigned work and workload
- [ ] Invite by email/link, domain auto-join, SCIM/SSO later slice

## 8. Collaboration & communication
- [ ] @mentions users/teams, mention notifications, autocomplete
- [ ] Real-time presence: who viewing/editing, live updates (SSE/WS)
- [ ] Simultaneous edit conflict handling, optimistic UI + revision check
- [ ] Comments threads, internal vs external visibility
- [ ] Project discussions/announcements, status updates feed
- [ ] Chat integration: task thread in Dockflow Chat, share to chat
- [ ] Meeting notes linked to project/tasks, action items extraction
- [ ] Decision log per project
- [ ] Email notifications: instant/digest/off per type, reply-by-email
- [ ] Push/in-app notifications, notification centre, quiet hours
- [ ] Watchers auto-add on comment/assign/mention, unwatch
- [ ] Share task/project link with permission picker

## 9. Automations & integrations
- [ ] Rule builder: trigger/condition/action, no-code, templates
- [ ] Triggers: created, status, assignee, due approaching, field change,
      comment, schedule/cron, webhook-in
- [ ] Actions: assign, transition, comment, create task/subtask, notify,
      set field, move project, call webhook, run Dockflow command/MCP tool
- [ ] Automation audit log, dry-run, disable on error loop protection
- [ ] Webhooks out (signed), REST/tRPC API parity, API tokens scoped
- [ ] GitHub: link PR/commit/branch, auto-transition on merge, issue sync
- [ ] GitLab/Bitbucket later, branch naming with task key, smart commits
- [ ] Calendar sync Google/Apple/Outlook: due dates, time blocking
- [ ] Importers: Jira, Linear, Asana, ClickUp, Trello, Monday, Notion,
      MS Project, CSV/JSON — mapping preview + report
- [ ] Exporters same set + full workspace backup/restore
- [ ] Slack/Discord/Teams notifications later slice
- [ ] Zapier/Make-style generic webhook recipes documented
- [ ] MCP: every pm.* procedure auto-exposed, agent assignment, agent
      assignee type with run status linked to task (Dockflow-native)
- [ ] AI assist via MCP only: summarise, breakdown, estimate, triage
      suggestions — same API/permissions as humans, confirmation gates

## 10. Reporting & analytics
- [ ] Dashboards per project/portfolio/user, widget catalogue, sharing
- [ ] Charts: bar/line/pie/funnel, created-vs-resolved, status distribution
- [ ] Reports: burndown, velocity, cycle time, SLA, workload, overdue,
      completed per person/team, custom field aggregations
- [ ] Query language (JQL-like): fields, operators, functions, saved queries
- [ ] Scheduled report emails/exports, report subscriptions
- [ ] Portfolio health, risk register, RAID log (risks/assumptions/issues/deps)
- [ ] Budget vs actual, time/cost reports, billable hours export
- [ ] Goal progress reports, initiative status rollups
- [ ] Audit log export, admin analytics (active users, automation usage)

## 11. Docs, knowledge, files
- [ ] Project wiki/pages (Document panel reuse), page tree, task embeds
- [ ] Whiteboard/diagram embeds (Diagram panel), decision records
- [ ] File library per project, versioning, preview, search inside files
- [ ] Meeting/recording attachments, transcripts linked
- [ ] Templates for docs, status updates, retros, specs
- [ ] Knowledge search across tasks+docs+comments

## 12. Personal productivity
- [ ] My tasks, today/upcoming/anytime/someday (GTD), focus list
- [ ] Time blocking on calendar, pomodoro/focus timer linked to task
- [ ] Inbox capture quick-add global shortcut, omnibar create/search
- [ ] Keyboard-first: shortcuts for every action, command palette entries
- [ ] Saved searches, smart lists (overdue, unassigned, blocked, stale)
- [ ] Personal dashboard, daily digest, weekly review flow

## 13. Platform, quality, Dockflow integration
- [ ] Panel `ProjectsPanel`, sidebar section, titlebar toolbar contributions
- [ ] Context menus target-aware (task/project/column/person), customisable
- [ ] Settings registry entries, generated forms, per-profile layers
- [ ] Theme vars for board/status/priority colours, icon sizes tokenised
- [ ] i18n EN/CS/SK every string, pluralisation, date/number locale
- [ ] Accessibility: keyboard drag alternative, ARIA, focus ring, contrast
- [ ] Performance: virtualised lists/boards, server pagination, indexes,
      optimistic mutations, bundle budget, lazy panel chunk prefetch
- [ ] Persistence Postgres per account + localStorage UI state, offline
      queue with conflict retry (reuse save-queue), revision numbers
- [ ] Permissions enforced server-side every procedure, RLS-ready scoping
- [ ] Soft delete/trash, audit log, backup/restore, data export GDPR
- [ ] Seed/demo project optional, empty states, onboarding tour
- [ ] Unit/smoke/e2e: scheduling engine, workflow guards, permissions,
      import mapping, board drag, query language; headless verification
- [ ] Docs: user guide, API/MCP reference, whats-new, PLAN row updates
