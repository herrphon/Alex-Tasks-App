# THROWAWAY — compact task assessment study

## Question and verdict

Which compact layout should replace the tall Priority / Size controls in the task properties rail?

**Verdict: awaiting owner selection.** No production layout has been selected or promoted.

Primary source: branch **`prototype/compact-task-assessment`**, based on `ca9598d`.
The five variants live in `task-assessment.prototype.tsx` beside the production assessment component.

## Run

```sh
npm run prototype:assessment
```

Open:

<http://127.0.0.1:5200/?demo&variant=B#today?record=866a541520fc33e85128e6c1b32a75c4627426e29637e596d0e49faf84209205>

The existing task editor and synthetic workspace host all variants. The demo task has a stable ID only when `variant` is present. No authentication or real workspace is needed.

Use the floating bottom switcher, A–E buttons, or left/right arrow keys. The URL updates without a reload. Arrow shortcuts yield to text inputs, selectors and open pickers. **Reset** restores High / L. Switching variants retains the current experimental values in memory; reloading resets them. **State** shows the full assessment state and measured heights; it is also logged after changes.

## Five variants

Measured in the 250px-wide desktop properties rail. Heights exclude open floating menus and the shared spacing around the assessment component. The original controls measure 154px at the same width; the switcher measures both live as the viewport changes.

| Variant | Interaction | Resting height | Reduction |
|---|---|---:|---:|
| A — Twin dropdowns | Two labeled selectors side by side | 55px | 64% |
| B — Editable chips | Independent pill-shaped values with pickers | 32px | 79% |
| C — Inline edit | Two quiet property rows, revealing choices in place | 58px | 62% |
| D — Direct strips | Two compact rows with all choices always visible | 69px | 55% |
| E — One summary | Single summary button with a combined editing popover | 32px | 79% |

All retain Low / Medium / High / Critical, S / M / L / XL, and clearing to Not set (shown as a dash in compact strips).

## Boundaries and verification

- Experimental values are independent React state. They never update the editor draft, session storage, GitHub or the real task. The surrounding demo editor's Save button does not persist prototype choices.
- Gated by development mode **and** the `demo` and `variant` parameters. The prototype component, styles and switcher are not imported in production builds. Ordinary local URLs retain the production controls.
- Browser-checked all five variants in the real task layout, measured their height, exercised setting/clearing values and verified keyboard switching and the state inspector. Build succeeds.
- Once the owner chooses, implement the winning layout properly on main. Keep these experiments on this branch as design evidence; reference this branch from the implementation commit or linked issue.
