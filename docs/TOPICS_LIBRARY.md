# Topics — Library design

Owner selected **A · Library** on 2026-12-10 from the five-design Topics prototype. The production implementation uses the existing record model and GitHub store.

- Overview: pinned shelf and description-rich cards, with open-task/note counts and due follow-up indicators.
- Discovery: title/description search, separate role and team filters, pinned/open-work scopes, and title/open-task sorting.
- Detail: full Markdown description, Overview / Tasks / Notes tabs, direct connections and source links. Blank descriptions have an explicit edit action.
- Actions: pin/unpin, edit topics, create linked tasks/notes, and complete/reopen tasks through the existing SHA-checked save flow. Reopening explicitly sets Open; dates, source state and review metadata are preserved.
- Navigation: editing a topic or connected record retains the topic selection, tab and library filters. All topics returns to the filtered library; the Topics navigation button resets it.

Pins use optional `pinned` topic metadata and persist in the private data repository. They do not set task Focus or introduce a topic lifecycle. No migration is needed for existing topics.

Counts and connections use direct links in both directions (`people`, `teams`, `topics`, `related`), deduplicated by record. Shared teams do not imply shared tasks. Role filters use the topic's own multi-valued roles; team filters use directly connected teams. Notes never become tasks based on their status or text.

## Development preview

Run `npm run dev -- --port 5188`, open `http://127.0.0.1:5188/?demo`, then choose Topics. Synthetic fixtures include pinned topics, a blank description, long titles, Markdown, multi-role context, incoming links, waiting and completed tasks, and notes. The demo module is excluded from production builds.

## Verification — 2026-12-10

- `npm test`: 42 tests across six files, including bidirectional topic relationships, multi-valued filters, pin round-tripping and linked capture semantics.
- `npm run build`: passed.
- Orca browser: inspected desktop overview/detail and 390px mobile overview/detail; neither mobile page overflowed horizontally.
- Exercised pinning, search and empty search results, task completion/reopening, linked-task creation, blank descriptions, Markdown editing, and return to the selected topic/tab after saving. Mobile editing and saving were exercised with keyboard activation because emulated pointer clicks stopped dispatching.
- Browser console: no application errors observed.
