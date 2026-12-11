# Throwaway prototype: Jira keys on the overview

Question: Where should linked Jira keys appear so a task can be recognized without opening its detail view?

Run `npm ci`, then `npm run prototype:jira`. Open http://127.0.0.1:5187/?demo&variant=A.
The existing Today, Tasks, Inbox and Notes lists host three variants:

- **A — Inline keys:** key badges lead the title; clicking opens personal task details.
- **B — Key column:** a separate, aligned identifier column; links open Jira.
- **C — Jira footer:** task information above a distinct strip of Jira links.

Use the floating arrows or Left/Right keys. The URL's `variant` parameter is reload-stable.
The state disclosure shows linked keys, personal status, focus and review markers.
Fixtures cover multiple keys, no key, a pending sync, a source update, a note and a closed task.
All data is synthetic, all edits stay in the existing in-memory demo store. Example Jira URLs use `.test`.
The prototype requires development mode plus both `demo` and `variant` parameters.

## Decision

Pending owner review. Initial recommendation: A keeps the overview compact and makes the
identifier visible where the eye already reads the title. B prioritizes ticket scanning;
C prioritizes direct source navigation and clearer separation of task and source.

Primary source: branch `a-alexander-vonrenteln_ADVNTST/prototype-jira-overview`.
No implementation issue was supplied. Keep this branch as the experiment; promote only
the chosen design after review and remove the switcher/other variants from the implementation.

## Verification

- Existing suite: 64 tests passed; no prototype-specific tests added.
- TypeScript and production build pass; prototype JavaScript and demo data are excluded from production.
- Orca browser: inspected all three layouts on desktop, A and C at 390px mobile width.
- Variant buttons and keyboard cycling work; arrow keys in Search do not switch variants.
- Searching by a linked key finds its task; clicking its title still opens the detail view.
- Owner's preferred placement is still pending.
