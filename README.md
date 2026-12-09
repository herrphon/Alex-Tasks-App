# Alex Tasks App

A personal task cockpit, hosted as a static React application. Private tasks, notes and wiki pages live in a **separate private GitHub repository**. This repository contains application code only.

The interface uses **shadcn/ui (Radix)** with **Tailwind CSS v4**, React 19, TypeScript and Vite. Component source lives in `app/components/ui`; `components.json` configures the shadcn CLI. Theme tokens live in `app/theme.css`, and application layout/Markdown styles in `app/styles.css`.

## Use it

Open <https://blog.phon.name/Alex-Tasks-App/> (the hosting account's Pages domain). Enter your private data repository (`owner/repository`), branch (`main`), and a fine-grained GitHub personal access token with **Contents: read and write** for that repository only. Use the GitHub identity that can access the data; it need not be the account hosting the application. An organization may require token approval.

`Remember on this device` uses localStorage. Otherwise the connection lasts for the current tab session. `Disconnect` removes the stored connection and clears loaded content from the app. Tokens are sent only to `api.github.com`. Never commit a token or place one in a Pages build or URL. Project Pages paths on the same hostname share a browser origin; use a dedicated hostname if you host other applications there.

On iPhone, open in Safari and use **Share → Add to Home Screen**. This is an online application, not an offline-synchronized store. Unsaved editor drafts survive reopening the editor in the same tab session; confirmed saves live in GitHub.

## First version

- `Today`: Focus, Follow-ups, Due Soon, Inbox.
- `Tasks`, `Notes`, `People`, `Teams`, `Topics`, and deliberate import review.
- `People`: searchable, collapsible team directory with person context, topics, conversation notes, and linked open tasks. Add a note directly to a person or edit their context through the document editor. An optional Email field enables Gravatar photos with initials as a fallback; image requests send only the normalized email's SHA-256 hash to Gravatar, without a referrer.
- Task statuses: Inbox, Open, In Progress, Waiting, Done.
- Separate follow-up dates and deadlines, roles and context links.
- Markdown notes and wiki, safe preview, direct GitHub editing, stale-write detection.
- Agent briefs and a shared human/agent file contract.
- Note ↔ task conversion in one Git commit, preserving record IDs and linked context; explicit Jira-sync notices on notes.
- No application backend, analytics, remote fonts, or public data snapshot.

Read-only Jira Data Center synchronization is available through a workflow in the private data repository. It tracks explicit Jira browse links on open personal tasks, shows recent comments and source changes, and leaves personal statuses and follow-ups untouched. See [Jira setup](docs/JIRA_SYNC.md). Recurring tasks and GitHub-issue synchronization remain the next increment.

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
npm run import-issues -- owner/repository /path/to/private-data-repo
npm run sync:jira -- /path/to/private-data-repo --dry-run
```

The importer uses the authenticated `gh` CLI (`GH_TOKEN` may select the data identity). It preserves descriptions, labels, assignees and parent/sub-issue links as candidates. It never updates source issues, never overwrites existing candidates, and refuses destinations inside this public code repository.

## Data contract

See [docs/DATA_MODEL.md](docs/DATA_MODEL.md). Records are Markdown with YAML frontmatter in `data/tasks`, `data/notes`, `data/imports`, and `data/wiki/{people,teams,topics}`. Use stable IDs and retain unknown metadata. Agents should fetch before editing and use non-force Git pushes. The browser uses GitHub's blob SHA as an optimistic lock.

## Deployment

Enable GitHub Pages with **GitHub Actions** as its source. `.github/workflows/pages.yml` tests, builds, and deploys only `dist/`. Vite uses relative URLs, so the application works under a project Pages path or a dedicated custom domain. The build never reads a private data repository or requires a data token. Credentials and domain records are loaded only at runtime.

GitHub Actions schedules can later maintain private derived files or perform ticket sync. They are asynchronous and are not the path for interactive saves.
