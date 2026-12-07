# Jira Data Center sync

The browser reads GitHub only. A scheduled workflow in the **private data repository** calls Jira's REST API v2 using a bearer PAT and writes a derived snapshot. Jira is never modified.

## Configuration

Create `config/jira.json` in the private data repository:

```json
{
  "schema": 1,
  "base_url": "https://jira.example.test/jira",
  "enabled": true,
  "comment_limit": 5
}
```

Use the actual HTTPS base URL, including a context path when applicable. No username, password, query, or fragment belongs in the URL.

Add **JIRA_API_TOKEN** as an Actions secret in the private repository. A Jira Data Center personal access token is sent as `Authorization: Bearer …`. The token needs permission to read the selected issues and their comments. It is not a Jira Cloud API token. Keep the token out of the public app repository, browser, config files and logs.

## Selection

Put full `https://jira.example.test/jira/browse/PROJECT-123` URLs in a task's `links` field, using the dashboard's Links input or Git.

- Only `task` records and `candidate` records with `disposition: Active` are eligible.
- Done tasks, notes, pending/reference/ignored imports, prose mentions and links to other hosts/context paths are excluded.
- Notes containing Jira browse links show a **Jira not synced** badge and an editor notice. Use **Convert to task** on a saved note to move that record into task tracking; its status must be outside Done. **Convert to note** removes it from Jira selection on the next sync, while preserving the record's content and identity.
- Repeated links and multiple tasks referencing the same issue produce one Jira request sequence.
- Saving a new or changed task triggers the configured workflow; a scheduled run catches subsequent Jira changes.
- Removing the last eligible link removes that issue from the next snapshot. Git history still contains prior snapshots.

## Snapshot and review

`data/integrations/jira.json` stores source summary, status/category, assignee, reporter, update timestamp, comment count and the most recent comments. Comment bodies are kept as plain Jira wiki text; raw HTML is never rendered. Long comments are shortened with an explicit indicator. The dashboard shows exactly how many comments were loaded.

Each issue has `last_attempt_at`, `last_success_at`, a content `version`, and an optional sanitized error. Failures retain the last good data and label it accordingly. Changing the configured Jira instance discards incompatible source snapshots.

The browser highlights unreviewed versions in task rows, Today → Jira Updates and the task editor. **Mark updates reviewed** sets `jira_seen[issueKey]` when the personal task is saved. It does not complete the task, change next_action or clear a follow-up. Repeated unchanged syncs keep the same version and do not create fresh review alerts.

## Workflow

Install `.github/workflows/jira-sync.yml` in the private repository. The repository must be eligible to run the selected GitHub-hosted runner, or have an authorized self-hosted runner. If Enterprise policy disables hosted runners, pause the workflow until an execution location has been selected; a token alone will not fix that restriction.

The configured workflow:

1. Checks out private data and this public sync tool at a pinned commit.
2. Installs the tool's locked dependencies with no Jira secret available to installation.
3. Runs `npm run sync:jira -- /path/to/private-data-repo` with the Jira secret available only to that step.
4. Commits only `data/integrations/jira.json`, with an ordinary non-force push. Concurrent personal edits are rebased; conflicting derived edits fail rather than being overwritten.

Use a 30-minute off-the-hour schedule, `workflow_dispatch`, and pushes affecting tasks/imports/config. Actions timing is approximate. **Run / inspect sync** in the dashboard opens the private workflow page; use Run workflow there, then Refresh in the dashboard when it finishes. The browser token needs only Contents permissions.

Pin changes to the public sync tool by updating the checkout `ref` in the private workflow. The public Pages workflow never receives Jira credentials or snapshots.

## Local execution

The script reads `JIRA_API_TOKEN` from the environment; use your normal secret manager/environment setup rather than putting a token in shell history.

```sh
npm run sync:jira -- /path/to/private-data-repo --dry-run
npm run sync:jira -- /path/to/private-data-repo
```

Dry-run fetches Jira but writes nothing. Normal mode atomically replaces the derived snapshot only. Neither mode commits or pushes. Missing credentials produce a visible `not_configured` state. Partial failures save last-good source context and return a failing exit code so the workflow can record the snapshot and report the failure.
