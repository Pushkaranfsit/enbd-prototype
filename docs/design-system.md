# Design System and UI Standards

## Purpose

This document defines the baseline UI principles for the project. It is intentionally framework-agnostic. Existing implemented tokens and components in the repository take precedence over illustrative guidance here.

## Design principles

1. **Consistency:** Reuse the existing design language across screens.
2. **Clarity:** Make the primary task and important information easy to identify.
3. **Hierarchy:** Use typography, spacing, and restrained colour to guide attention.
4. **Efficiency:** Avoid decorative elements that compete with operational content.
5. **Accessibility:** Maintain readable contrast, visible focus states, and usable controls.
6. **Responsiveness:** Support the device sizes relevant to the target application.
7. **Predictability:** Similar actions and components should look and behave consistently.

## Before changing UI

Inspect the target app for:

- Existing theme files and design tokens.
- Fonts and typography scale.
- Colour palette and semantic status colours.
- Spacing, sizing, and breakpoint conventions.
- Existing buttons, inputs, tables, dialogs, badges, cards, and navigation.
- Icon library and usage conventions.
- Dark/light theme support, if present.
- Existing responsive patterns.

Reuse existing components and tokens before creating new ones. Do not introduce a second design system.

## Layout and spacing

- Use a consistent spacing scale already present in the project.
- Align related sections to shared container boundaries.
- Avoid arbitrary fixed widths that leave large unused areas.
- Avoid excessive padding and unnecessary empty space.
- Use responsive grid/flex layouts where appropriate.
- Keep content readable at supported viewport sizes.
- Prevent clipping, overlap, and unintended horizontal scrolling.

## Typography

- Follow the existing font family and type scale.
- Establish clear heading, body, label, helper-text, and metadata hierarchy.
- Do not make secondary labels so small or low-contrast that they become difficult to read.
- Use consistent font weights and line heights.

## Colour and status

- Use existing brand colours.
- Use semantic colours consistently for success, warning, danger, and informational states.
- Do not communicate status through colour alone; retain text or another accessible indicator.
- Avoid colouring every item. Reserve stronger colour for meaningful states.

## Cards, borders, and elevation

- Use cards when they group related information.
- Avoid placing too many bordered cards inside other bordered cards.
- Prefer subtle dividers where a full card border is unnecessary.
- Use shadows sparingly and consistently.
- Keep corner radii consistent with existing components.

## Tables and dense information

- Prioritize scanability and accurate alignment.
- Keep column headers clear and distinct.
- Use consistent row heights and subtle separators.
- Ensure long text wraps or truncates according to the existing interaction pattern; never silently hide important audit or financial details.
- Consider sticky headers/columns only when they improve usability and do not break scrolling.
- Preserve sorting, filtering, selection, pagination, and row actions.

## Interaction states

For interactive components, consider:

- Default
- Hover
- Focus-visible
- Active/pressed
- Disabled
- Loading
- Error
- Empty
- Selected

Do not remove or alter existing interactions during visual refinement.

## Responsive behaviour

Use the target app's existing breakpoints and conventions. Verify relevant desktop, tablet, and mobile widths. Do not force the Admin layout onto Mobile or vice versa.

## UI change acceptance checklist

- [ ] Existing design tokens and components were reused.
- [ ] No unrelated app was modified.
- [ ] No existing content or functionality was removed.
- [ ] Spacing and alignment are consistent.
- [ ] Text remains readable and accessible.
- [ ] Interactive states remain usable.
- [ ] Responsive layouts do not overlap or overflow.
- [ ] Loading, empty, and error states remain supported where applicable.
