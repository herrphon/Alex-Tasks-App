# THROWAWAY — assessment label spacing

**Question:** how far should the Prio:/Size: labels sit from their square value buttons?

**Verdict: 50px selected by the owner.** Apply a 50px label-to-button gap to both Prio and Size, retaining the outlined square buttons and existing column spacing. This is a spacing-only follow-up to the selected B2/B5 design. After comparing the first five gaps, the owner requested a narrower comparison of **40, 50 and 60px**. The initial five-gap study is preserved at `2d63c34`.

Primary source branch: `prototype/assessment-label-gaps`, based on `e6c176b`.

## Run

```sh
npm run prototype:assessment-gaps
```

<http://127.0.0.1:5201/?demo&variant=G3#today?record=3df23c3d9b10a95da517a33d05acc14937029cc21307f014d3fa159af1e4ece7>

| Variant | Label-to-button gap |
|---|---:|
| G1 | 40px |
| G2 | 50px |
| G3 | 60px |

All retain the two equal columns, 32px column gap, 28px outlined square buttons, and existing popover interactions. The bottom switcher and left/right arrow keys change the variant and URL. Text inputs and open pickers retain their normal keyboard handling. State inspection shows the gap and both assessment values, and logs changes to the console.

The existing task route hosts the study with synthetic demo data. Experimental assessment edits are local React state: they do not update the host editor draft, storage or GitHub. Refresh resets them. The module is gated by development mode plus `demo` and `variant` URL parameters.

The original study verified exact gaps and 28×28px buttons. This iteration keeps the same measurement approach for 40/50/60px. Once selected, implement only the chosen spacing on main and reference this branch/commit as the design source.
