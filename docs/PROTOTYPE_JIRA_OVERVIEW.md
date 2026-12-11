# Throwaway prototype: Jira keys on the overview

Question: Where should linked Jira keys appear so a task can be recognized without opening its detail view?

Run `npm ci`, then `npm run prototype:jira`. Open http://127.0.0.1:5187/?demo&variant=A.
The existing Today, Tasks, Inbox and Notes lists host five round-two variants:

- **A — Trailing badges:** the subject comes first, followed by compact key badges; clicking opens personal task details.
- **B — Second column:** the subject comes first, then a dedicated aligned Jira column, then status. On mobile, keys move below the subject.
- **C — Quiet subtitle:** understated Jira links share the secondary line with the next action.
- **D — Grey keys · status first (refined):** subject and status on top; next action and right-aligned grey keys below. Keys use C's quiet typography and remain grey on hover.
- **E — Linked issue tree:** a small indented issue list branches from the subject and next action.

Use the floating arrows or Left/Right keys. The URL's `variant` parameter is reload-stable.
The state disclosure shows linked keys, personal status, focus and review markers.
Fixtures cover multiple keys, no key, a pending sync, a source update, a note and a closed task.
All data is synthetic, all edits stay in the existing in-memory demo store. Example Jira URLs use `.test`.
The prototype requires development mode plus both `demo` and `variant` parameters.

## Decision

Round-one feedback: owner likes A and B, with the subject before the keys in both.
The separate footer in C felt off. Round two improves A and B and replaces C with three
new structures (C–E). Preferred final design is pending owner review.

Latest feedback combines C's grey keys with D's right-aligned placement, moving status
to the top. Variant D now previews this combination, with status above keys on mobile too.

Round one is preserved in commit `8d05e20`, round two in `048baab`.
The current branch contains the refined D for review.

Refined D verification: 64 tests pass and production build passes. Desktop and 390px
mobile preview inspected; linked keys stay muted grey, status appears above keys,
and neither layout has horizontal page overflow.

Primary source: branch `a-alexander-vonrenteln_ADVNTST/prototype-jira-overview`.
No implementation issue was supplied. Keep this branch as the experiment; promote only
the chosen design after review and remove the switcher/other variants from the implementation.

## Round-one verification

- Existing suite: 64 tests passed; no prototype-specific tests added.
- TypeScript and production build pass; prototype JavaScript and demo data are excluded from production.
- Orca browser: inspected all three layouts on desktop, A and C at 390px mobile width.
- Variant buttons and keyboard cycling work; arrow keys in Search do not switch variants.
- Searching by a linked key finds its task; clicking its title still opens the detail view.
- Owner's preferred placement is still pending.

## Round-two verification

- Existing suite: 64 tests pass; TypeScript and production build pass.
- Inspected all five variants in Orca on desktop and at 390px mobile width; no horizontal page overflow.
- Confirmed subject precedes keys in A and B; B uses fixed desktop columns and moves links below the subject on mobile.
- Switcher cycles through A–E and wraps from E to A while preserving in-memory state.
- Final design choice is pending owner review.
