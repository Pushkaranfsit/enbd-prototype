# Claude Code Instructions

Read and follow the repository instructions in `AGENTS.md` before making changes.

For every task, also read:
- `docs/architecture.md`
- `docs/coding-standards.md`
- `docs/change-workflow.md`
- `docs/design-system.md` for UI work
- `apps/admin/AI_GUIDE.md` for Admin work
- `apps/mobile/AI_GUIDE.md` for Mobile work

The app boundary rule is mandatory: Admin requests must not modify `apps/mobile/**`; Mobile requests must not modify `apps/admin/**`. Shared/root changes require explicit user approval before editing.
