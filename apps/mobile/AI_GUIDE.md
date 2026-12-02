# Mobile Application AI Guide

## Scope

This guide applies to work requested specifically for the Mobile application.

**Allowed implementation scope:** `apps/mobile/**`

Do not modify `apps/admin/**`.

## Required reading

Before Mobile work, read:

- Root `AGENTS.md`
- `docs/architecture.md`
- `docs/coding-standards.md`
- `docs/change-workflow.md`
- `docs/design-system.md` for UI changes

Inspect the actual Mobile app structure and follow its established framework, navigation, component, styling, API, and state-management patterns. Do not assume technologies that have not been verified in the repository.

## Mobile-specific expectations

- Treat the Mobile application as an independently scoped application.
- Preserve existing navigation, deep links, gestures, and platform-specific behaviour.
- Preserve API integrations, authentication, local persistence, caching, and offline behaviour.
- Respect platform conventions and supported device sizes.
- Preserve accessibility, keyboard behaviour, and touch target usability.
- For UI-only requests, change presentation without changing business logic.
- Do not use mock data in place of live application data.

## Admin isolation rule

Never edit Admin pages, components, styles, configuration, dependencies, or tests during a Mobile task.

If a Mobile change appears to require a shared/root file or an Admin-owned file, stop and ask for explicit permission. Explain the reason and the potential impact first.

## Completion report

Explicitly list the files changed and confirm:

`apps/admin/**` was not modified.
