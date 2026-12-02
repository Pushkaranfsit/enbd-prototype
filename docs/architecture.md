# Project Architecture Guide

## Purpose

This document records architectural boundaries and gives AI agents a safe process for discovering the actual architecture. Update it when the repository architecture changes.

## Known application boundaries

| Path | Responsibility | Change rule |
|---|---|---|
| `apps/admin` | Admin application | Modify only for explicitly requested Admin work |
| `apps/mobile` | Mobile application | Modify only for explicitly requested Mobile work |

These paths are separate change scopes. Do not assume that code can be shared or changed across them.

## Discover the actual architecture

Before implementation, inspect the repository to identify:

- Workspace and package manager.
- Frameworks and application entry points.
- Routing/navigation approach in each app.
- Component and styling systems.
- API clients and service layers.
- Authentication and authorization boundaries.
- State management and data-fetching patterns.
- Shared packages, libraries, and utilities.
- Environment and build configuration.
- Test, lint, type-check, and build commands.

Record verified findings below. Do not fill gaps with guesses.

## Architecture inventory

Complete this section from the repository:

| Concern | Admin | Mobile | Shared |
|---|---|---|---|
| Framework/runtime | To be inspected | To be inspected | To be inspected |
| Entry point | To be inspected | To be inspected | N/A |
| Routing/navigation | To be inspected | To be inspected | To be inspected |
| Styling/UI system | To be inspected | To be inspected | To be inspected |
| API/data layer | To be inspected | To be inspected | To be inspected |
| State management | To be inspected | To be inspected | To be inspected |
| Tests | To be inspected | To be inspected | To be inspected |

## Shared code policy

A package or file is not safe to modify merely because both applications use it.

If a task appears to require a shared change:

1. Identify the exact shared file/package and its consumers.
2. Explain why the change is required.
3. Assess possible impact on Admin and Mobile.
4. Propose the smallest compatible change.
5. Obtain explicit user approval before editing it.

Do not copy shared code into one app as a workaround unless the user approves that design.

## Architecture change log

Record material architecture changes here, including date, affected paths, reason, and impact on each app.
