# AI Development Instructions

> **Read this file before inspecting or changing code.** These instructions apply to every AI coding agent working in this repository.

## 1. Project structure and application boundaries

This repository contains at least two separately scoped applications:

- `apps/admin` — the Admin application.
- `apps/mobile` — the Mobile application.

Treat these as separate products with separate change boundaries unless the repository's actual architecture explicitly documents otherwise.

### Mandatory scope rule

1. Determine which application the user's request concerns before editing.
2. For an Admin request, work only in `apps/admin`.
3. For a Mobile request, work only in `apps/mobile`.
4. Do not edit, reformat, rename, move, delete, or generate files in the other application.
5. Do not make opportunistic cleanups outside the requested scope.
6. Do not change root configuration, shared packages, workspace manifests, lockfiles, CI files, or common utilities unless the requested change cannot reasonably be completed without it.
7. If a cross-application or shared change appears necessary, stop before making it. Explain:
   - which file or package needs to change;
   - why the requested task depends on it;
   - what impact it could have on the other application;
   - the smallest proposed change.
   Ask the user for explicit permission.
8. Never interpret an Admin request as permission to modify Mobile, or vice versa.

If the target is ambiguous, ask one concise clarification question before editing.

## 2. Required reading order

Before making changes, read:

1. `AGENTS.md`
2. `docs/architecture.md`
3. `docs/coding-standards.md`
4. `docs/change-workflow.md`
5. `docs/design-system.md` for UI work
6. The relevant application-specific guide:
   - `apps/admin/AI_GUIDE.md` for Admin work
   - `apps/mobile/AI_GUIDE.md` for Mobile work

Also inspect any existing app-level README, package manifest, routing structure, and relevant implementation files. The actual repository is the source of truth for implementation details; do not assume a framework or library based only on these documents.

## 3. Scope declaration

At the beginning of a coding task, state internally or briefly in the response:

- Target: Admin or Mobile
- Allowed directory: `apps/admin` or `apps/mobile`
- Expected files likely to change
- Whether shared/root files appear necessary

Do not edit outside the allowed directory without explicit permission.

## 4. Preserve existing behaviour

Unless the user explicitly requests a functional change, preserve:

- API contracts, endpoints, request and response shapes;
- authentication, authorization, and role permissions;
- navigation, routing, deep links, and page transitions;
- state management and data-fetching behaviour;
- form validation and submission behaviour;
- event handlers and user interactions;
- analytics, logging, and error handling;
- persistence, caching, and offline behaviour;
- accessibility and responsive behaviour.

Do not replace live or dynamic data with mock/static data. Do not remove existing features to simplify a UI.

## 5. Inspect before editing

- Inspect the relevant components, styles, hooks, services, and tests before changing them.
- Follow existing project patterns and naming conventions.
- Reuse existing components and dependencies where appropriate.
- Prefer the smallest targeted change that satisfies the request.
- Do not perform broad refactors as part of a focused task.
- Do not invent project architecture, APIs, design tokens, or business rules.

## 6. UI and design work

For UI work, read `docs/design-system.md` and the target app's `AI_GUIDE.md`.

- Preserve the existing brand and product conventions unless asked to change them.
- Improve hierarchy, spacing, alignment, typography, responsive behaviour, and accessibility consistently.
- Do not introduce a new design language on one screen without checking the existing system.
- Preserve all existing functionality and data.
- Check loading, empty, error, disabled, hover, focus, and responsive states where applicable.

## 7. Dependencies and configuration

- Do not add, remove, or upgrade dependencies without a clear need.
- Do not change environment variable names or configuration contracts casually.
- Do not edit lockfiles or workspace configuration unless dependency changes are approved and necessary.
- Never expose secrets, credentials, tokens, private keys, or production data.

## 8. Validation

After changes, run the most relevant checks available in the repository, such as lint, type-check, tests, and build. First inspect the package scripts and use the commands actually defined by the project.

If a check cannot be run, say so. Never claim that tests, builds, or interactions passed unless they were actually verified.

## 9. Final report

Summarize:

- What changed.
- Which files changed.
- Which application was touched.
- What was deliberately left untouched.
- Checks run and their results.
- Any limitations or follow-up risks.

For an Admin task, explicitly confirm whether `apps/mobile` remained untouched. For a Mobile task, explicitly confirm whether `apps/admin` remained untouched.
