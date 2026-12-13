# Agent assignments

Personal tasks remain authoritative Markdown records. A GitHub issue represents a separately scoped assignment, with its own execution attempts and acceptance. Assignment activity never completes the personal task or changes its follow-up, deadline, focus, or responsibility.

## Use

1. Save the personal task and reconcile any stale draft.
2. In **Agent assignments**, choose **Create assignment**. Edit the title and brief to specify one outcome, deliverables, acceptance checks, target repository/environment, constraints and relevant context.
3. **Create issue and link** saves a request journal on the task, creates an issue in the connected private data repository, then saves its issue reference. It does not assign or start an agent.
4. Open the issue and explicitly dispatch through GitHub Copilot, or open an issue-linked workspace in Orca. Select the execution target there. Repository instructions supply context; tools and access must be available in the selected executor.
5. Have the executor append the reports described below. The task detail shows the latest report and its author, timestamp and result link. **Today → Assignment review** surfaces ready, blocked and failed reports, incomplete creation and retrieval failures.
6. Review and accept in GitHub: close the assignment as completed or merge a PR that closes it. Reopening, retries and closure remain GitHub operations. Refresh assignments to read the current state. Decide the personal task's next action separately.

**Link existing issue** connects an existing GitHub issue without editing it. The token needs access to that repository. Copy the result convention to its executor when using an issue that did not receive the generated brief. Linked issues can be in another repository; new issues are created only in the private data repository. Pull requests are deliverables linked from issues, not assignment records themselves.

**Work mode** is optional: Human-led, Collaborative or Delegable. This describes suitability, not execution state, assignment, or responsibility. The existing **Copy Agent Brief** workflow remains available for direct repository work.

## Permissions and persistence

The browser token needs **Contents: read and write** on the private data repository, plus **Issues: read and write** for creating assignments. Reading existing issues in other repositories requires Issues read access there. The app checks repository visibility and whether Issues is enabled before creating an issue. API errors explain unavailable access without discarding personal records.

All API requests go directly to `api.github.com` at runtime. No issue data, private brief or token enters the application build. Assignment brief drafts and small creation receipts use sessionStorage, scoped by repository, branch and parent ID. Issue snapshots are memory-only, discarded on disconnect, and read on workspace load, link changes and explicit refresh. Failed refreshes retain the last good result with its read timestamp and a visible stale/error indication. Reads never acknowledge, close, or mutate an assignment or personal task.

An ordinary Git clone contains personal records and assignment references, not the full issue discussions and artifacts. Those require a separate issue export for a complete backup.

## Metadata

```yaml
work_mode: Collaborative
assignments:
  - request_id: f08700c9-85ea-4f36-96ac-219f468a9889
    repository: example/private-context
    requested_at: 2026-12-01T10:00:00.000Z
    phase: linked
    issue_number: 42
```

`request_id` is a UUID and is unique within a task. `repository` plus `issue_number` identifies a GitHub issue and must also be unique within that task. `requested_at` is a UTC timestamp. `phase` is the state of **creation/linking**, not the issue or execution state:

- `prepared`: request persisted; no POST has been attempted. The editable brief can be resumed from this tab, or prepared again before submission.
- `submitted`: the SHA-guarded submission claim was saved; the POST outcome or final link save may be unresolved. Never automatically repeat the POST.
- `linked`: `issue_number` is present. Fetch issue state and results from GitHub.

Only linked entries have `issue_number`. Both fields are optional on old records; loading does not add them. Conversion to a note preserves metadata but deactivates assignment task views until converted back. Unknown top-level and assignment-entry metadata is preserved. Historical `source` provenance is unchanged.

The generated issue starts with a recovery marker:

```text
<!-- alex-tasks-assignment:v1 {"request":"f08700c9-85ea-4f36-96ac-219f468a9889","parent":"task-example"} -->
```

The brief separately records the parent repository, stable ID, path, branch and observed blob SHA. Do not remove the recovery marker. Renaming the personal task does not change identity. Editing the parent does not rewrite an active issue or communicate new instructions to a running agent.

## Result reports

Append a comment whose **first non-whitespace content** is a marker followed by a nonempty Markdown report. Do not enclose the marker in a code fence. For example:

```text
<!-- alex-tasks-result:v1 {"attempt":"run-123","outcome":"ready_for_review"} -->
## Result
The requested guide is ready for review.
## Deliverables
Link the PR, file, draft or other artifact here.
## Verification
Describe checks actually performed.
## Open questions
List remaining decisions, or None.
```

Use a distinct attempt ID for each run. Append a `running` report when starting, then a `ready_for_review`, `blocked`, or `failed` report for that attempt. The latest appended valid report wins; editing an older comment does not reorder attempts. A retry's new `running` report supersedes the old ready/failed report. Ordinary comments, quoted templates and stopped agents do not establish execution state.

The UI displays the **latest reported outcome**, not a guarantee about an executor's current process. If a runner stops before posting a result, its last report may still say Running. Inspect the linked executor/PR when that happens. Reports can be posted by the executor or deliberately by the owner; their author is shown.

GitHub closure takes precedence over reported execution state. Completed, not planned, and unknown closure reasons are shown distinctly. Agents leave issues open for owner acceptance; merging a PR with closing keywords can close one. Missing report metadata remains unknown. Reading a result does not accept it.

For linked assignments, configure repository agent instructions to report on the assignment issue rather than requiring an independently maintained Markdown result copy. The generated brief includes the convention. Direct Markdown-only work can keep its existing reporting instructions.

## Recovery and concurrent writes

Issue creation and saving a Markdown task are separate operations. There is no cross-system transaction or GitHub issue-creation idempotency key.

The implementation first saves `prepared`, then saves `submitted` using the previous task SHA before sending the POST. This lets only one concurrent tab/device claim that request. A returned issue identity is retained before the final `linked` save. A definitive HTTP rejection returns the request to prepared when that save succeeds; an ambiguous network/server failure keeps it submitted.

**Recover issue link** reads the issue collection (including closed issues and all inspected pages), matches the request/parent marker and saves only the link against the task version being reviewed. It does not use eventually indexed search or retry creation. Multiple matches, incomplete pagination or inaccessible content are errors, not a successful link. **Link existing issue** can resolve a pending request using its known URL if its marker matches.

If the parent changed, use the normal refresh/compare workflow before retrying. Never replace its body using an unreviewed newer SHA. If no matching issue is visible, the outcome remains unknown and the UI blocks another creation on that task until it is resolved. An interruption after saving submitted but before sending POST is also ambiguous: inspect GitHub and ensure the original operation has stopped before manually removing a conclusively unused request from Markdown. Keep any known issue and original request identity when reconciling. This conservative recovery deliberately avoids claiming exactly-once delivery.

## Verification

Automated tests cover schema preservation, multiple links, request fencing, ambiguous responses, failed parent saves, permission failures, paginated recovery/results, retries, and read-only review/stale-state behavior. The synthetic development preview supplies an assignment ready for review and supports in-memory issue creation/linking. Production code never imports those fixtures.

A live executor pilot still needs an owner-chosen assignment and explicit dispatch. Native Copilot cloud conversation transfer into Orca, automatic executor telemetry, topic-field synchronization and dashboard-controlled agent launching are separate capabilities from this issue-based round trip.
