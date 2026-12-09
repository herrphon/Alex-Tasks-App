# Status icon labels

The owner selected variant B (icon labels) on 2026-12-09 from the status-colours prototype.

Task statuses use compact, unboxed icons with visible text: Inbox (violet inbox), Open (green circle), In Progress (blue dashed circle), Waiting (amber clock), and Done (grey checked circle). The editor capsule and mobile status summary share these icons and the same palette.

Import dispositions retain their badges. Status selection, saving and draft handling retain their existing behaviour.

Prototype source: branch `a-alexander-vonrenteln_ADVNTST/prototype-status-colors`, preview `http://127.0.0.1:5178/?variant=B`. The production implementation uses the shared status renderer without prototype controls or variant routes.

Verification: all 34 tests and the production build pass. Browser checks cover all five rendered colours and icons, desktop and 390px layouts, and selecting/saving Done in the synthetic demo. The mobile task-title flex basis now takes precedence over the shared button utility, keeping status labels below the title without horizontal overflow.
