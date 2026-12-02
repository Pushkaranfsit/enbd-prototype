# Admin Application (`apps/admin`) – Comprehensive UI/UX Audit & Implementation Plan

**Scope:** `apps/admin/**` only (read-only audit; zero source modifications performed)  
**Out of Scope / Unmodified:** `apps/mobile/**`, `packages/core/**`, root configuration, simulated engine logic, RBAC definitions, API/sync contracts  
**Baseline Verified:** All 28 Next.js App Router pages and 16 admin component modules in `apps/admin` inspected alongside shared tokens in `packages/core/tailwind-preset.cjs` and `packages/core/src/ui/`.

---

## 1. Executive Summary

The `apps/admin` application (**Wallet Operations Console**) is functionally comprehensive and built on a clean Next.js 15 + React 19 + Tailwind CSS 3 architecture backed by `@wallet/core`. However, because recent UI refinements were applied selectively to the shell (`AdminShell.tsx`), shared primitives (`apps/admin/components/ui.tsx`), Dashboard (`app/page.tsx`), Audit Trail (`app/audit/page.tsx`), and Access Control (`app/access/page.tsx`), the rest of the Admin console remains on an earlier visual generation using raw `@wallet/core/ui` `Card`/`Tabs`, heavy shadows (`shadow-card`), `xl:`-only multi-column breakpoints, unpinned wide tables, and inconsistent filter toolbars.

### Key Findings at a Glance
- **Two-Generation Design Drift:** 3 screens (`Dashboard`, `Audit Trail`, `Access Control`) use the refined enterprise system (`Panel`, compact `Stat`, `slate-200/85` borders, `0_1px_2px` shadows, `lg:` responsive grids, sticky table headers), while 15+ screens and components still use `Card` (`shadow-card`, `border-surface-line`), legacy `Tabs`, and `xl:` (`>=1280px`) grid breakpoints.
- **Laptop (`1024px–1366px`) Layout Degradation:** Because the sidebar occupies `256px` (`w-64`) starting at `lg:` (`1024px`), screens using `xl:grid-cols-2` or `xl:grid-cols-3` collapse to single-column stacks across the entire `1024px–1279px` laptop/tablet-landscape band, while tables with `minWidth={1100–1300}` force horizontal scrolling without sticky headers or sticky identifier columns.
- **Filter Grid & Form Misalignment:** Multiple screens render mismatched grid tracks (`Ledger.tsx` places 4 controls in a 5-column grid; `exceptions/page.tsx` leaves 3 of 4 grid columns empty on `approvals`/`decided` tabs; `investigate/page.tsx` misaligns two side-by-side search forms; `wallets/[id]/page.tsx` uses a raw `<input>` instead of `inputCls`/`FilterInput`).
- **Component & Token Fragmentation:** `ProposalCard.tsx`, `records.tsx`, `work/page.tsx`, `Reconciliation.tsx`, and `AccessRestricted` duplicate card/button/input styling locally, and `access/page.tsx` implements a refined `tablist` locally rather than sharing it via `apps/admin/components/ui.tsx`.
- **Safe Incremental Path:** Nearly all visual, spacing, typography, sticky-table, and responsive issues across all remaining modules can be resolved cleanly inside `apps/admin/components/ui.tsx`, `apps/admin/components/**`, and targeted Tailwind/layout updates in `apps/admin/app/**`—without touching `packages/core` or `apps/mobile`.

---

## 2. Complete Admin Screen Inventory

### 2.1 Primary & Detail Routes (`apps/admin/app/**/page.tsx`)

| Route | Module (`rbac`) | File Path | Purpose | Current UI Generation |
|---|---|---|---|---|
| `/` | `dashboard` | `apps/admin/app/page.tsx` | Operations overview: Work Queue (`Waiting for you`), 4 KPIs, Open Exceptions, Settlements & Jobs Due | Refined |
| `/exceptions` | `exceptions` | `apps/admin/app/exceptions/page.tsx` | Exception Queue (`Exceptions`, `Awaiting approval`, `Decided`) with UC/ID/status/severity/type filters | Legacy |
| `/exceptions/[id]` | `exceptions` | `apps/admin/app/exceptions/[id]/page.tsx` | Single exception workspace: details, likely cause/evidence, retry/escalate/match/propose actions, dispute panel, timeline, proposals | Legacy |
| `/work` | `work` | `apps/admin/app/work/page.tsx` | Work Queue across 4 categories (`manual_approval`, `manual_task`, `automated_approval`, `scheduled_job`) & job runner | Legacy |
| `/investigate` | `investigate` | `apps/admin/app/investigate/page.tsx` | Exact-ID lookup for TXN/WAL/CUS/CRD/EXC + customer/wallet transaction browser by use case | Legacy |
| `/customers/[id]` | `investigate` | `apps/admin/app/customers/[id]/page.tsx` | ID-gated customer KYC/AML, wallet/VIBAN controls, beneficiaries, audit history, transactions | Legacy |
| `/wallets/[id]` | `investigate` | `apps/admin/app/wallets/[id]/page.tsx` | ID-gated wallet KPIs, status, cards list, transactions | Legacy |
| `/cards/[id]` | `investigate` | `apps/admin/app/cards/[id]/page.tsx` | ID-gated card KPIs, customer controls, limits/usage, physical tracker, authorizations, disputes, block modal | Legacy |
| `/transactions/[id]` | `investigate` | `apps/admin/app/transactions/[id]/page.tsx` | ID-gated 10-card transaction deep dive: summary, timeline, events, ledger, movements, recon, exceptions, audit | Legacy |
| `/finance` | `finance` | `apps/admin/app/finance/page.tsx` | Finance & Recon hub (`Reconciliation`, `Safeguarding`, `Settlements`, `Ledger`, `Bank & settlement accounts`) | Legacy |
| `/accounts/[code]` | `finance` | `apps/admin/app/accounts/[code]/page.tsx` | Bank mirror account detail (`5` KPIs, metadata, timing diffs, unmatched items, bank transactions table) | Legacy |
| `/audit` | `audit` | `apps/admin/app/audit/page.tsx` | Desktop admin audit trail (`4` compact KPIs, single-row filter toolbar, sticky-header semantic table) | Refined |
| `/access` | `access` | `apps/admin/app/access/page.tsx` | RBAC management (`Permissions matrix`, `Roles and tasks`, `Users`, `Change requests`) | Refined |
| `/branding` | `branding` | `apps/admin/app/branding/page.tsx` | White-label config (`Branding`, `Mobile app release`, `Business rules`, `Contact developer`) | Legacy |
| `/integrations` | `integrations` | `apps/admin/app/integrations/page.tsx` | Technical register (`Feasibility`, `Bank APIs and webhooks`, `Full register`, `Per use case matrix`) | Legacy |
| `/simulator` | Presenter (`null`) | `apps/admin/app/simulator/page.tsx` | Outside-event simulator (VIBAN credit, bank record, unmapped refund, card auth, issuer/batch jobs) | Legacy |
| `/help` | Shared (`null`) | `apps/admin/app/help/page.tsx` | Contextual Help & info center (`HelpCenter` from `@wallet/core/ui`) | Legacy |

### 2.2 Redirect Routes (`apps/admin/app/*/page.tsx`)
All 9 merged legacy routes perform immediate server/client `redirect(...)` and have no UI:
- `/accounts` → `/finance?tab=accounts`
- `/approvals` → `/exceptions?view=approvals`
- `/configuration` → `/branding?tab=rules`
- `/customers` → `/investigate`
- `/ledger` → `/finance?tab=ledger`
- `/reconciliation` → `/finance?tab=recon`
- `/settlements` → `/finance?tab=settlements`
- `/transactions` → `/investigate`
- `/wallets` → `/investigate`

### 2.3 Admin Component & Layout Inventory (`apps/admin/components/**` & `app/`)
- **Shell & Providers:** `app/layout.tsx`, `app/globals.css`, `components/Providers.tsx`, `components/AdminShell.tsx`, `components/session.tsx`, `components/format.ts`
- **Core Admin UI Primitives:** `components/ui.tsx` (`InfoLink`, `PageHeader`, `Stat`, `Panel`, `Table`, `Td`, `FilterInput`, `FilterSelect`, `TxLink`, `UC_FILTERS`, `UcChips`, `Section`)
- **Domain Components:**
  - `components/ProposalCard.tsx`, `components/ProposalForm.tsx`
  - `components/records.tsx` (`RecordGate`, `usePiiReveal`, `Pii`, `DataProtectionNote`)
  - `components/cards/DisputePanel.tsx`
  - `components/finance/Reconciliation.tsx`, `Settlements.tsx`, `Ledger.tsx`, `Accounts.tsx`
  - `components/branding/BrandEditor.tsx`, `BusinessRules.tsx`, `Release.tsx`

