# Alex Tasks App

A personal task cockpit, hosted as a static React application. Private tasks, notes and wiki pages live in a **separate private GitHub repository**. This repository contains application code only.

The interface uses **shadcn/ui (Radix)** with **Tailwind CSS v4**, React 19, TypeScript and Vite. Component source lives in `app/components/ui`; `components.json` configures the shadcn CLI. Theme tokens live in `app/theme.css`, and application layout/Markdown styles in `app/styles.css`.

## Use it

Open <https://blog.phon.name/Alex-Tasks-App/> (the hosting account's Pages domain). Enter your private data repository (`owner/repository`), branch (`main`), and a fine-grained GitHub personal access token with **Contents: read and write** for that repository only. Use the GitHub identity that can access the data; it need not be the account hosting the application. An organization may require token approval.

For [agent assignments](docs/AGENT_ASSIGNMENTS.md), also grant **Issues: read and write** on the data repository. Reading existing assignments in another repository requires access to its issues.

`Remember on this device` uses localStorage. Otherwise the connection lasts for the current tab session. `Disconnect` removes the stored connection and clears loaded content from the app. Tokens are sent only to `api.github.com`. Never commit a token or place one in a Pages build or URL. Project Pages paths on the same hostname share a browser origin; use a dedicated hostname if you host other applications there.

On iPhone, open in Safari and use **Share → Add to Home Screen**. This is an online application, not an offline-synchronized store. Unsaved editor drafts survive reopening the editor in the same tab session; confirmed saves live in GitHub.

### Reopen or copy your current location

The address bar follows navigation automatically. Bookmark or copy its URL to reopen a section, selected person, or saved record, including status/role/team filters and the record's return context. For example, `#tasks?status=Waiting` opens waiting tasks. Links use fragments so refreshing under the GitHub Pages project path works without server routing.

Browser Back/Forward traverses sections, people and records; filter changes update the current history entry. Saving, Escape and **Back to workspace** return directly to the originating section and filters. A record-only link (`#?record=<opaque-reference>`) uses its current kind's natural section. Missing destinations show an explanation; unknown sections fall back to Today. A selected person stays visible even outside the roster filters.

In another browser, connect to the same repository and branch first; the requested location waits through connection and loading. Links use the browser's configured workspace, do not switch repositories, and grant no access. Record and team references are deterministic SHA-256 digests of stable IDs (including legacy readable IDs), not titles or file paths. They are opaque references, not an authorization or encryption mechanism.

Free-text search, unsaved captures/edits, scroll positions and temporary UI state are not included. Existing drafts remain local to the tab session. The bare app URL starts at Today; it does not remember the last location from a separate launch.

## First version

- `Today`: each task appears once, in priority order: Focus → Follow-ups → Due Soon → Jira Updates → Inbox. Its dates and unread Jira badge stay on the winning card. Section counts reflect assigned items; overview totals include all qualifying tasks. Empty Follow-ups, Due Soon and Jira Updates sections are hidden. Inbox previews up to five remaining items; Recently closed lists the latest completed tasks.
- `Tasks`, `Notes`, `People`, `Teams`, `Topics`, and `Roles`.
- `Kanban`: [Swimlanes and Compact matrix](docs/KANBAN.md) on one page, directly below Inbox. Group by role, team, person, topic or responsibility; drag cards or select matrix cells to save personal status changes.
- `Topics`: a [Library view](docs/TOPICS_LIBRARY.md) with persistent pins, searchable description cards, role/team filters, and focused Overview / Tasks / Notes pages. Create linked work or edit context without losing your place.
- `People`: searchable, collapsible team directory with person context, topics, conversation notes, and linked open tasks. Add a note directly to a person or edit their context through the document editor. An optional Email field enables Gravatar photos with initials as a fallback; image requests send only the normalized email's SHA-256 hash to Gravatar, without a referrer.
- Task statuses: Inbox, Open, In Progress, Waiting, Done.
- Note statuses: Draft, Filed, Archived. Drafts appear in Inbox; File note saves reviewed reference material. Archives remain searchable and linked, with their own Notes filter. Task and note statuses survive conversion independently.
- Separate follow-up dates and deadlines, roles and context links.
- Optional personal priority (Low / Medium / High / Critical) and effort size (S / M / L / XL), edited through compact task-property pickers. Tasks and Kanban support independent highest-priority-first sorting.
- Markdown notes and wiki, safe preview, direct GitHub editing, stale-write detection.
- [Preview-first task and note details](docs/DETAIL_VIEW.md): compact status/responsibility controls, grouped connections, and expanded source tickets below the document.
- Agent briefs and a shared human/agent file contract.
- [Linked agent assignments](docs/AGENT_ASSIGNMENTS.md): editable issue briefs, explicit native Copilot/Orca dispatch, interrupted-creation recovery, and result review on Today and the parent task. Accept assignments in GitHub; personal completion remains independent.
- Note ↔ task conversion in one Git commit, preserving record IDs and linked context; explicit Jira-sync notices on notes.
- No application backend, analytics, remote fonts, or public data snapshot.

Read-only Jira Data Center synchronization is available through a workflow in the private data repository. It tracks explicit Jira browse links on open personal tasks, shows recent comments and source changes, and leaves personal statuses and follow-ups untouched. See [Jira setup](docs/JIRA_SYNC.md). Recurring tasks remain the next increment.

Overview task rows show the subject and personal status on top, with the next action and muted grey Jira keys below. Keys open the original linked ticket in a new tab and remain visible before synchronization, on notes, and on closed tasks. With Jira configured, only links to that instance are shown. On narrow screens, status stays above the keys.

## Development

Requires Node 22+.

```sh
npm ci
npm run dev
npm test
npm run build
```

Visit `http://127.0.0.1:5173/?demo=1` for an in-memory synthetic workspace. Demo code is excluded from production. Tests cover data preservation, calendar semantics and concurrent GitHub writes.

```sh
npm run validate-data -- /path/to/private-data-repo
npm run sync:jira -- /path/to/private-data-repo --dry-run
```

## Data contract

See [docs/DATA_MODEL.md](docs/DATA_MODEL.md). Records are Markdown with YAML frontmatter in `data/tasks`, `data/notes`, and `data/wiki/{people,teams,topics,roles}`. Use stable IDs and retain unknown metadata. Agents should fetch before editing and use non-force Git pushes. The browser uses GitHub's blob SHA as an optimistic lock.

## Deployment

Enable GitHub Pages with **GitHub Actions** as its source. `.github/workflows/pages.yml` tests, builds, and deploys only `dist/`. Vite uses relative URLs, so the application works under a project Pages path or a dedicated custom domain. The build never reads a private data repository or requires a data token. Credentials and domain records are loaded only at runtime.

GitHub Actions schedules can later maintain private derived files or perform ticket sync. They are asynchronous and are not the path for interactive saves.
