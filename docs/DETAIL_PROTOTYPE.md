# Throwaway task / note detail study

**Question:** Which reading-first detail layout makes editing and related context easiest to understand?

**Verdict:** Awaiting owner comparison. No winning layout selected or promoted.

Primary source: branch `a-alexander-vonrenteln_ADVNTST/prototype-detail-five`.
Implementation issue: none supplied; this document is the context pointer until one exists.

## Run

After the usual `npm ci`, run:

```sh
npm run prototype:details
```

[Open the task specimen](http://127.0.0.1:5187/?demo&variant=A#tasks?record=c0742ec3b61f00c917059d61d175ec3393ed9eacbbee9c26a04e72bb4ee51fe0).

The existing app shell, demo store, record routing, and navigation remain in use. The prototype replaces only the detail component when **development mode**, `demo`, and `variant` are all enabled. Production excludes the prototype component and fixtures.

## Five directions

| Key | Direction | Relationship heading | Structural question |
| --- | --- | --- | --- |
| A | Reading desk | Context & references | Reading surface plus grouped context/property rail |
| B | Action brief | Supporting work / People & scope | Next action first, supporting tasks split into open/completed |
| C | Notebook | Around this task / note | Single-column document, properties and typed relationships disclosed on demand |
| D | Context explorer | Workspace links | Relationship index to the left of the document; quick-reference previews |
| E | Split workspace | Related work | Document and reference pane side by side; Work & notes / People & scope / Sources tabs |

The bottom switcher changes `?variant=A` through `E`, wraps with arrows, and offers task/note examples. Keyboard left/right switches variants outside editing fields, tabs, and dialogs. URL reloads preserve the chosen variant and record. Draft edits survive variant switches, but switching specimens or reloading resets them.

## Try it

- Click a title, next action, date, status, or Markdown body. Only that element becomes an editor. Clicking outside returns to preview.
- Escape cancels the current field; Enter ends single-line editing; Cmd/Ctrl+Enter ends Markdown editing.
- Open related tasks, notes, people, teams, and topics for a quick-reference dialog.
- Inspect `links here` to distinguish incoming-only links. The list resolves direct connections in both directions.
- Expand the Jira snapshot. The source state remains separate from personal task status. A review action updates only the in-memory specimen.
- Switch to Note: task-specific next action, responsibility, and deadline controls disappear. The Jira reference is labelled as unsynced.
- Expand **Prototype state** for the relevant record, connections, active field, variant, and memory-only persistence state.
- Use Reset to restore the specimen.

All data is synthetic. All prototype edits are in memory. Role display stays separate from team context. Follow-ups and actual deadlines retain separate labels.

## Capture / next step

Keep this branch as the primary source. Once a direction (or combination) is chosen, record the verdict here or on the implementation issue, and implement the chosen behavior properly on a production branch. Do not merge the throwaway switcher or variant implementations into main.

## Verification

- `npm test`: 71 existing tests passed.
- `npm run build`: passed; the production output excludes the prototype component and synthetic fixture module.
- Orca browser: inspected all five desktop task layouts and checked all five mobile task/note layouts (390px); no horizontal document overflow.
- Exercised Markdown edit → blur → rendered preview, preservation across variant changes, reset, task/note switching, quick-reference dialog, and Jira disclosure without acknowledging the source update.
- Verified arrow keys keep the current variant while a text field is active, and Escape restores the field's pre-edit value.
