# Task and note detail view

## Accepted design

The reading-desk design (variant A) was approved on 2026-12-11 after refining it to:

- Preview the title, next action, and Markdown; click a field to edit it.
- Keep compact icon tracks for personal status and responsibility, without visible section legends.
- Omit redundant document labels, the duplicate status badge, the subtitle, and sidebar divider lines.
- Group connected tasks, notes, people, teams, and topics in the context rail, including incoming links.
- Place source links and Jira tickets below the document in the main column.
- Always show Jira tickets and recent comments, with no collapse controls or review-explanation paragraph.

The five-variant study and feedback iterations are preserved on the throwaway branch
[`a-alexander-vonrenteln_ADVNTST/prototype-detail-five`](https://github.com/herrphon/Alex-Tasks-App/tree/a-alexander-vonrenteln_ADVNTST/prototype-detail-five),
at [commit 6b44184](https://github.com/herrphon/Alex-Tasks-App/commit/6b44184).
The production implementation uses the existing editor's persistence flow; it does not ship the study, its fixture additions, or its switcher.

## Editing

Click a preview or focus it and press Enter/Space to edit. Click outside to return to preview. Escape cancels the current field edit; Enter finishes a single-line field, and Ctrl/Cmd+Enter finishes a multiline field. These actions update the recoverable draft, not GitHub. **Save changes** persists the record with its original blob SHA.

Notes have a three-state picker: **Draft / Filed / Archived**, also reflected in the mobile summary. Picker changes are saved with **Save changes**. For Draft notes, **File note** saves the current content as Filed immediately, clearing the note from Inbox. Archived notes can be reopened in either state. Task and note statuses are retained independently when converting kinds.

**Edit links** manages source URLs. **My roles**, People, Teams and Topics are connection groups: use **+** to connect an existing record or create a new one. Selecting a grouped connection opens a read-only quick reference; **Open record** navigates to it while retaining the current draft. **Record actions** contains conversion and note-to-linked-task actions. Agent briefs remain available below the document.

**Priority** and **Size** are optional task properties, set through two compact, side-by-side labeled controls in the properties rail and persisted with **Save changes**. The labels **Prio:** and **Size:** sit outside square buttons showing only the current priority icon or size letter (a dash when unset). Each opens a picker; choose **Not set** to clear. Escape dismisses the picker without closing the task. Priority is the owner's importance judgment (Low / Medium / High / Critical); size is personal effort excluding waiting (S / M / L / XL). Overview rows show a colored directional priority icon and neutral size badge; unset values stay hidden. Icons have accessible labels and tooltips. These overview indicators open the task with the surrounding row rather than editing directly. Notes hide retained assessments.

Design decision: owner selected **B2's balanced columns with B5's square buttons**. The throwaway comparisons and verdict are preserved on `prototype/compact-task-assessment` at `1424b61`; prototype code and its switcher are not part of this implementation.

Spacing refinement: the owner selected **50px between each label and its button**, retaining the 32px column gap and 28px outlined square buttons. The comparison and verdict are preserved on `prototype/assessment-label-gaps` at `402e7df`.

The Tasks page offers **Recently updated** (default) or **Priority: highest first**. Priority order is Critical, High, Medium, Low, then unassessed; ties use the existing most-recently-updated order. Today retains its section/date ordering, and Recently closed remains a recency list. Tasks and Kanban retain separate sort selections during navigation, encode the active selection as `sort=priority` in the URL, and restore it on refresh or return from the editor.

Jira acknowledgements require **Mark updates reviewed**, then **Save changes**. Merely viewing a ticket or its comments does not mark it reviewed, change personal status, or clear a follow-up. Notes show Jira links as references and do not synchronize tickets.

On narrow screens the context rail stacks below the document and its sources. The fixed mobile status summary jumps to the picker. Draft recovery, conflict comparison/reconciliation, conversion, unknown metadata, and source notes continue to use the existing editor and data contract.
