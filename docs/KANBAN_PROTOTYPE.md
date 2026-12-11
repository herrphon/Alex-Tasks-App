# Throwaway Kanban design study

**Question:** Which board best supports personal tasks across Architecture, People Management and Development?

The owner's preferred **B (Swimlanes)** and **D (Compact matrix)** now share one Kanban page with a native view toggle at the top. Kanban is its own menu entry directly below Inbox, at `#kanban`; Tasks remains the task list. Both views share grouping, filters and in-memory task edits. The board copies task records into memory; its interactions never call a store mutation.

## Run

After the standard `npm ci` setup:

```sh
npm run prototype:kanban
```

Open the [Kanban page](http://127.0.0.1:5189/?demo=kanban&prototype=kanban&layout=swimlanes&group=roles#kanban), then choose **Swimlanes** or **Compact matrix** at the top.

The preview uses synthetic tasks and context records, including multi-role, multi-team, multi-person and multi-topic examples. To explore records from your connected workspace, omit `demo=kanban` and connect normally. The board still only changes an in-memory copy. Leaving Kanban resets its task edits on return. Reloading resets edits too.

## Variants

| Key | Design | Question |
| --- | --- | --- |
| B | Swimlanes | Do selectable context × status swimlanes make workload balance easier? |
| D | Compact matrix | Are grouped task rows with clickable status cells easier to scan? |

Use the **Swimlanes / Compact matrix** tabs above the filters. The page title stays Kanban. The floating prototype switcher is replaced by this native control. Left/Right arrows switch views when the tabs have focus; they keep their normal behavior elsewhere. The `layout=swimlanes|matrix` and `group` search parameters persist across reloads; task edits do not. Existing `variant=B|D` links still work, and switching views updates them to the new `layout` parameter. Earlier A/C/E experiments remain in the study source/history. Unknown layouts fall back to Swimlanes.

Try searching, role/team filters, starring, adding a task, card details, status cells (D), and drag/drop (B). On touch or keyboard, use card details or matrix cells to change status. Both layouts keep follow-ups and actual deadlines separate.

**Group by:** Role (default), Team, Person, Topic, Responsibility, or No grouping. URL keys are `roles`, `teams`, `people`, `topics`, `responsibility`, and `none`. Grouping is shared across variant switches and applies after filtering. Empty groups are hidden; tasks without a value appear under “No role”, “No team”, etc. Context groups use the task's explicit metadata links. Multi-value tasks appear in each matching group; overview and status-header totals count unique tasks. Both layouts have collapsible groups. Dragging changes personal status only, even when dropped in another lane. No grouping gives B a single all-tasks lane and D its original flat matrix.

“Inspect prototype state” renders the full in-memory task records, visible IDs, filters, grouping, group membership, date and current variant. It updates after every interaction. Reset restores the latest records supplied by the app. No task content is written to URLs, storage or logs by the prototype.

## Capture / verdict

- Primary source branch: `a-alexander-vonrenteln_ADVNTST/prototype-kanban-five` in Alex-Tasks-App.
- Entry point: `app/components/kanban-prototype.tsx`.
- Current view control: the existing shadcn/Radix Tabs primitive. Historical study switcher: `app/components/prototype-switcher.tsx`.
- Synthetic density fixtures: `app/components/kanban-prototype-fixtures.ts`.
- Owner decision: **keep both layouts together on one page with a view switcher**. The combined Kanban page implements that decision along with selectable grouping and its own menu entry below Inbox. This remains a development preview pending production implementation.
- No implementation issue was supplied; this document is the context pointer for the study.

The components and fixtures are dynamically imported behind `import.meta.env.DEV`; production excludes them. Layout rules are scoped in `app/styles.css` and exist only on this throwaway branch. Once a design wins, record the verdict and branch on the implementation issue, implement the validated design properly, and leave this study off main.

## Initial study verification — 2026-12-11

- `npm test`: 89 existing tests passed across 10 files. No prototype-specific test suite added.
- `npm run build`: TypeScript and production build passed. Prototype component/fixture strings are absent from production JavaScript.
- Orca browser: visually reviewed all five desktop layouts at 1440 × 1000 and the mobile layout at 390 × 844. All five variants stay within the mobile document width; wide boards scroll inside their own region.
- Checked URL switching, keyboard cycling, search, typing-arrow isolation, keyboard status-cell activation, card details, starring, synthetic drag/drop, adding a preview task, and reset. No browser console errors observed.
- State changes survive variant switches; the source snapshot remains separate. Ready for owner comparison, with no winning design assumed.

## Round two verification — 2026-12-11

- `npm test`: 89 existing tests passed across 10 files.
- `npm run build`: TypeScript and production build passed.
- Orca browser: checked all 12 layout/grouping combinations against the rendered state. All 17 unique synthetic tasks remained represented, including unassigned groups and repeated appearances for multi-value metadata.
- Exercised the grouping dropdown, B/D switching, matrix status changes and Tasks ↔ Kanban navigation. Confirmed Kanban follows Inbox and Tasks renders the regular list.
- Visually reviewed both desktop layouts and mobile swimlanes. At 390 × 844, both layouts keep document width at 390px and scroll their boards internally. No browser console errors observed.
- Fetched current `origin/main`; its new quick-connection editor change is independent of this iteration's files. The study remains on its original throwaway branch.

## Unified page verification — 2026-12-11

- `npm test`: 89 tests passed. `npm run build`: TypeScript and production build passed.
- Orca browser: verified native tab clicks and keyboard arrow switching. Search, grouping and an edited task's focus state survived a view switch. The page retains its Kanban heading and the floating prototype switcher is absent.
