# Throwaway: adding connections

Question: which placement and interaction makes it easiest to add a source link or a task, note, person, team, or topic connection from task details?

Run `npm run prototype:connections` and open http://127.0.0.1:5187/?prototype=connections&variant=A.

The existing workspace shell and task detail component host five development-only variants. Use the floating arrows, or keyboard left/right outside editing controls. URL keys A–E survive reloads. Each variant keeps separate in-memory changes while switching; refreshing resets them. Synthetic fixtures only, no GitHub connection or domain writes. Expand **Inspect prototype state** for the complete current record and available records.

| Variant | Direction | Try |
| --- | --- | --- |
| A | Inline composer | Add next to People; search inline and connect a result. |
| B | Quick popover | Use the round plus beside Notes; connect without moving the page. |
| C | Connection drawer | Add Tasks, select several existing records, then Connect selected. |
| D | Connection hub | Choose a category tile; add across categories in one dialog. |
| E | Browse & drop | Add People, drag a library record into People, or use Connect. |

Every variant supports adding an HTTP(S) link, connecting existing records, and creating a synthetic record from a typed name. Remove connections with the row's × button. `Reset variant` restores that variant's starting fixture. New records are immediately connected; they are preview-only.

Captured on branch `a-alexander-vonrenteln_ADVNTST/prototype-add-connections`. Verdict: the owner selected **B — Quick popover** on 2026-12-11 ("version b is perfect"). Implement the compact round plus and anchored search picker in production. Keep this branch as the primary source for all five explored interactions; the implementation PR will link back here.

## Verification

- Existing suite: 89 tests passed; production build passed. No prototype-specific tests added.
- Orca browser: connected a person inline (A), connected a note through the popover (B), selected and connected two tasks together (C), created and connected a synthetic person in the hub (D), dispatched drag/drop events to connect a library record and added a URL (E).
- Checked desktop rendering and drawer placement; no horizontal overflow at 390px mobile width. Preview actions created no application draft entries in session storage.
- The earlier Read-only badge adjustment is included in this preview.
