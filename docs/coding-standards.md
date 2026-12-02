# Coding Standards

## General

- Follow the conventions already established in the target application.
- Prefer readable, maintainable, small changes over broad rewrites.
- Use clear names that communicate intent.
- Keep components and modules focused.
- Avoid unnecessary abstractions and premature generalization.
- Remove dead code only when it is directly related to the requested change and safe to remove.
- Do not silently change behaviour while refactoring.

## Type safety and data

- Preserve existing types and API contracts.
- Avoid weakening types or introducing broad unsafe casts.
- Validate untrusted input at the appropriate boundary.
- Handle nullable and optional values deliberately.
- Do not invent fields or assume response shapes.

## Components

- Follow the target app's existing component patterns.
- Keep presentation and business logic separated where the project already does so.
- Reuse existing shared components within the target app.
- Avoid duplicating components unnecessarily.
- Preserve component props and externally observable behaviour unless the task requires a change.

## Styling

- Use the existing styling approach and tokens.
- Avoid one-off global styles.
- Scope styles to the intended component or screen.
- Avoid `!important` unless the existing architecture requires it and the reason is documented.
- Do not add a new styling library for a small visual change.

## API and state

- Do not change API endpoints, payloads, response handling, caching, or state ownership during UI-only tasks.
- Preserve loading, error, retry, and empty states.
- Avoid duplicate requests or side effects.
- Keep existing event handlers connected to the correct controls.

## Accessibility

- Use semantic elements and accessible names.
- Ensure keyboard access and visible focus.
- Provide labels for form controls.
- Do not rely only on colour to communicate meaning.
- Preserve screen-reader support where already implemented.

## Dependencies

- Prefer existing dependencies.
- Request approval before introducing a new dependency or upgrading a major version.
- Do not update package manifests or lockfiles for unrelated work.

## Comments and documentation

- Add comments only when they explain non-obvious reasoning or constraints.
- Keep documentation accurate and update it when a change materially alters documented behaviour.
