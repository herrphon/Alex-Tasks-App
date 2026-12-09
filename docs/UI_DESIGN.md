# Document workspace

Selected direction: the document-style detail view from prototype B, with the slate-and-blue palette from A.

- The editor replaces the workspace content rather than opening a blocking modal. Sidebar navigation remains available and closes the detail view.
- Title, next action, and notes lead the document. Status, responsibility, dates, roles, people, teams, and topics live in a separate properties rail; on narrow screens that rail follows the document.
- Follow-up and deadline keep distinct labels and explanations. Task/note conversion, import decisions, source snapshots, explicit Jira review, linked records, and agent briefs retain their existing behaviour.
- Drafts retain the existing session-storage recovery and SHA conflict checks. Navigation closes the view without discarding its draft. Delayed save/conversion callbacks cannot close or replace a newer editor.
- A persistent footer exposes save state and save/discard actions. Escape closes the document when no operation or confirmation is active. The sidebar stays visible on mobile, and the document scrolls independently.

Prototype primary source: local branch `a-alexander-vonrenteln_ADVNTST/ui-prototype-directions`, commits `9867d11` (original options) and `edb25ac` (selected combination). The application implementation contains no prototype switcher or variant routes.

## Task status capsule

Selected status design: round 2 option C, with the extra current-state explanation removed. Tasks and active import candidates show five directly clickable icons and labels in a connected capsule at the top of the properties rail. Notes and unactivated imports retain their existing status selector.

The selected status is highlighted and exposed with `aria-pressed`. Keyboard users can tab to any choice and use Enter or Space. Choosing a status edits the current draft; the normal Save, recovery, and conflict handling apply. It changes only personal status, leaving follow-up dates, deadlines, and source snapshots independent.

At 760px and below, a pinned summary shows the task status above the document. Its Change action scrolls only the document to the capsule and focuses the selected status. Desktop shows the capsule alone.

Prototype primary source: local branch `a-alexander-vonrenteln_ADVNTST/status-prototypes-round-2`, commit `6e56314` (selected capsule). Prototype code and comparison controls are not part of this implementation.

## Verification

- All 31 existing tests and the production TypeScript/Vite build pass.
- Browser checks cover draft restoration after sidebar navigation, saving and draft cleanup, task-to-note conversion with preserved notes, import decisions, and Escape dismissing a select without closing the editor.
- Desktop and 390 × 844 layouts reviewed; the mobile save footer remains visible, the properties rail is reachable by scrolling, and sidebar keyboard navigation closes the document.
- Status capsule: all five choices and icons, keyboard activation, draft recovery after navigation, and saving verified in the synthetic demo. Status edits leave other metadata and notes intact. Reverting to the saved record clears the intermediate recovery draft.
- Mobile Change shortcut verified to scroll only the document and focus the selected choice; the navigation, summary, and save footer remain visible. Notes and pending import candidates retain their existing selectors.