---

## 3. Screen-by-Screen Audit Findings

### 3.1 Application Shell & Global Chrome (`AdminShell.tsx`, `globals.css`)
- **Strengths:** Refined `56px` (`h-14`) header and navy sidebar (`w-64`), full-width `<main>` with `pb-16` clearance above the floating `Demo` button, crisp active indicator in nav.
- **Issues Found:**
  - `AdminShell.tsx:237` (`data-testid="current-user"`): User identity pill uses `hidden ... sm:flex`, so below `640px` the active staff user & role disappear completely from the header (forcing users to open the `Demo` menu just to see who they are signed in as).
  - `AdminShell.tsx:270,398`: `Demo controls` menu and `AccessRestricted` card use `border-surface-line` and `shadow-card` instead of the unified `border-slate-200/85` system; `AccessRestricted` (`text-center`) lacks a direct link back to `/` Dashboard.
  - `AdminShell.tsx:252`: Main container spacing (`px-4 pt-4 pb-16 sm:px-6 sm:pt-5 sm:pb-16`) matches the header (`px-4 sm:px-6`), which is good, though pages inside still vary between `space-y-3`, `space-y-4`, `mb-5`, and `mt-6`.

### 3.2 Dashboard (`/`, `apps/admin/app/page.tsx`)
- **Strengths:** Recently refactored—full-width 2-column Work Queue distinguishing `Manual approval` vs `Manual task`, dynamic equal-width compact KPI grid, 50/50 lower panels with aligned exception columns and job status indicators.
- **Minor Remaining Findings (P2/P3):**
  - `page.tsx:167-187`: At `1024px` (`lg`), 4 KPI cards give `~168px` per card, causing `AwaitingTag` (`"Awaiting client confirmation"`) in the Safeguarding footer to wrap onto 2 lines slightly taller than the other 3 KPI cards (which lack footers).
  - `page.tsx:214`: `Settlements and jobs due` header shows only `<ToolButton />` (hidden by default) when `actions` could show a subtle total due summary pill to match `Open exceptions` (`excCount` badge).

### 3.3 Exception Queue (`/exceptions`, `apps/admin/app/exceptions/page.tsx`)
- **Layout & Spacing:**
  - Lines 61-86: `UcChips` and the 4-column filter grid (`grid-cols-2 gap-2 md:grid-cols-4`) sit unframed on the page background. When `view !== 'queue'` (`approvals` or `decided`), only 1 input renders inside `md:grid-cols-4`, leaving **75% empty horizontal space** to the right.
