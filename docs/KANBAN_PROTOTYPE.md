# Throwaway Kanban design study

**Question:** Which board best supports personal tasks across Architecture, People Management and Development?

Five structurally different variants on the existing Tasks view. The app sidebar, header, auth and data loading remain in place. The board copies task records into memory; its interactions never call a store mutation.

## Run

After the standard `npm ci` setup:

```sh
npm run prototype:kanban
```

Open <http://127.0.0.1:5189/?demo=kanban&prototype=kanban&variant=A#tasks>.

The preview uses synthetic tasks and context records. To explore records from your connected workspace, omit `demo=kanban` and connect normally. The board still only changes an in-memory copy. Leaving the Tasks view resets the board on return. Reloading resets it too.

## Variants

| Key | Design | Question |
| --- | --- | --- |
| A | Classic flow | Is a familiar five-column board the clearest overview? |
| B | Role lanes | Do role × status swimlanes make workload balance easier? |
| C | Focus desk | Does a selected focus task above the remaining board help choose the next action? |
| D | Compact matrix | Is one task per row with clickable status cells easier to scan? |
| E | Follow-up radar | Should a follow-up rail lead, with status-grouped task strips alongside? |

Use the floating bottom switcher or Left/Right arrows. The `variant` search parameter persists across reloads; edits do not. Arrow keys keep their normal behavior in editors and selection controls.

Try searching, role/team filters, starring, adding a task, card details, status cells (D), and drag/drop (A/B/C/E). On touch or keyboard, use card details or matrix cells to change status. In B, a multi-role task appears in every matching role lane; dropping changes status only. In C, focused open tasks appear above the remaining board, and Done tasks stay below even if still starred. All variants keep follow-ups and actual deadlines separate.

“Inspect prototype state” renders the full in-memory task records, visible IDs, filters, date and current variant. It updates after every interaction. Reset restores the latest records supplied by the app. No task content is written to URLs, storage or logs by the prototype.

## Capture / verdict

- Primary source branch: `a-alexander-vonrenteln_ADVNTST/prototype-kanban-five` in Alex-Tasks-App.
- Entry point: `app/components/kanban-prototype.tsx`.
- Shared switcher: `app/components/prototype-switcher.tsx`.
- Synthetic density fixtures: `app/components/kanban-prototype-fixtures.ts`.
- Verdict: **pending owner review**. No design has been selected for production.
- No implementation issue was supplied; this document is the context pointer for the study.

The components and fixtures are dynamically imported behind `import.meta.env.DEV`; production excludes them. Layout rules are scoped in `app/styles.css` and exist only on this throwaway branch. Once a design wins, record the verdict and branch on the implementation issue, implement the validated design properly, and leave this study off main.

## Verification — 2026-12-11

- `npm test`: 89 existing tests passed across 10 files. No prototype-specific test suite added.
- `npm run build`: TypeScript and production build passed. Prototype component/fixture strings are absent from production JavaScript.
- Orca browser: visually reviewed all five desktop layouts at 1440 × 1000 and the mobile layout at 390 × 844. All five variants stay within the mobile document width; wide boards scroll inside their own region.
- Checked URL switching, keyboard cycling, search, typing-arrow isolation, keyboard status-cell activation, card details, starring, synthetic drag/drop, adding a preview task, and reset. No browser console errors observed.
- State changes survive variant switches; the source snapshot remains separate. Ready for owner comparison, with no winning design assumed.
