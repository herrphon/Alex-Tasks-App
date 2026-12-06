# Application repository

This is public application code. Do not add real tasks, people names, private ticket content, tokens, generated private search indexes, or exports here. Domain records belong in the separately configured private repository.

- React + TypeScript + Vite. No application backend.
- Use the shadcn/ui primitives in `app/components/ui` for controls, dialogs, cards and badges. Theme via `app/theme.css` (Tailwind v4); layout-only CSS lives in `app/styles.css` in the components layer.
- The data contract is `app/model.ts` and `docs/DATA_MODEL.md`.
- Preserve unknown record metadata and immutable source notes.
- Browser writes use the original blob SHA; never silently overwrite conflicts.
- Runtime API requests go only to GitHub. Do not include credentials in URLs or logs.
- Publish only `dist/`; the build has no access to domain data.
- Verify meaningful changes with `npm test` and `npm run build`.
- Use the existing Orca embedded browser for visual checks in Orca.
- Dev fixtures are synthetic and excluded from the production build.
