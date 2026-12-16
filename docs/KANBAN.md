# Kanban

**Kanban**, directly below Inbox, shows tasks in two switchable views:

- **Swimlanes**: task cards arranged by group and personal status.
- **Compact matrix**: task rows with clickable status cells and separate follow-up/deadline dates.

Both use the same live task records, search, role/team filters and Focus toggle. All five personal statuses are included, including Done. Focus limits the view to starred, unfinished tasks. Notes and wiki records never become board tasks because of retained task metadata.

Cards and matrix rows display optional personal priority icons and effort-size badges. Edit them in the full task editor. **Alphabetical** remains the default sort; **Priority: highest first** orders tasks within each group/status by Critical → High → Medium → Low → Not set, with alphabetical title and stable ID as tie-breakers. Size does not affect ordering. Kanban and Tasks retain independent sort choices during navigation.

## Grouping

Choose Role (default), Team, Person, Topic, Responsibility or No grouping. Groups use explicit task metadata, not inferred team membership or external assignees. Tasks with several values appear in each matching group. Unassigned tasks remain visible in a “No …” group. Empty groups are hidden; overview and status totals count unique tasks. Group collapse is shared between the two layouts while the board is open.

## Editing and saving

Click a task to open the full task editor, including source tickets and connections. New task opens the existing capture/editor flow. Closing or saving returns to the originating board layout and filters; search also survives that editor round trip in the current session.

Drag a card between status columns, or activate a matrix status cell with pointer or keyboard, to save a personal status change. Moving across lanes changes **status only**; it never changes role, team or other grouping metadata. On touch or keyboard, the full editor is also available for changing status. Star controls save Focus independently.

Board writes use the existing GitHub save path and original file blob SHA. Mutation controls are disabled during saves/refreshes, and the board changes only after confirmation. A failed save opens the normal recoverable editor draft with the attempted change and original SHA. It never silently retries against newer remote data. Body, dates, source links, Jira review markers and unknown metadata are preserved.

## Locations

Bookmark `#kanban` or, for example, `#kanban?layout=matrix&group=teams&focus=true`. Layout/group/focus use the existing fragment navigation, so they work under the Pages project path. Role/team filters and editor return context are included using the same opaque references as other workspace views. Free-text search and task content are not placed in URLs.

Add `sort=priority` to preserve highest-priority-first sorting, including across editor navigation and refresh. Missing or unsupported sort values use the default alphabetical order.

## Design provenance

Owner-approved design: keep both B (Swimlanes) and D (Compact matrix) together with native tabs, selectable grouping, and a dedicated Kanban menu entry.

The original study is preserved on branch `a-alexander-vonrenteln_ADVNTST/prototype-kanban-five` at commit `b565f6402d0b87a75107fe234be92a4e8a896dff`. Production implements the approved layout through `app/components/kanban-board.tsx`, grouping/filtering through `app/kanban.ts`, and the existing save/editor/navigation flows. Prototype fixtures, mutation stubs, state inspection and experiment switchers are not shipped.
