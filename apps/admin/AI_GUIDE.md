# Admin Application AI Guide

## Scope

This guide applies to work requested specifically for the Admin application.

**Allowed implementation scope:** `apps/admin/**`

Do not modify `apps/mobile/**`.

## Required reading

Before Admin work, read:

- Root `AGENTS.md`
- `docs/architecture.md`
- `docs/coding-standards.md`
- `docs/change-workflow.md`
- `docs/design-system.md` for UI changes

Inspect the actual Admin app structure and follow its established framework, routing, component, styling, API, and state-management patterns. Do not assume technologies that have not been verified in the repository.

## Admin-specific expectations

- Treat the Admin application as an independently scoped application.
- Preserve existing admin navigation, permissions, roles, and access restrictions.
- Preserve existing API integrations and dynamic data.
- For UI-only requests, change presentation without changing business logic.
- For tables, preserve filters, sorting, pagination, row actions, and data completeness.
- For forms, preserve validation, submission, and error handling.
- For operational/financial screens, prioritize accuracy, scanability, and clear status communication.
- Do not use mock data in place of live application data.

## Mobile isolation rule

Never edit Mobile components, screens, styles, configuration, dependencies, or tests during an Admin task.

If an Admin change appears to require a shared/root file or a Mobile-owned file, stop and ask for explicit permission. Explain the reason and the potential impact first.

## Completion report

Explicitly list the files changed and confirm:

`apps/mobile/**` was not modified.
