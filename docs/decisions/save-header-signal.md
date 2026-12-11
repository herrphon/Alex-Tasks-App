# Save confirmation: header signal

The owner selected variant D (Header signal) on 2026-12-11.

- Successful writes briefly replace the header's read timestamp with a check icon and “Saved to GitHub”.
- The confirmation dismisses after 3.5 seconds and survives the editor closing or a view change.
- A new save clears the previous confirmation and starts a fresh lifetime on success. Failed writes do not show success.
- Refreshing and disconnecting clear the confirmation. The header is a polite live region, and reduced-motion preferences disable the fade.
- Development previews use “Saved in preview” because their writes stay in memory.

Prototype source: branch `a-alexander-vonrenteln_ADVNTST/prototype-save-feedback`, commit `ecee95b`, preview `http://127.0.0.1:5186/?prototype=save&variant=D`. The production implementation uses the existing header without prototype controls.