- **Tables & Data Density:**
  - Lines 90-118: `Table` (`minWidth={1000}`) has no sticky header (`sticky top-0`), no entry count badge, and no severity row highlight (unlike Dashboard's `Open exceptions`, where `critical` items are visually emphasized).
  - Lines 97-99: Exception ID, use case label, `money impact` badge, and `AwaitingTag` are packed into one wrapping `text-[11px]` row with inconsistent vertical alignment.
- **Approval Views:**
  - Line 126: Safeguarding warning banner (`bg-amber-50 p-3`) mixes `text-sm` with compact `ProposalCard`s below (`text-xs`), creating inconsistent typographic scale.

### 3.4 Exception Detail (`/exceptions/[id]`, `apps/admin/app/exceptions/[id]/page.tsx`)
- **Responsive Grid:**
  - Line 59: Top 3-column layout uses `xl:grid-cols-3`, collapsing to 1 stacked column on `1024px–1279px` laptops instead of `lg:grid-cols-3` or `md:grid-cols-2 xl:grid-cols-3`.
- **Visual Hierarchy & Actions:**
  - Lines 60-168: Uses legacy `@wallet/core/ui` `Card` (`shadow-card`). In `Actions`, primary (`Propose adjustment`, `Resolve`), secondary (`Investigate`, `Escalate`, `Match`), and simulated retry controls share tight `space-y-2` without grouping or clear visual separation; `select` inside `retryOutcomes` sits inside a nested `border-surface-line p-2` box.
  - Lines 186, 196: `"Maker-checker proposals"` uses bare `<h2>` + stacked cards (`mt-6`) while `"Resolution history"` uses `Card` (`mt-6`), creating uneven section rhythm.

### 3.5 Work Queue (`/work`, `apps/admin/app/work/page.tsx`)
- **Cards & Grids:**
  - Lines 62-78: The 4 work-type filter cards (`Manual approvals`, `Manual tasks`, `Automated approvals`, `Scheduled jobs`) are hand-rolled `<button>` elements using `shadow-card` and `ring-2 ring-brand/20` instead of sharing `Stat`-aligned compact tokens (`border-slate-200/85`, `border-l-[3px]`, `min-h` parity).
  - Lines 111-173: Work item cards apply full-perimeter `border-amber-300` to every actionable definition, creating noisy yellow borders down the page. Counters use `rounded-full` (`min-w-[32px]`) rather than the `rounded-md` tabular badge used on Dashboard.
- **Filter Controls:**
  - Lines 80-85: `UcChips` + `"Only what ... can act on"` checkbox sit loosely between cards and tabs without a unified filter toolbar container.
- **Typography & Expanded Detail:**
  - Line 135: Expanded `<dl>` uses `grid-cols-1 md:grid-cols-3` with `text-ink-faint` labels and zero background tint, blending into the description text; nested items list uses `rounded-lg border-surface-line`.

### 3.6 Investigate (`/investigate`, `apps/admin/app/investigate/page.tsx`)
- **Alignment Defect (High Visibility):**
  - Lines 73-96: Left card (`Open a record`) renders a `<label>` above an `h-11` input+button (`space-y-2`), while right card (`A customer's transactions by use case`) omits the `<label>` and renders `flex gap-2` flush at the top of the card body—causing the two input rows and card heights to be visibly misaligned side by side.
- **Controls & Table:**
  - Line 119: Inline transaction filter uses a raw `<input>` (`max-w-[220px]`) next to `UcChips` without a label, record count, or sticky table header.
  - Landing state gives no subtle `DataProtectionNote` reminder (unlike detail pages).

### 3.7 Customer, Wallet, Card & Transaction Detail Pages
- **`customers/[id]/page.tsx`:**
  - Lines 71-110 (`Control` cards) & 112-205: Uses legacy `Card` (`shadow-card`). In `Wallet and VIBAN` (line 130), action buttons are placed *inside* `<dl>` (invalid semantic nesting and cramped spacing). In `Transactions` (line 209), `UcChips` lacks a transaction-ID filter input (inconsistent with `wallets/[id]` and `investigate`). `Admin audit history` (line 193) lacks row dividers (`divide-y divide-slate-100`).
- **`wallets/[id]/page.tsx`:**
  - Line 57: 4 KPI `Stat` cards use `grid-cols-2 lg:grid-cols-4` (2-up below `1024px`, good, though `grid-cols-1 sm:grid-cols-2 lg:grid-cols-4` prevents narrow 390px/tablet cramping).
  - Line 87: Uses raw `<input className="h-8 rounded-lg border border-surface-line px-2 text-xs">` instead of `inputCls` / `FilterInput` (`h-9`).
- **`cards/[id]/page.tsx`:**
  - Lines 72-77: KPI `Stat` row puts long strings (`"Virtual + physical (activated)"`, `"Apple Pay, Google Pay"`) inside `text-xl font-bold` KPI value slots, distorting line wrap and card heights compared to numeric KPIs.
  - Lines 79-131: Uses `xl:grid-cols-3` (stacks on `1024px–1279px` laptops) and reimplements a local `Row` `<dt>/<dd>` helper instead of `@wallet/core/ui` `KV`.
- **`transactions/[id]/page.tsx`:**
  - Lines 83, 178, 206, 245: Uses `xl:grid-cols-3` and `xl:grid-cols-2`, collapsing all multi-column grids to 1 vertical column on `1024px–1279px` laptops; line 245 uses `mt-2` while preceding sections use `mt-4` (inconsistent vertical gap); 10 stacked legacy `Card`s create heavy shadow clutter.

### 3.8 Finance & Reconciliation (`/finance`, `/accounts/[code]`)
- **`finance/page.tsx`:**
  - Line 26: Computes `const meta = TABS.find(...)` with rich explanatory `subtitle` strings (lines 14-20) and **never renders it**, leaving an unused variable and no contextual cue below the tabs.
  - Uses legacy `Tabs`, and `ReconciliationView` renders a **second identical `Tabs` strip** immediately beneath it (`A · Transaction matching`, `A · UC5 five-point match`, `B · Bank mirror`, `C · Safeguarding`), creating flat 2-level tab ambiguity.
- **`Reconciliation.tsx`:**
  - Wide tables (`minWidth={1100}`, `1250`, `1100`) lack sticky headers (`sticky top-0`) and bounded scrollports, causing column headers to scroll off screen and forcing wide horizontal overflow on `1024px–1366px` laptops.
  - `RunBar` (line 46) uses `shadow-card` and `p-3` instead of a flat toolbar (`border-slate-200/85`).
  - `Safeguarding` tab: Line 194 links to `/configuration` (redirect) instead of `/branding?tab=rules`; KPI grid (`grid-cols-2 lg:grid-cols-4`) has long labels (`"Requirement (liabilities + pending per policy)"`) that truncate/wrap unevenly inside compact `Stat`; `Calculation` (`text-sm`) and `Outstanding` (`text-xs`) cards use `xl:grid-cols-2` with mismatched typography; `reviews` list wraps `Req / Eligible / Diff` awkwardly with `ml-auto`.
- **`Settlements.tsx`:**
  - Renders 4 stacked wide tables (`1000px`–`1150px` `minWidth`) with plain `<h2>` headings, no item counts, no sticky headers, and heavy `Button` controls inside table cells (`quick` helper) that cause tall row wrapping.
- **`Ledger.tsx`:**
  - **Broken Filter Grid (Line 58):** `grid-cols-2 gap-2 md:grid-cols-5` contains only **4 filter items**, leaving an empty 20% column on the right.
  - **`balances` tab (Lines 100-168):** 7 separate `<Card>`s each render an independent `<table>` with `auto` column widths, so numeric columns (`Total debits`, `Total credits`, `Balance`) shift horizontally from card to card and cannot be scanned vertically down the page!
  - **`LedgerTable` (Lines 190-231):** `minWidth={1250}` 10-column table lacks sticky headers and forces horizontal scrolling on standard `1280px–1366px` laptops.
- **`Accounts.tsx` & `accounts/[code]/page.tsx`:**
  - `Accounts.tsx:14`: 11-column table (`minWidth={1250}`) forces horizontal overflow on nearly all laptop viewports (`1024px–1366px`) with no sticky first column (`Account`) or sticky header.
  - `accounts/[code]/page.tsx:46-52`: Uses a `lg:grid-cols-5` KPI strip (`5` cards) where the 5th `Stat` embeds a `<Badge>` inside `value` instead of a clean status label/card styling, and `xl:grid-cols-3` below collapses on `1024px–1279px` laptops.

### 3.9 Audit Trail (`/audit`, `apps/admin/app/audit/page.tsx`)
- **Strengths:** Recently refined—compact 4-column KPI strip, aligned single-row filter bar with record count, sticky-header table (`min-w-[880px]`), semantic action dots/row tints, stacked `Entity` + `ID`, natural `Detail` wrapping.
- **Minor Remaining Findings (P3):**
  - Line 147: `max-h-[calc(100vh-280px)]` works well on `900px+` desktop screens, though on `768px`-tall laptops (`1366×768`) `calc(100vh-280px)` yields `~488px`, which is fine (`min-h-[380px]`), while a `Reset filters` action when filters are active would match `/access?tab=users`.

### 3.10 Access Control (`/access`, `apps/admin/app/access/page.tsx`)
- **Strengths:** Recently refined—custom `role="tablist"` with active underline, sticky `border-separate` permissions matrix (no overlap/bleed), smart viewport-aware `InfoTooltip`, 3-column Roles & Tasks with privileged module styling, extracted `Common / Baseline Tasks`, interactive user-count links to filtered `Users` tab.
- **Minor Remaining Findings (P2/P3):**
  - Line 127: Its polished `role="tablist"` bar is implemented inline in `access/page.tsx` rather than extracted as a shared `AdminTabs` component in `apps/admin/components/ui.tsx` for reuse on `exceptions`, `work`, `finance`, `branding`, and `integrations`.
  - Line 210 (`matrix`): On `1366×768` laptops, `max-h-[calc(100vh-225px)]` leaves `~543px`, which is comfortable; `draftBar` (`sticky bottom-3`) can sit slightly close to the floating `Demo` button at `bottom-5 right-5` on narrow screens if `Submit for approval` aligns right.

### 3.11 Branding & Configuration (`/branding`, `components/branding/*.tsx`)
- **`BrandEditor.tsx`:**
  - `xl:grid-cols-5` (2/3 split) collapses on `1024px–1279px` laptops (`lg`); color picker rows (`w-11` + `w-24` + text + `AA` badge) can squeeze descriptions at ~360px width; `Approved versions` list wraps `ml-auto` timestamps awkwardly on tablet.
- **`BusinessRules.tsx`:**
  - `grid-cols-1 gap-4 xl:grid-cols-2` stacks on `1024px–1279px` laptops instead of `lg:grid-cols-2`; nested `rounded-lg border p-3` rule items inside `Card` add double-border noise; top action bar floats `"Load defaults"` + `"Submit change"` on the right without a clean toolbar frame (`bg-white border`).
- **`Release.tsx` & `branding/page.tsx` (`Support` tab):**
  - `xl:grid-cols-3` stacks on `1024px–1279px` laptops; `Versions` row alignment (`ml-auto`) breaks inconsistently on wrap; `Support` table lacks sticky header.

### 3.12 Integrations (`/integrations`, `apps/admin/app/integrations/page.tsx`)
- **KPIs & Nesting:**
  - Line 40: `grid-cols-2 gap-3 lg:grid-cols-4`—Card 3 (`Vendor services`) has a long `hint` string while the others have none.
  - Lines 77-120 (`bank` tab): Embeds `<Table className="border-0 shadow-none">` *inside* `<Card>` (which applies `p-4` around the table), creating double indentation and mismatched table edges compared to `feasibility`, `register`, and `matrix`.
- **Wide Tables:**
  - `feasibility` (`minWidth={1150}`), `register` (`minWidth={1300}`), `matrix` (`minWidth={1150}`) all lack sticky headers (`sticky top-0`) and bounded scrollports.

### 3.13 Simulator (`/simulator`) & Help (`/help`)
- **`simulator/page.tsx`:** Uses `xl:grid-cols-2` (stacks at `1024px–1279px`); form cards have uneven heights because action buttons aren't footer-anchored; `Batch` rows wrap `Button` inside `rounded-lg border p-2` (double-border noise).
- **`help/page.tsx`:** `mx-auto max-w-3xl` centers the `HelpCenter` cleanly as a reading view; `HelpCenter` itself comes from `@wallet/core/ui` (read-only/outside `apps/admin` edit scope).

---

## 4. Common UI/UX Problems Across `apps/admin`

1. **Inconsistent Card Primitives (`Panel` vs `@wallet/core/ui` `Card` vs ad-hoc `div`s):**
   - `Panel` (`border-slate-200/85`, subtle `0_1px_2px` shadow, `h-full flex-col`) vs `Card` (`border-surface-line`, heavy `shadow-card`, no `h-full`). Switching admin screens to `Panel` immediately removes heavy shadows and uneven card heights.
2. **Inconsistent Tab Bars (`AdminTabs` vs `@wallet/core/ui` `Tabs`):**
   - Only `/access` uses the refined `13px` crisp-underline `tablist`; `/exceptions`, `/work`, `/finance`, `/branding`, and `/integrations` still use the smaller `text-xs py-2` core `Tabs`—and `/finance` stacks two identical tab bars vertically.
3. **`xl:` (`1280px`) Breakpoint Overuse:**
   - Nearly all legacy multi-column layouts (`exceptions/[id]`, `transactions/[id]`, `cards/[id]`, `accounts/[code]`, `Reconciliation`, `Ledger`, `BrandEditor`, `BusinessRules`, `Release`, `Support`, `Simulator`) use `xl:grid-cols-2` or `xl:grid-cols-3` instead of `lg:grid-cols-2` / `lg:grid-cols-3`, wasting horizontal space on `1024px–1366px` laptops (especially `1366px` or `1536px` at 125% Windows scaling = `1228px` CSS width).
4. **Wide Tables Without Sticky Headers or Bounded Containers:**
   - Only `/audit` and `/access` have `sticky top-0` headers and `border-separate border-spacing-0`. Every `Table` on `/exceptions`, `/finance`, `/integrations`, `/investigate`, `/branding?tab=support`, and detail pages loses headers on scroll and lacks sticky first-column support for wide 10–11 column financial tables.
5. **Unframed & Unbalanced Filter Toolbars:**
   - `/exceptions`, `/work`, `/investigate`, `/finance` (`Ledger`), and `/wallets/[id]` place filters directly on the page background with mismatched column counts (`4` items in `md:grid-cols-5`), raw unstyled `<input>`s, and missing result counts / clear-filter controls.
6. **Borders-Inside-Borders & Badge Overuse:**
   - `Work Queue`, `BusinessRules`, `Simulator`, `Integrations` (`bank` tab), and `Safeguarding` nest bordered boxes inside bordered cards.
7. **Floating `Demo` / `draftBar` Collision Risk:**
   - `AdminShell` already adds `pb-16` on `<main>`, which protects static page bottoms, but sticky bottom action bars (`draftBar` in `access/page.tsx`) at `bottom-3 z-30` still share the bottom-right horizontal band with the fixed `Demo` button (`bottom-5 right-5 z-40`) at full scroll width.

---

## 5. Existing Reusable Component Analysis

### 5.1 Shared Tokens (`packages/core/tailwind-preset.cjs` & `packages/core/src/config/brand.ts`) — Read-Only Reference
- **Brand CSS Variables:** `--brand-primary` (`#0B3D91`), `--brand-accent` (`#1F6FEB`), `--brand-teal` (`#0F9D8F`), `--brand-navy` (`#0B1F3A`), `--brand-soft` (`#EEF3FB`), `--brand-font` (`Inter` stack).
- **Palette Tokens:** `ink` (`--brand-navy`), `ink-muted` (`#5b6b84`), `ink-faint` (`#8a97ab`), `surface` (`#ffffff`), `surface-muted` (`#f5f7fb`), `surface-line` (`#e4e9f2`).
- **Shadows:** `shadow-card`, `shadow-lift`.
- **Constraint:** Because `packages/core` is shared with `apps/mobile` and **must not be modified**, all admin refinements should override or wrap via `apps/admin/components/ui.tsx` and `apps/admin/app/globals.css`.

### 5.2 Shared Components in `apps/admin/components/ui.tsx` (Editable Scope)
| Component | Current State | Assessment & Consolidation Opportunity |
|---|---|---|
| `PageHeader` | Refined (`mb-4`, `tracking-tight`, `InfoLink`) | Consistent; optionally support a subtle `badge`/`meta` slot. |
| `Stat` | Refined (`compact` mode, left semantic bar, `tabular-nums`) | Reused on Dashboard, Audit, Safeguarding, Integrations, Accounts, Cards, Wallets. Could add `subtext`/`status` alignment polish for non-numeric values (e.g. Cards & Accounts). |
| `Panel` | Refined (`border-slate-200/85`, `0_1px_2px` shadow, `h-full`) | Currently used only on Dashboard and Access Roles. Should become the standard card container across ALL `apps/admin` screens (replacing `@wallet/core/ui` `Card` in admin pages). |
| `Table` / `Td` | Partially refined (clean borders/header) | Needs optional `stickyHeader`, `maxHeight`, `stickyFirstCol` (`border-separate border-spacing-0`) props so `/exceptions`, `/finance`, `/integrations`, etc. gain sticky headers without duplicating raw `<table>` markup! |
| `FilterInput` / `FilterSelect` | Refined (`h-9`, `icon` support on input) | Should be used consistently everywhere (replacing raw `<input>` in `investigate/page.tsx` and `wallets/[id]/page.tsx`) + add a `FilterBar` wrapper component! |
| `UcChips` | Legacy (`rounded-full`, inconsistent with `rounded-md`/`lg` admin controls) | Standardize chip radius (`rounded-lg` or compact pill), consistent height (`h-8`), and clean active/hover states. |
| **Missing Shared Components** | Duplicated locally in pages | Extract `AdminTabs` (primary underline tabs + optional `pills` secondary sub-tabs for `Reconciliation` inside `Finance`), `FilterBar`, and `SectionHeader` into `apps/admin/components/ui.tsx`. |

### 5.3 Domain Components in `apps/admin/components/`
- `ProposalCard.tsx`: Used across 6 routes (`/exceptions`, `/exceptions/[id]`, `/work`, `/access`, `/branding`, `BusinessRules`). Updating `ProposalCard.tsx` once (to `Panel`-grade border/shadow, `h-9` input + `size="sm"` buttons, clean 3-column grid at `lg:grid-cols-3`, tabular journal sub-table) upgrades 6 screens simultaneously.
- `ProposalForm.tsx`: Standardize `ToolButton` alignment inside `Field` label row, `text-xs` table preview styling.
- `records.tsx` (`RecordGate`, `usePiiReveal`, `Pii`, `DataProtectionNote`): Update `RecordGate` surface to match `Panel` (`border-slate-200/85`, minimal shadow).
- `cards/DisputePanel.tsx`: Migrate from `Card` to `Panel` and use `KV` or aligned `Row` styling.

---

## 6. Proposed Unified Design Standards (`apps/admin`)

| Standard | Proposed Specification (Aligned to Existing Brand Tokens) |
|---|---|
| **Page Container** | Full width (`w-full flex-1`), `px-4 pt-4 pb-16 sm:px-6 sm:pt-5 sm:pb-16`, vertical stack `space-y-4` (8px grid). |
| **Canvas & Surfaces** | Page background `#f6f8fb` (`globals.css`); primary card/table surface `#ffffff`; muted table headers/group rows `bg-slate-50` / `bg-slate-100`. |
| **Borders & Radii** | Hairline borders `border-slate-200/85` (outer cards/tables) and `border-slate-100` (internal dividers). Cards/tables `rounded-xl` (`12px`), inputs/buttons/chips `rounded-lg` (`8px`), compact badges/counters `rounded-md` (`6px`), status pills `rounded-full`. |
| **Shadows** | Flat/low-elevation cards & tables: `shadow-[0_1px_2px_rgba(15,23,42,0.03)]`; interactive card hover: `hover:shadow-[0_4px_12px_rgba(15,23,42,0.06)]`; floating menus/modals/draft bar only: `shadow-lift`. Eliminate `shadow-card` across `apps/admin`. |
| **Typography** | Font: `var(--brand-font)` (`Inter` stack). Page `h1`: `text-xl sm:text-[22px] font-semibold tracking-tight text-ink`. Panel/Section `h2`: `text-sm font-semibold tracking-tight text-ink`. Table/Group label: `text-[11px] font-semibold uppercase tracking-wider text-slate-600`. Body/table text: `text-xs` (`12px`) or `text-[13px]` with `leading-snug`/`leading-relaxed`. Numeric amounts/counts: `tabular-nums`. IDs: `font-mono text-[11.5px]`. |
| **Semantic Colors** | Primary: `brand` (`#0B3D91`), Accent: `brand-accent` (`#1F6FEB`), Dark: `brand-navy` (`#0B1F3A`). Success: `emerald-700` / `emerald-50/35`. Warning: `amber-800` / `amber-50/45`. Critical/Blocked: `rose-700` / `rose-50/45`. Privileged/Approval: `indigo-700` / `indigo-50/70`. |
| **Buttons & Inputs** | Standard control height: `h-9` (`36px`) for inputs, selects, and standard filter/toolbar buttons (`size="sm"` `h-8`/`h-9`); `focus-visible:ring-2 focus-visible:ring-brand-accent`. |
| **Tabs (2-Level)** | Primary route tabs (`AdminTabs` `variant="underline"`): `border-b border-slate-200/90`, `px-3.5 py-2.5 text-[13px]`, `border-b-2 border-brand font-semibold text-brand`. Secondary sub-tabs (`variant="pills"`, e.g. `Reconciliation`): compact segmented pill bar (`bg-slate-100/80 p-1 rounded-lg`) so 2-level navigation is unambiguous. |
| **Data Tables** | `border-separate border-spacing-0`, `sticky top-0` header (`bg-slate-50 border-b border-slate-200`), optional `sticky left-0` first column (`border-r border-slate-200/80`), `py-2.5 px-3.5` cells, `hover:bg-slate-50/90`, critical rows highlighted via `border-l-[3px] border-l-rose-500`. |
| **Breakpoints** | Mobile `<640px` (1 col); Tablet `sm:` `640px–1023px` (2 cols); Laptop `lg:` `1024px–1279px` (sidebar + 2–4 cols depending on density); Desktop `xl:` `1280px+` (full multi-column). Avoid `xl:`-only 2-column splits when `lg:` fits cleanly. |
| **Hover & Focus** | Subtle background shift (`hover:bg-slate-50` or `hover:bg-brand-soft/60`), chevron micro-translation (`group-hover:translate-x-0.5`), visible keyboard ring (`focus-visible:ring-2 focus-visible:ring-brand-accent`). |

---

## 7. Prioritised Issue List

### P0 – Critical Usability or Layout Problems
1. **Finance → Ledger Filter Grid Mismatch & Unaligned Balances**
   - **Screen / File:** Finance & Recon (`Ledger`) · `apps/admin/components/finance/Ledger.tsx:58, 100-168`
   - **Problem:** Journal filter grid uses `md:grid-cols-5` for 4 controls (leaving an empty 20% column on the right), and the `Account balances` tab renders 7 unaligned tables with shifting numeric column widths.
   - **Why it matters:** Operators cannot scan debit/credit/balance columns vertically down the chart of accounts, and the filter row looks broken on desktop.
   - **Recommended Improvement:** Use a unified `FilterBar` (`grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1.2fr_1.4fr_0.9fr_auto_auto]`) with a matching journal count; enforce `table-fixed` / uniform column widths (`w-[130px]` for Debit/Credit/Balance) across all balance group cards (or combine into one grouped table with sticky header).
   - **Expected Benefit:** Clean filter alignment and instant vertical numerical scannability across all 7 account groups.
   - **Scope:** Screen-level (`Ledger.tsx`) + Shared (`FilterBar` in `ui.tsx`).
   - **Complexity:** Low.

2. **Finance & Recon Wide Tables Overflow Laptops Without Sticky Headers or Sticky Identifiers**
   - **Screen / File:** Finance & Recon (`Accounts`, `Reconciliation`, `Settlements`, `Ledger`) · `apps/admin/components/finance/Accounts.tsx:14`, `Reconciliation.tsx:80,113,145`, `Settlements.tsx:39,59,84,104`, `Ledger.tsx:192`
   - **Problem:** Tables with `minWidth` of `1100px–1250px` overflow `1024px–1366px` laptop viewports horizontally while lacking `sticky top-0` headers and `sticky left-0` primary ID/account columns.
   - **Why it matters:** Operators inspecting bank variances, 5-point Visa matches, or multi-line journals lose row/column context when scrolling.
   - **Recommended Improvement:** Upgrade `Table` in `apps/admin/components/ui.tsx` to support `stickyHeader`, `maxHeight`, and `stickyFirstCol` using `border-separate border-spacing-0`, and tighten redundant column widths (e.g., stacking `Held at` / `Role` subtext under `Account` in `Accounts.tsx` so it fits comfortably on `1280px–1366px` laptops).
   - **Expected Benefit:** Zero header loss, continuous anchor context during horizontal scroll, and reduced overflow on standard laptops.
   - **Scope:** Shared (`ui.tsx`) + Screen-level (`finance/*.tsx`).
   - **Complexity:** Medium.

### P1 – High-Impact Visual or Usability Problems
3. **Two-Generation Card, Shadow & Tab Inconsistency Across 15+ Screens**
   - **Screen / File:** All non-Dashboard/Audit/Access screens + `apps/admin/components/ui.tsx`, `ProposalCard.tsx`, `records.tsx`, `DisputePanel.tsx`
   - **Problem:** Legacy `@wallet/core/ui` `Card` (`shadow-card`, `border-surface-line`) and `Tabs` (`text-xs py-2`) conflict visually with `Panel` and the refined `AdminTabs` pattern in `access/page.tsx`.
   - **Why it matters:** Navigating between `/`, `/audit`, `/access` and `/exceptions`, `/work`, `/finance`, `/branding`, `/integrations` feels like switching between two different applications.
   - **Recommended Improvement:** Add `AdminTabs` (`underline` + `pills` variants) to `apps/admin/components/ui.tsx` and migrate all `apps/admin` pages/components from `@wallet/core/ui` `Card`/`Tabs` to `Panel` and `AdminTabs`.
   - **Expected Benefit:** Unified enterprise design language across every route in `apps/admin`.
   - **Scope:** Shared (`ui.tsx`, `ProposalCard.tsx`, `records.tsx`) + All remaining pages.
   - **Complexity:** Medium.

4. **Investigate Search Cards Vertical & Control Misalignment**
   - **Screen / File:** Investigate · `apps/admin/app/investigate/page.tsx:73-96, 119`
   - **Problem:** Left card has a `<label>` above its input while right card lacks a `<label>`, misaligning both inputs and button heights; customer transactions filter uses a raw `<input>` without count or `DataProtectionNote`.
   - **Why it matters:** Investigate is the primary exact-ID entry point for PII-protected records; visual misalignment immediately undermines polish.
   - **Recommended Improvement:** Standardize both cards with `Panel`, matching `<label>`s (`Customer or wallet ID`), `h-10` inputs/buttons, and `FilterBar`-aligned transaction filtering + `DataProtectionNote` on landing.
   - **Expected Benefit:** Symmetrical side-by-side search cards and consistent filtering.
   - **Scope:** Screen-level (`investigate/page.tsx`).
   - **Complexity:** Low.

5. **Exception Queue Filter Grid Empty Columns & Unpinned Dense Table**
   - **Screen / File:** Exception Queue · `apps/admin/app/exceptions/page.tsx:61-118`
   - **Problem:** `md:grid-cols-4` leaves 3 empty columns on `Awaiting approval` / `Decided` tabs; table lacks sticky header, entry count, and `critical` severity emphasis, while cramming `id`, `useCase`, `money impact`, and `AwaitingTag` into one line.
   - **Why it matters:** Exception Queue is the primary operations workspace; dense, unpinned rows slow triage of critical financial breaks.
   - **Recommended Improvement:** Wrap filters in `FilterBar` with conditional 1-col vs 4-col track + count badge; enable `stickyHeader` on `Table`; highlight `critical` rows (`border-l-[3px] border-l-rose-500 bg-rose-50/30`); format metadata cleanly.
   - **Expected Benefit:** Faster critical-exception triage and consistent toolbar alignment across all 3 tabs.
   - **Scope:** Screen-level (`exceptions/page.tsx`) + Shared (`FilterBar`, `Table`).
   - **Complexity:** Low–Medium.

6. **`Finance & Recon` Missing Tab Context & Ambiguous Nested Tabs**
   - **Screen / File:** Finance & Recon · `apps/admin/app/finance/page.tsx:14-35`, `Reconciliation.tsx:65-75`
   - **Problem:** `finance/page.tsx` defines `TABS.subtitle` and `meta` without rendering it, and `Reconciliation` renders a second identical underline `Tabs` bar right below the main tabs.
   - **Why it matters:** Users see two stacked underline tab bars with no hierarchy between primary module views and sub-views, and miss the helpful T+0/T+1/T+2 context already authored in `TABS`.
   - **Recommended Improvement:** Render `meta.subtitle` concisely in `PageHeader` or a subtle context strip; use `AdminTabs` `variant="underline"` in `finance/page.tsx` and `variant="pills"` (segmented control) for sub-tabs in `Reconciliation.tsx` and `Ledger.tsx`.
   - **Expected Benefit:** Clear primary vs secondary navigation hierarchy and immediate T+ timing context.
   - **Scope:** Shared (`AdminTabs`) + Screen-level (`finance/page.tsx`, `Reconciliation.tsx`, `Ledger.tsx`).
   - **Complexity:** Low.

7. **Laptop (`1024px–1279px`) Multi-Column Collapse Across Detail & Config Screens**
   - **Screen / File:** `exceptions/[id]/page.tsx:59`, `transactions/[id]/page.tsx:83,178,206,245`, `cards/[id]/page.tsx:79`, `accounts/[code]/page.tsx:53`, `Reconciliation.tsx:204`, `BusinessRules.tsx:55`, `BrandEditor.tsx:50`, `Release.tsx:24`, `Simulator/page.tsx:51`
   - **Problem:** Grids use `xl:grid-cols-2` / `xl:grid-cols-3` (`1280px+`), forcing 1-column vertical stacks across the entire `1024px–1279px` laptop band (including `1366px` screens at 125% Windows scaling).
   - **Why it matters:** Creates overly long vertical pages and unused horizontal width on common enterprise laptops.
   - **Recommended Improvement:** Move 2-column splits to `lg:grid-cols-2` and 3-column splits to `md:grid-cols-2 lg:grid-cols-3` (or `lg:grid-cols-2 xl:grid-cols-3` for dense 3-card rows like `transactions/[id]`).
   - **Expected Benefit:** Balanced multi-column layouts at `1024px+` and `1366px` laptops without horizontal overflow.
   - **Scope:** Screen-level across detail & config pages.
   - **Complexity:** Low.

8. **Work Queue Custom Card Duplication & Full-Border Visual Noise**
   - **Screen / File:** Work Queue · `apps/admin/app/work/page.tsx:62-78, 111-173`
   - **Problem:** Top 4 category cards duplicate `Stat` styling with `shadow-card`; actionable accordion items highlight the entire perimeter (`border-amber-300`), and `UcChips` + checkbox float unframed.
   - **Why it matters:** Excessive yellow outlines compete for attention and reduce scan speed across 25+ workflow definitions.
   - **Recommended Improvement:** Align the 4 filter cards with `Stat`'s compact left-accent style; replace full `border-amber-300` on work rows with subtle `border-l-[3px] border-l-amber-500` + `rounded-md tabular-nums` counters; wrap filter controls cleanly.
   - **Expected Benefit:** Calmer, scannable work queue consistent with Dashboard's Work Queue aesthetic.
   - **Scope:** Screen-level (`work/page.tsx`).
   - **Complexity:** Medium.

### P2 – Medium-Impact Consistency Problems
9. **`CardRecordPage` & `AccountDetailPage` Non-Numeric Values Inside `Stat` KPIs**
   - **Screen / File:** Card Detail (`cards/[id]/page.tsx:72-77`), Account Detail (`accounts/[code]/page.tsx:46-52`)
   - **Problem:** `CardRecordPage` places long text (`"Virtual + physical (activated)"`, `"Apple Pay, Google Pay"`) in `text-xl font-bold` KPI value slots; `AccountDetailPage` puts a `<Badge>` inside a 5-column `Stat` grid (`lg:grid-cols-5`).
   - **Why it matters:** Long strings wrap unevenly across KPI cards and break height parity; `lg:grid-cols-5` squeezes cards at `1024px` (`~130px` each).
   - **Recommended Improvement:** Keep KPI primary `value` concise (`Virtual + physical`, `Apple Pay`) with status detail in `hint`/`badge`, and use `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5` (or 4 monetary KPIs + header status badge) on `AccountDetailPage`.
   - **Expected Benefit:** Uniform KPI heights and readable 1024px–1279px wrapping.
   - **Scope:** Screen-level (`cards/[id]/page.tsx`, `accounts/[code]/page.tsx`).
   - **Complexity:** Low.

10. **`ProposalCard` & `DisputePanel` Control Alignment & Density**
    - **Screen / File:** `apps/admin/components/ProposalCard.tsx`, `apps/admin/components/cards/DisputePanel.tsx`, `apps/admin/components/ProposalForm.tsx`
    - **Problem:** `ProposalCard` mixes default `Button` height with `inputCls` (`h-10` vs `h-9`), uses `shadow-card`, and renders dense unbordered maker/checker history. `DisputePanel` reimplements `Row` instead of `KV`.
    - **Why it matters:** Maker-checker approvals are core operational workflows across 6 routes; polishing `ProposalCard` elevates the entire approval experience.
    - **Recommended Improvement:** Upgrade `ProposalCard` to `Panel`-consistent border/shadow, align `h-9` input + `size="sm"` buttons, add `lg:grid-cols-3` spacing and subtle section dividers.
    - **Expected Benefit:** Crisp, aligned maker-checker cards across all modules.
    - **Scope:** Shared (`ProposalCard.tsx`, `ProposalForm.tsx`, `DisputePanel.tsx`).
    - **Complexity:** Low–Medium.

11. **`Integrations` Nested Table Double-Padding & Unpinned Wide Matrices**
    - **Screen / File:** Integrations · `apps/admin/app/integrations/page.tsx:77-120, 59, 141, 189`
    - **Problem:** `bank` tab places `<Table>` inside `<Card>` (`p-4` padding around a borderless table), while `feasibility`, `register`, and `matrix` use wide `minWidth={1150–1300}` tables without sticky headers.
    - **Why it matters:** Double-padded tables look misaligned against the other tabs, and large matrices lose column headings during scroll.
    - **Recommended Improvement:** Use `Panel` with `bodyClassName="p-0"` for `bank` tab tables and enable `stickyHeader` on all 4 register/matrix tables.
    - **Expected Benefit:** Seamless table alignment and readable scrolling across all 4 Integrations tabs.
    - **Scope:** Screen-level (`integrations/page.tsx`) + Shared (`Table`).
    - **Complexity:** Low.

12. **Mobile-Width (`<640px`) Active User Visibility & `draftBar` / `Demo` Clearance**
    - **Screen / File:** Shell & Access · `apps/admin/components/AdminShell.tsx:237`, `apps/admin/app/access/page.tsx:67`
    - **Problem:** Below `640px`, `current-user` disappears completely from the top header; in `/access`, `draftBar` (`sticky bottom-3`) extends full width and can visually crowd the fixed bottom-right `Demo` pill (`bottom-5 right-5`).
    - **Why it matters:** Staff identity should always be verifiable at a glance, and sticky action bars should never collide with floating controls.
    - **Recommended Improvement:** Show compact avatar initials chip below `sm:` (with full name+role at `sm+`); give `draftBar` right margin (`lg:mr-0 pr-24` or `mb-12` / `bottom-14`) or `max-w-[calc(100%-5.5rem)]` when near bottom-right.
    - **Expected Benefit:** Zero overlap and constant role awareness across all screen sizes.
    - **Scope:** Shared (`AdminShell.tsx`) + Screen-level (`access/page.tsx`).
    - **Complexity:** Low.

### P3 – Minor Polish
13. **`WalletRecordPage` Raw Filter Input & `CustomerDetailPage` Missing TXN Search**
    - **Screen / File:** `apps/admin/app/wallets/[id]/page.tsx:87`, `apps/admin/app/customers/[id]/page.tsx:209`
    - **Problem:** `wallets/[id]` uses raw `<input className="h-8 ...">` instead of `inputCls`/`FilterInput`; `customers/[id]` has `UcChips` without a TXN ID search box (present on `wallets/[id]` and `investigate`).
    - **Recommended Improvement:** Standardize both transaction filter bars with `inputCls` (`h-9`) and consistent `UcChips` spacing.
    - **Complexity:** Low.

14. **`Branding` (`BrandEditor`, `BusinessRules`, `Release`) & `Simulator` Polish**
    - **Screen / File:** `apps/admin/components/branding/BrandEditor.tsx`, `BusinessRules.tsx`, `Release.tsx`, `apps/admin/app/simulator/page.tsx`
    - **Problem:** `BusinessRules` floats action buttons above cards without a bar; `BrandEditor` color row crowds hex inputs at narrow widths; `Release` wraps `ml-auto` timestamps; `Simulator` buttons sit at uneven heights inside cards and wrap `Button` in bordered boxes.
    - **Recommended Improvement:** Migrate all to `Panel`, `lg:` breakpoints, footer-aligned buttons (`justify-between`), and clean `divide-y` version lists.
    - **Complexity:** Low–Medium.

15. **Broken/Legacy In-App Link in `Reconciliation.tsx` & `TransactionDetailPage` Gap Typo**
    - **Screen / File:** `apps/admin/components/finance/Reconciliation.tsx:194`, `apps/admin/app/transactions/[id]/page.tsx:245`
    - **Problem:** `Reconciliation.tsx` links to `/configuration` (which redirects to `/branding?tab=rules`); `transactions/[id]/page.tsx:245` uses `mt-2` instead of `mt-4`.
    - **Recommended Improvement:** Point directly to `/branding?tab=rules` (eliminating an unnecessary redirect) and standardize `mt-4` / `space-y-4`.
    - **Complexity:** Low.

---

## 8. Recommended Component-Level Improvements

### 8.1 `apps/admin/components/ui.tsx` (Primary Leverage Point)
1. **`Panel`:** Already established; add optional `accent?: 'default' | 'warn' | 'bad'` or keep `className` extensible, and adopt across all `apps/admin` screens instead of `@wallet/core/ui` `Card`.
2. **`Table`:** Add optional props `stickyHeader?: boolean`, `maxHeight?: string`, and `stickyFirstCol?: boolean` using `border-separate border-spacing-0`, solid `bg-slate-50` headers (`z-20`/`z-30`), and `hover:bg-slate-50/90` rows. This eliminates manual `<table>` duplication in `audit/page.tsx` and `access/page.tsx` while bringing sticky headers to `exceptions`, `finance`, `integrations`, `investigate`, and detail tables.
3. **`AdminTabs`:** Promote the crisp `tablist` pattern from `access/page.tsx` into `ui.tsx` with `variant?: 'underline' | 'pills'` (plus optional badge/count support), replacing legacy `@wallet/core/ui` `Tabs` across all admin pages and giving `Reconciliation`/`Ledger` distinct secondary pill sub-tabs.
4. **`FilterBar`:** Add a lightweight container (`rounded-xl border border-slate-200/85 bg-white px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]`) with right-aligned `count` and optional `onClear` reset slot, unifying filter sections across `exceptions`, `work`, `audit`, `access`, `finance/Ledger`, `investigate`, and `wallets`.
5. **`UcChips`:** Refine chip styling (`rounded-lg` or compact pill with `h-8`, `border-slate-200/90`, clean active state) so use-case filters visually match `FilterInput` (`h-9`) and `FilterSelect` (`h-9`).
6. **`Stat`:** Support `compact` consistently (already added), ensure `hint`/`badge` wrapping stays aligned on `1024px` 4-column rows, and keep value text concise where badges/long text appear.

### 8.2 `apps/admin/components/ProposalCard.tsx`, `ProposalForm.tsx`, `records.tsx`, `DisputePanel.tsx`
- Replace `border-surface-line shadow-card` with `border-slate-200/85 shadow-[0_1px_2px_rgba(15,23,42,0.03)]` (matching `Panel`).
- Standardize `ProposalCard` footer controls (`inputCls` `h-9` + `Button size="sm"`), header badge alignment, and `lg:grid-cols-3` body grid.
- Standardize `DisputePanel` using `Panel` and `@wallet/core/ui` `KV`.

---

## 9. Phased Implementation Roadmap

### Phase 1 – Design Foundation & Verification Baseline
- **Tasks:**
  - Formalize the design tokens & rules from §6 in `apps/admin/app/globals.css` (utility/scrollbar consistency only; keep `@wallet/core` CSS variables untouched).
  - Audit all `data-testid`, `data-uc`, `data-nav`, `data-info`, `data-work`, `data-product`, `data-feasibility`, and `aria-*` selectors referenced in `tests/e2e/smoke.cjs` and `tests/e2e/extended.cjs` to lock a non-regression contract.
- **Files:** `apps/admin/app/globals.css`
- **Dependencies:** None.
- **Expected Outcomes:** Documented selector contract and clean CSS base.
- **Risks:** Breaking Playwright e2e text/role assertions if accessible labels or `tab`/`button` roles change.
- **Validation:** `npm run typecheck`, `npm test`, `npm run build:admin`.

### Phase 2 – Shared Admin Components (`apps/admin/components/`)
- **Tasks:**
  - Enhance `ui.tsx`: add `AdminTabs` (`underline` & `pills`), `FilterBar`, `Table` (`stickyHeader`, `maxHeight`, `stickyFirstCol`), and refine `UcChips`.
  - Refine `AdminShell.tsx`: compact avatar fallback below `sm:` so user role/identity isn't lost on narrow viewports; update `Demo` menu & `AccessRestricted` borders to `border-slate-200/85`.
  - Refine `ProposalCard.tsx`, `ProposalForm.tsx`, `records.tsx`, and `cards/DisputePanel.tsx` to `Panel`-consistent surfaces, `h-9` control parity, and `lg:` grid breakpoints.
- **Files:** `apps/admin/components/ui.tsx`, `AdminShell.tsx`, `ProposalCard.tsx`, `ProposalForm.tsx`, `records.tsx`, `cards/DisputePanel.tsx`.
- **Dependencies:** Phase 1.
- **Expected Outcomes:** 60%+ of visual inconsistencies across the app resolved at the shared component layer.
- **Risks:** `Table` `border-separate` changes must preserve existing `tr` `border-t-2` dividers in `LedgerTable` and row hover highlights across all consumers.
- **Validation:** `npm run typecheck`, `npm run build:admin`, spot-check `/`, `/audit`, `/access`, `/exceptions`.

### Phase 3 – High-Priority Screen Improvements
- **Tasks:**
  - **Exception Queue (`/exceptions` & `/exceptions/[id]`):** Adopt `AdminTabs`, `FilterBar`, sticky `Table` with `critical` row highlights and clean metadata sub-rows; refine `[id]` layout to `md:grid-cols-2 lg:grid-cols-3`, `Panel` cards, and grouped action hierarchy.
  - **Work Queue (`/work`):** Align 4 summary filter cards with `Stat` left-accent styling; wrap `UcChips` + `"only mine"` toggle in `FilterBar`; adopt `AdminTabs`; replace `border-amber-300` full-card outlines with `border-l-[3px] border-l-amber-500` and tabular `rounded-md` counters.
  - **Investigate (`/investigate`):** Fix asymmetric search card alignment (add matching label and `h-10` controls on both `Panel`s), upgrade transaction filter bar, add `DataProtectionNote`.
  - **Finance & Recon (`/finance`, `Reconciliation`, `Settlements`, `Ledger`, `Accounts`, `/accounts/[code]`):**
    - Render `TABS.subtitle` cleanly in `finance/page.tsx`; use `AdminTabs` `underline` for top level and `pills` for sub-tabs.
    - Fix `Ledger.tsx` 5-column filter bug (`FilterBar`), unify `Account balances` column widths, and add sticky headers/first columns to wide tables (`Accounts`, `Reconciliation`, `Ledger`, `Settlements`).
    - Fix `Safeguarding` `/branding?tab=rules` link, `grid-cols-1 sm:grid-cols-2 lg:grid-cols-4` KPIs, and `lg:grid-cols-2` calculation/outstanding alignment.
- **Files:** `apps/admin/app/exceptions/page.tsx`, `exceptions/[id]/page.tsx`, `work/page.tsx`, `investigate/page.tsx`, `finance/page.tsx`, `accounts/[code]/page.tsx`, `components/finance/{Accounts,Ledger,Reconciliation,Settlements}.tsx`.
- **Dependencies:** Phase 2.
- **Expected Outcomes:** Primary daily operational and financial workspaces meet enterprise density, scannability, and sticky-scroll standards.
- **Risks:** Sticky first columns + `colSpan` rows (`LedgerTable` multi-line journal rows) require careful `z-index` and solid background handling.
- **Validation:** `npm run typecheck`, `npm test`, `npm run build:admin`, Playwright checks for Exception retry, Maker-Checker, Safeguarding, Scheduled jobs, and Investigate ID gate.

### Phase 4 – Remaining Screen Refinement
- **Tasks:**
  - **Integrations (`/integrations`):** Adopt `AdminTabs`, remove double-padded `Card > Table` in `bank` tab (`Panel bodyClassName="p-0"`), enable `stickyHeader` on all 4 tabs, align `Stat` grid (`sm:grid-cols-2 lg:grid-cols-4`).
  - **Branding & Config (`/branding`, `BrandEditor`, `BusinessRules`, `Release`):** Adopt `AdminTabs`, `Panel`, `lg:` multi-column grids, clean toolbar for `BusinessRules`, non-crowded color rows in `BrandEditor`, and aligned `Release` version rows.
  - **Record Detail Pages (`customers/[id]`, `wallets/[id]`, `cards/[id]`, `transactions/[id]`):** Migrate to `Panel` and `lg:` responsive grids; fix `Wallet and VIBAN` `<dl>` button nesting; align `cards/[id]` KPI text length; standardize `wallets/[id]` and `customers/[id]` transaction search inputs.
  - **Simulator (`/simulator`) & Access (`access/page.tsx`):** Migrate `Simulator` to `Panel`, `lg:grid-cols-2`, footer-aligned buttons; switch `access/page.tsx` to shared `AdminTabs` and `FilterBar`, and ensure `draftBar` never crowds the `Demo` pill.
- **Files:** `integrations/page.tsx`, `branding/page.tsx`, `components/branding/*.tsx`, `customers/[id]/page.tsx`, `wallets/[id]/page.tsx`, `cards/[id]/page.tsx`, `transactions/[id]/page.tsx`, `simulator/page.tsx`, `access/page.tsx`.
- **Dependencies:** Phase 2.
- **Expected Outcomes:** 100% design consistency across every route in `apps/admin`.
- **Risks:** `branding?tab=rules` checkbox locator in `extended.cjs:488` relies on DOM nesting (`locator('..').locator('..').locator('input[type=checkbox]')`)—preserve the checkbox DOM structure in `BusinessRules.tsx`.
- **Validation:** Full `typecheck`, `npm test`, `npm run build:admin`, and Playwright selector verification.

### Phase 5 – Responsive & Interaction Validation
- **Tasks:**
  - Verify all routes across `1920px`, `1440px`, `1366px`, `1024px`, and `768px` (plus `390px` mobile width check from `smoke.cjs`) for zero horizontal page overflow, zero floating-button collisions, clean sticky header/column scrolling, keyboard tab/focus visibility, and role-based read-only states (`U-LINA`, `U-ARJUN`, `U-AISHA`, `U-SAMIR`, `U-MONA`).
- **Files:** All `apps/admin/**` routes.
- **Dependencies:** Phases 1–4.
- **Expected Outcomes:** Production-ready responsive enterprise admin console.
- **Risks:** Browser-specific sticky border quirks on `border-separate` tables.
- **Validation:** Complete verification suite (`typecheck`, `test`, `build:admin`, e2e smoke + extended checks).

---

## 10. File-Level Change Estimates

| File Path | Change Scope | Complexity | Phase |
|---|---|---|---|
| `apps/admin/app/globals.css` | Minor utility/scrollbar polish | Low | 1 |
| `apps/admin/components/ui.tsx` | Add `AdminTabs`, `FilterBar`; enhance `Table` (`stickyHeader`, `stickyFirstCol`), `UcChips`, `Stat` | Medium | 2 |
| `apps/admin/components/AdminShell.tsx` | Narrow-screen user avatar, `Demo` / `AccessRestricted` surface polish | Low | 2 |
| `apps/admin/components/ProposalCard.tsx` | `Panel` styling, `h-9` input + `size="sm"` button parity, `lg:grid-cols-3` | Low | 2 |
| `apps/admin/components/ProposalForm.tsx` | Form alignment & preview table divider polish | Low | 2 |
| `apps/admin/components/records.tsx` | `RecordGate` surface alignment | Low | 2 |
| `apps/admin/components/cards/DisputePanel.tsx` | Migrate `Card` → `Panel`, use `KV` | Low | 2 |
| `apps/admin/app/exceptions/page.tsx` | `AdminTabs`, `FilterBar`, sticky `Table`, `critical` row accents, clean metadata | Medium | 3 |
| `apps/admin/app/exceptions/[id]/page.tsx` | `Panel` migration, `lg:` grids, grouped action buttons | Low | 3 |
| `apps/admin/app/work/page.tsx` | `AdminTabs`, `FilterBar`, `Stat`-aligned category cards, `border-l-[3px]` work rows | Medium | 3 |
| `apps/admin/app/investigate/page.tsx` | Symmetrical search `Panel`s, `FilterBar`-style TXN filter, `DataProtectionNote` | Low | 3 |
| `apps/admin/app/finance/page.tsx` | `AdminTabs`, render `meta.subtitle` context | Low | 3 |
| `apps/admin/components/finance/Reconciliation.tsx` | Pill sub-tabs, sticky tables, `lg:` grids, `Panel` migration, `/branding?tab=rules` link | Medium | 3 |
| `apps/admin/components/finance/Settlements.tsx` | Section headers with counts, sticky `Table`s, `Panel` migration | Low | 3 |
| `apps/admin/components/finance/Ledger.tsx` | Fix 5-col filter bug (`FilterBar`), pill sub-tabs, aligned `balances` columns, sticky `LedgerTable` | Medium | 3 |
| `apps/admin/components/finance/Accounts.tsx` | Sticky `Table` (`stickyFirstCol`, `stickyHeader`), stack sub-info to reduce `minWidth` | Medium | 3 |
| `apps/admin/app/accounts/[code]/page.tsx` | `Panel` migration, responsive KPI grid (`xl:grid-cols-5`), sticky table | Low | 3 |
| `apps/admin/app/integrations/page.tsx` | `AdminTabs`, fix double-padded `bank` tables, sticky headers across 4 tabs | Low | 4 |
| `apps/admin/app/branding/page.tsx` & `components/branding/*.tsx` | `AdminTabs`, `Panel` migration, `lg:` grids, toolbar & row alignment (preserve e2e DOM in `BusinessRules`) | Medium | 4 |
| `apps/admin/app/customers/[id]/page.tsx` | `Panel` migration, fix `<dl>` button nesting, add TXN ID filter | Low | 4 |
| `apps/admin/app/wallets/[id]/page.tsx` | `Panel` migration, replace raw `<input>` with `inputCls` | Low | 4 |
| `apps/admin/app/cards/[id]/page.tsx` | `Panel` migration, `lg:` grid, concise KPI values, use `KV` | Low | 4 |
| `apps/admin/app/transactions/[id]/page.tsx` | `Panel` migration, `lg:` grids, consistent `space-y-4` spacing | Low | 4 |
| `apps/admin/app/simulator/page.tsx` | `Panel` migration, `lg:grid-cols-2`, footer-aligned buttons, remove nested borders | Low | 4 |
| `apps/admin/app/access/page.tsx` & `app/audit/page.tsx` | Switch `access` to shared `AdminTabs` & `FilterBar`; minor `draftBar` / reset polish | Low | 4 |

---

## 11. Functional Preservation Requirements

All implementation phases must preserve without modification:
1. **Zero edits outside `apps/admin/**`** (`packages/core/**`, `apps/mobile/**`, root `package.json`, and `tests/**` remain untouched).
2. **Engine & State Integrity:** All `useDemo()` reads (`state`, `rawState`), `dispatch(...)` payloads, `syncUrl(...)`, `exportCode()`, `importPayload(...)`, and `reset()` handlers stay identical.
3. **RBAC & Segregation of Duties:** Every `admin.can(...)`, `admin.sees(...)`, `admin.isUnlocked(...)`, `usePiiReveal(...)`, and maker-vs-checker disable rule remains strictly enforced.
4. **Routing & Query Params:** All URLs, redirects, and `?tab=`, `?view=`, `?item=`, `?id=`, `?t=`, `?mine=` search param bindings continue working unchanged.
5. **Test & Accessibility Selectors:** Preserve all `data-testid`, `data-nav`, `data-info`, `data-uc`, `data-work`, `data-work-type`, `data-product`, `data-feasibility`, `aria-label`, `aria-pressed`, `role="tab"`, and `role="tablist"` attributes—plus the DOM nesting around `"Cashback pending until purchase settles"` in `BusinessRules.tsx` used by `tests/e2e/extended.cjs:488`.

---

## 12. Testing & Validation Strategy

1. **Static & Build Verification (After Every Phase):**
   - `npm run typecheck` (must pass across `@wallet/core`, `@wallet/mobile`, `@wallet/admin`).
   - `npm run build:admin` (`next build` must compile and generate all 23 routes cleanly).
   - `npm test` (all 40 Vitest engine/governance/coverage tests must remain passing).
   - `git status --short` (verify zero changes outside `apps/admin/**`).
2. **Browser Functional Verification (Optional E2E & Manual Matrix):**
   - Run `tests/e2e/smoke.cjs` and `tests/e2e/extended.cjs` if Playwright + both servers are running, verifying 0 console/page errors and 100% pass on admin checks (ID-gated lookups, PII reveal, exception retry, maker-checker, card dispute, RBAC change request, branding approval, business rules, scheduled jobs, audit trail).
   - Manual / viewport matrix check at `1920px`, `1440px`, `1366px`, `1024px`, `768px`, and `390px`:
     - No unintended horizontal page scroll (`document.documentElement.scrollWidth <= window.innerWidth`).
     - Sticky headers stay aligned over scrolled table rows without text bleed-through.
     - Floating `Demo` button and sticky `draftBar` never obscure interactive controls.

---

## 13. Risks & Dependencies

- **Tailwind Preset Coupling:** `apps/admin/tailwind.config.js` extends `@wallet/core/tailwind-preset`. Replacing `shadow-card` and `border-surface-line` in `apps/admin` via explicit Tailwind utility classes (`border-slate-200/85`, `shadow-[0_1px_2px_rgba(15,23,42,0.03)]`) avoids touching the shared preset while preserving runtime white-label rebranding (`brand`, `brand-accent`, `brand-navy`, `brand-soft`, `--brand-font`).
- **E2E Selector Fragility in `BusinessRules.tsx`:** `extended.cjs:488` traverses parent elements (`locator('..').locator('..')`) from text to locate the checkbox. Keep the label text and two-level DOM container structure around rule inputs intact.
- **Sticky Table Z-Index & `border-separate`:** Converting `Table` in `ui.tsx` to `border-separate border-spacing-0` requires ensuring `<tr>` borders (`divide-y` does not apply reliably across cells in `border-separate`) are moved onto `<td>` (`border-b border-slate-100`) so row dividers render consistently across all 15+ table consumers.
- **Embedded `@wallet/core/ui` Views:** `HelpCenter`, `Timeline`, `JournalTable`, `HoldTable`, `PendingTable`, `MovementTable`, `TxnActions`, and `ToolDrawer` live inside `packages/core/src/ui/` and cannot be modified under strict `apps/admin/**` scope; only their surrounding `Panel` containers in `apps/admin` should be updated.

---

## 14. Final Acceptance Criteria

- [ ] Every screen and component in `apps/admin/**` adheres to the unified design standards (§6) with consistent `Panel`, `AdminTabs`, `FilterBar`, `Stat`, and `Table` primitives.
- [ ] Zero legacy `shadow-card` or unpinned wide-table regressions remain in `apps/admin/**`.
- [ ] `Investigate` dual-search cards, `Ledger` 4-item filter grid, `Finance` subtitle & 2-level tabs, and `Integrations` nested table padding are all resolved.
- [ ] Desktop (`1920px`, `1440px`), laptop (`1366px`, `1024px`), and tablet (`768px`) viewports display balanced multi-column layouts without broken grids, overlapping floating elements, or unexpected horizontal overflow.
- [ ] All RBAC rules, masked-PII gates, maker-checker workflows, filters, routes, and interactive controls operate identically to baseline.
- [ ] Zero files modified in `apps/mobile/**`, `packages/core/**`, or root configuration.
- [ ] `npm run typecheck`, `npm test`, and `npm run build:admin` pass with zero errors.
