# Compact Jira sync status

The owner selected variant A (inline status) on 2026-12-09.

On Today, show Jira sync health and the last complete sync date/time at the right of the daily overview, replacing the tagline when Jira is configured. Clicking the compact status opens details and the existing GitHub workflow link. Narrow layouts wrap it onto a right-aligned line within the overview.

Keep unsuccessful run states distinct from the last successful sync timestamp. Preserve configuration, empty-state guidance and error details in the dialog.

Prototype source: branch `a-alexander-vonrenteln_ADVNTST/prototype-jira-status-line`, commit `3c7ba39`, with all three variants and their development-only switcher. Production implementation is on `feat/compact-jira-status`; the prototype remains separate.
