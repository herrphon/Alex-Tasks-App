# Throwaway prototype: compact Jira status

Question: can the Jira sync banner move into the right-hand end of Today's daily overview, replacing “One next step at a time”, while keeping sync health easy to inspect?

Source branch: `a-alexander-vonrenteln_ADVNTST/prototype-jira-status-line`.
Verdict: awaiting owner selection. A is the suggested starting point: status and timestamp stay visible on one line.

## Run

After `npm ci`, run `npm run prototype:jira` and open:

<http://127.0.0.1:5178/Alex-Tasks-App/?prototype=jira&variant=A>

- **A — Inline status:** borderless one-line status and last complete sync date/time; click for details.
- **B — Two-line readout:** status above a timestamp, with a separate inspect button.
- **C — Status chip:** smallest footprint; timestamp lives in the details dialog.

The bottom switcher and left/right arrow keys cycle variants. `?variant=A|B|C` survives reload. The state selector previews unsuccessful and unconfigured states; expand **State** to inspect the full display state. Details preserve the last successful sync independently of a failed latest run.

The existing Today route supplies the surrounding app layout and synthetic development records. `?prototype=jira` forces the in-memory demo store. The workflow action is a stub. All prototype rendering and the switcher are development-only.

On narrow screens, Jira moves onto its own right-aligned line within the same overview strip, keeping all three task counts readable.

## Verification

- `npm test`: 31 tests passed.
- `npm run build`: passed; prototype component absent from production JS.
- Orca browser: desktop and 390px layouts inspected; A/B/C switching updates the URL; failure-state chip and details show the previous complete sync timestamp.

Keep this branch as the prototype source. Once a variant is selected, implement the chosen treatment in production code and record the decision; do not merge the prototype switcher or fixtures into main.
