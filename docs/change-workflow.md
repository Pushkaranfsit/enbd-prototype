# AI Change Workflow

All AI coding agents must follow this workflow for every requested code change.

## Step 1 — Classify the request

Identify the target:

- Admin
- Mobile
- Shared/root infrastructure
- Documentation only
- Unclear

If unclear, ask before editing.

## Step 2 — Load instructions

Read the root `AGENTS.md`, this document, `docs/architecture.md`, `docs/coding-standards.md`, and any relevant design or app-specific guide.

## Step 3 — Inspect the target

Inspect only the relevant app and the files needed to understand the request. Check existing implementation, styles, tests, and package scripts.

Do not scan or edit the other app unless a specific dependency must be assessed. If assessing a dependency requires looking outside the target app, do not modify it.

## Step 4 — Plan the smallest change

Before editing, identify:

- Intended outcome.
- Exact files likely to change.
- Behaviour that must remain unchanged.
- Any shared/root dependency.
- Validation to perform.

Avoid unrelated cleanup and speculative refactors.

## Step 5 — Check scope before every edit

For every proposed file change, verify that it is inside the authorized scope.

| Request | Allowed edits |
|---|---|
| Admin task | `apps/admin/**` |
| Mobile task | `apps/mobile/**` |
| Documentation-only task | The documentation files explicitly in scope |
| Shared/root task | Only the paths explicitly authorized by the user |

If the change needs a file outside the allowed scope, stop and request permission. Do not make the change first and explain later.

## Step 6 — Implement

- Preserve current behaviour unless asked otherwise.
- Reuse existing patterns.
- Keep the diff focused.
- Do not change the other application.
- Do not update generated files or dependencies unless necessary and approved.

## Step 7 — Validate

Use actual scripts and tools available in the repository. Run relevant linting, type-checking, tests, and builds where practical.

For UI changes, inspect the affected screen at relevant viewport sizes and verify interactions.

## Step 8 — Review the diff

Review every changed path. Look for:

- Files outside the approved scope.
- Accidental formatting or generated-file churn.
- Changed API contracts or business logic.
- Removed functionality.
- Broken imports or styles.
- Unintended changes to the other application.

Revert unrelated changes introduced during the task.

## Step 9 — Report

Provide:

1. Summary of the change.
2. Files modified.
3. Target app.
4. Confirmation that the other app was not modified.
5. Validation commands and results.
6. Any unverified behaviour or remaining risks.

Never claim a validation passed if it was not run.
