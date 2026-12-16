# THROWAWAY — compact task assessment study

## Question and verdict

Round 2: how should editable chips place **Prio:** and **Size:** outside their value buttons, with only the priority icon / size letter inside?

**Final verdict: B2's balanced columns with B5's square buttons.** The owner selected the side-by-side layout, with external Prio:/Size: labels and icon/letter-only square buttons. B2 now captures this approved combination; production implementation follows on main.

Primary source: branch **`prototype/compact-task-assessment`**, based on `ca9598d`.
The five refinements live in `task-assessment.prototype.tsx` beside the production assessment component. The complete first round remains captured at **`4de73a5`**; its alternatives have been removed from the live comparison.

## Run

```sh
npm run prototype:assessment
```

Open:

<http://127.0.0.1:5200/?demo&variant=B1#today?record=866a541520fc33e85128e6c1b32a75c4627426e29637e596d0e49faf84209205>

The existing task editor and synthetic workspace host all variants. The demo task has a stable ID only when `variant` is present. No authentication or real workspace is needed.

Use the floating bottom switcher, B1–B5 buttons, or left/right arrow keys. The URL updates without a reload. Arrow shortcuts yield to text inputs, selectors and open pickers. **Reset** restores High / L. Switching variants retains the current experimental values in memory; reloading resets them. **State** shows the full assessment state and measured heights; it is also logged after changes.

## Five B refinements

Measured in the 250px-wide desktop properties rail. Heights exclude open floating menus and the shared spacing around the assessment component. The original controls measure 154px at the same width; the switcher measures both live as the viewport changes.

| Variant | Interaction | Resting height | Reduction |
|---|---|---:|---:|
| B1 — Inline pair | `Prio: (↑) – Size: (L)`, matching the owner's example | 32px | 79% |
| B2 — Balanced squares (selected) | Two equal columns with labels left and B5-style square value buttons right | 28px | 82% |
| B3 — Titles above | Titles over small square icon/letter buttons | 51px | 67% |
| B4 — Property rows | Two slim rows with right-aligned square value buttons | 60px | 61% |
| B5 — Shared strip | Two labeled cells in one outlined strip; icon-only priority quick picker | 34px | 78% |

All retain Low / Medium / High / Critical, S / M / L / XL, and clearing to Not set (shown as a dash). Collapsed buttons contain only the priority icon or size letter: no priority word, field label or dropdown chevron. Full value names remain available through accessible labels, tooltips and picker options.

## Boundaries and verification

- Experimental values are independent React state. They never update the editor draft, session storage, GitHub or the real task. The surrounding demo editor's Save button does not persist prototype choices.
- Gated by development mode **and** the `demo` and `variant` parameters. The prototype component, styles and switcher are not imported in production builds. Ordinary local URLs retain the production controls.
- Browser-checked all five variants in the real task layout, measured their height, exercised setting/clearing values and verified keyboard switching and the state inspector. Build succeeds.
- Once the owner chooses, implement the winning layout properly on main. Keep these experiments on this branch as design evidence; reference this branch from the implementation commit or linked issue.
