# White-label Digital Wallet — Interactive Prototypes

Two interactive, client-presentation prototypes for the white-label digital wallet, aligned to the client safeguarding process:

| | Prototype | Folder | Local URL |
|---|---|---|---|
| **A** | Customer Mobile App (mobile-first, shown in a phone frame on desktop) | `apps/mobile` | http://localhost:3000 |
| **B** | Admin Web Panel (role-based console: dashboard, exception queue, work queue, ID-gated records incl. cards, finance & recon, audit, access control, branding, integrations) | `apps/admin` | http://localhost:3001 |

> **Everything is simulated.** No live bank, card scheme, gateway, UAE Pass or screening integration is called, no real money moves, no secrets or paid APIs are used. All customers, IBANs, card numbers and amounts are fictional. Both apps carry a small “Prototype” label, the *Demo* button and an *About this prototype* page in Help & info, and must not be presented as an approved production application.

**Design principles (this version):** screens carry only the text and buttons a customer or operator needs. Every explanation — customer help, fees and limits, and the technical detail (APIs, vendors, ledger, bank movement, reconciliation, error handling) — lives in **Help & info**, reached from the **ⓘ** button on each screen. Outside events (bank transfers in, shop and ATM payments, settlement files, card delivery, chargeback outcomes) are simulated from a small **Demo** button.

---

## 1. Quick start (local)

Requirements: **Node.js 18.18 to 24.x** (Node 22 or 24 recommended) and npm 9+.

```bash
npm install          # installs all workspaces (packages/core, apps/mobile, apps/admin)
npm run dev          # starts BOTH apps: mobile on :3000, admin on :3001
```

Or individually: `npm run dev:mobile` / `npm run dev:admin`.

Production build and start:

```bash
npm run build                          # builds both apps
npm run start:mobile                   # http://localhost:3000
npm run start:admin                    # http://localhost:3001
```

Tests:

```bash
npm test             # engine unit + coverage tests (vitest) — ledger balance, timings, idempotency, SoD, every action/outcome
npm run typecheck    # TypeScript across the three workspaces
npm run test:e2e     # optional browser smoke test (see §11)
```

---

## 2. Repository structure

```
packages/core/                 Shared code used by both apps (TypeScript source, no build step)
  src/config/brand.ts          ← WHITE-LABEL BRANDING (the only place the client brand is defined)
  src/config/business.ts       ← Partner banks, classifications, configurable business rules (awaiting items)
  src/engine/                  Deterministic simulation engine ("shared local demo service")
    types.ts, commands.ts      Data model and simulated events/commands
    accounts.ts                8 client bank accounts + proposed chart of accounts (codes not client-confirmed)
    clientProcess.ts           §2.2 money movements, quoted word for word (shown in the technical detail in Help & info)
    core.ts                    Double-entry ledger, holds, pending records, bank movements, exceptions, audit
    flows/uc1..uc6.ts          The six use-case journeys incl. edge cases and recovery
    flows/cards.ts             Card servicing: PIN, phone-wallet tokens, physical card, block & replace, ATM fees, disputes
    flows/onboarding.ts        Registration, UAE Pass (simulated), AML screening, wallet creation
    flows/ops.ts               Exception actions, maker-checker, reconciliation runs, configuration
    flows/admin.ts             Change requests (access, branding, business rules), mobile release, PII reveal, lookups, developer requests
    rbac.ts                    Roles, tabs and tasks (permissions) — enforced by the engine on every staff action
    pii.ts                     Personal-data masking: the admin panel only ever receives a masked copy of the data
    workQueue.ts               Every manual approval / manual task / automated approval / scheduled job per use case
    recon.ts                   Transaction matching, UC5 five-point match, bank mirror, safeguarding
    seed.ts                    The 19 seeded scenarios (+ extra pending/failed/reversed cases)
    sync.ts                    Event-log merge/encode for cross-app handoff
  src/tools/                   Technical catalog: 175 entries (104 steps + 71 edge cases); integration register of 39 entries
                               (bank: 10 API products + 2 webhooks · 14 vendor interfaces from 4 vendor services ·
                               2 partner-bank feeds · 10 internal); feasibility.ts — feasibility by journey
  src/help/content.ts          Help & info topics for both apps (customer help, fees/limits, “How it works” steps)
  src/ui/                      Shared React components (Help & info, 7-tab technical drawer, timeline, ledger tables…)
  src/store/                   Browser store (localStorage) shared by both apps
  test/                        vitest suites
apps/mobile/                   Prototype A (Next.js 15 App Router, Tailwind)
apps/admin/                    Prototype B (Next.js 15 App Router, Tailwind)
tests/e2e/smoke.cjs            Optional Playwright smoke test across both apps (105 checks)
tests/e2e/extended.cjs         Optional extended browser checks (20 checks)
```

Tech stack: **Next.js 15 + React 19 + TypeScript + Tailwind CSS 3**, npm workspaces. Icons: lucide-react. Compression for sync links: lz-string. No backend, database or environment secrets.

---

## 3. How the two apps share one transaction model

Both apps run the **same deterministic engine** over the **same seeded dataset**. Every user action (top-up, T+1 settlement, approval…) is recorded as a small simulated *event*; the state (transactions, ledger, bank records, exceptions, audit) is rebuilt from `seed + events`, so the same events always give the same IDs, balances and statuses.

* Each app stores its events in the browser (`localStorage`). Two tabs of the same app stay in sync automatically.
* **Admin → mobile:** *Demo › Open mobile app with this data* (also in Mobile app release) opens the customer app with the event log carried in the **URL hash** (never sent to a server).
* **Mobile → admin:** the customer app is end-user facing and **never links to the admin panel**. The presenter copies the **sync code** from the mobile *Demo* panel and pastes it in the admin *Demo › Paste sync code*.
* The receiving app merges the events, so both show **identical transaction IDs, amounts, statuses, ledger entries, bank movements, reconciliation results and exception history**.
* **Reset demo data** (both apps) restores the seeded scenarios, roles and branding. A reset starts a new “epoch”; the newer reset wins when the apps are next synced.

A pending item is never shown as settled in the other app unless that event was simulated — state only changes through events.

---

## 4. Deploy to Vercel (two independent projects)

Each app is deployed as its **own Vercel project** from the same Git repository (no secrets needed). Push the repository so that `package.json`, `package-lock.json`, `apps/` and `packages/` sit at the **top level** of the repository, then import it into Vercel **twice**.

Two configurations work. Both were checked with the Vercel CLI (`vercel build --prod`, CLI 63.1.2 — the same Next.js builder Vercel runs) and give the same routes, server functions and static files for each app. Pick one per project.

### Option A — Root Directory = repository root (use this if the Root Directory picker only offers the root)

| Setting | Project 1 — Customer Mobile App | Project 2 — Admin Web Panel |
|---|---|---|
| Root Directory | `./` (repository root) | `./` (repository root) |
| Framework Preset | **Next.js** — select it manually (Vercel suggests “Other” because the root `package.json` has no `next` dependency) | **Next.js** — select manually |
| Install Command (override on) | `npm ci` | `npm ci` |
| Build Command (override on) | `npm run build:mobile` | `npm run build:admin` |
| Output Directory (override on) | `apps/mobile/.next` | `apps/admin/.next` |
| Environment variable (optional) | none | `NEXT_PUBLIC_MOBILE_URL` = Project 1 production URL |

Where these come from: `npm ci` installs every workspace (`packages/core`, both apps) from the root `package-lock.json`; `build:mobile` / `build:admin` are root scripts that run `next build` in one workspace only; Next.js writes its build to `.next` inside that app folder. Node.js version: Vercel takes it from `engines` in the root `package.json` (`>=18.18 <25`, i.e. Node 24.x); builds were checked on Node 22 and Node 24.

Things that break this option (both reproduced with the Vercel CLI):
* Output Directory left empty → build fails with `NEXT_OUTPUT_DIR_MISSING` (Vercel looks for `.next` at the repository root).
* Framework Preset left as “Other” → the build “succeeds” but publishes the raw `.next` folder as static files with no server functions, so the site does not work.

In this option the `apps/*/vercel.json` files are not read (Vercel only reads `vercel.json` from the Root Directory). Do **not** add a `vercel.json` at the repository root — it would apply to both projects.

### Option B — Root Directory = the app folder

| Setting | Project 1 — Customer Mobile App | Project 2 — Admin Web Panel |
|---|---|---|
| Root Directory | `apps/mobile` | `apps/admin` |
| Include files outside the Root Directory | Enabled (default) | Enabled (default) |
| Framework Preset | Next.js (auto-detected) | Next.js (auto-detected) |
| Install Command | leave default — `apps/mobile/vercel.json` sets `cd ../.. && npm ci --no-audit --no-fund` | leave default — `apps/admin/vercel.json` sets the same |
| Build Command | leave default — `vercel.json` sets `npm run build` (`next build` for this app) | same |
| Output Directory | leave default (`.next`) | leave default (`.next`) |

In this option Node.js comes from the project’s *Node.js Version* setting (22.x or 24.x both build).

### Troubleshooting

* **The first build line names the wrong app.** Every build prints `[wallet] Building @wallet/mobile …` or `[wallet] Building @wallet/admin …` before compiling. If the mobile project builds `@wallet/admin`, its Root Directory or Build Command points at the admin app — fix it in that project’s *Settings → Build and Deployment*.
* **`Module not found: Can't resolve '@wallet/core'`** (or a `[wallet] BUILD STOPPED` message) means `packages/core` was not present during the build. Check that the Git repository shows `packages/core/package.json` and `packages/core/src/` at the top level next to `apps/`, and — if the Root Directory is an app folder — that “Include files outside the root directory in the Build Step” is enabled. Then redeploy.

### After both projects exist

1. Deploy both once and note each project’s **production** URL (assign stable domains under *Settings → Domains* if you like).
2. Set `NEXT_PUBLIC_MOBILE_URL` on the admin project to the mobile project’s production URL, then redeploy the admin project (“Open in Mobile App” is built with this value). The mobile app needs no variable — it never links to the admin panel.
3. Verify: open both production URLs, run the walkthrough below, and check that “Open in Mobile App” lands on the same customer and data.

Every push rebuilds both projects (they share one repository); that is expected because both depend on `packages/core`.

Notes: the URLs stay available only while the Vercel projects and account remain active. No production URLs are included here — deployment to Vercel servers was **not** performed from the build environment (no hosting account access).

### Environment variables

| App | Variable | Purpose | Default |
|---|---|---|---|
| admin | `NEXT_PUBLIC_MOBILE_URL` | Target of “Open in Mobile App” | `http://localhost:3000` |
| mobile | — | none (the customer app has no admin link) | — |

See `apps/*/.env.example`. No other configuration or secrets exist.

---

## 5. Presentation walkthrough (≈20 minutes)

The small **Demo** button (right edge of the phone, bottom-right of the admin panel) holds everything that is not part of the product: switch customer or staff user, choose the *next result* of a customer action (e.g. card declined, transfer timeout, UAE Pass failed), simulate outside events, move time forward (T+1, T+2, refunds), copy/paste the sync code and reset. Every **ⓘ** opens Help & info for that screen; *How it works* opens the 7-tab technical detail for each step.

**Customer mobile app**
1. **Onboarding** — *Create account* → details → *Continue with UAE Pass* → *Approve* → screening runs by itself → *Your wallet is ready*: account number (IBAN) and **virtual Visa card are created together** → *Set card PIN*.
2. **Privacy** — Sign in (*Use a demo account* → **Layla Al Mansouri**, or mobile `+971 50 123 4410` + password **`demo1234`**). Available, total, on-hold and pending balances stay `AED ••••••` until the eye + password; they hide again after 60 seconds or when the app is left.
3. **Home** — *Add money* (card **UC1** or bank transfer **UC2**), *Send* (to a wallet **UC6** or a bank account **UC3**), *Receive* (my QR code), *Card* (**UC5**) and the **Cashback** tile (**UC4**). Activity is the top-right clock.
4. **Card (UC5 + card servicing)** — show details (password), freeze/unfreeze, change PIN, add to Apple Pay / Google Pay / Samsung Pay, physical card (fee, tracker, activate), limits, settings (online, abroad, contactless, ATM), block & replace.
5. **Card payments are merchant-initiated** — *Demo › Merchant charges the card* → the payment appears as *Pending* (hold, no Safeguard movement) → *Move time forward* T+1 → T+2 file → routing. *Demo › ATM* shows a withdrawal plus the ATM fee.
6. **Refunds and disputes** — *Demo › Move time forward › refund* for a settled payment; or open a payment → *Raise a dispute* (90-day window) → status *Under review*.
7. Copy the **sync code** from *Demo*.

**Admin web panel**
8. *Demo › Paste sync code*. You are **Samir Aziz, Head of Operations** — switch staff in *Demo* to show how each role sees different tabs.
9. **Dashboard** — UC filters, *Waiting for you*, safeguarding position. No personal data.
10. **Exception Queue** — filter by UC / transaction ID; *Transfer API timeout* → *Retry* (never resend); *Unmapped VIBAN credit* → propose → own approval blocked → approve as **Priya**.
11. **Card disputes (maker-checker)** — as **Aisha** open *Work Queue › Card disputes — review* → propose *Raise chargeback* → as **Priya** approve → *Raised with Visa*; the outcome comes from *Simulator › Card servicing* (won = credit through the refund file).
12. **Investigate** — exact IDs only: `TXN-S058`, `CUS-1001`, **`CRD-1001`** (card record: status, PIN set, tokens, physical card, limits/usage, authorizations with decline reasons, disputes — never PAN or PIN). As **Arjun (Support)** reveal personal data with a reason, or block a card on the customer’s request.
13. **Work Queue**, **Finance & Recon**, **Access Control**, **Branding & Config** (incl. card fees and limits as business rules), **Audit Trail** — as before.
14. **Integrations** — *Feasibility by journey* (bank APIs, vendor services, partner feeds, verdict), 10 / 10 bank APIs and 2 / 2 webhooks used, 4 vendor services.

---

## 6. Seeded demo data (fictional)

12 customers (e.g. Layla Al Mansouri `CUS-1001`/`WAL-100001`, Omar Siddiqui `WAL-100002`, Sara Thomas `WAL-100003`, Rahul Menon — screening manual review, Fatima Al Zahra — screening pending, Noura Saeed — rejected, Daniel Brooks — inactive wallet, Marco Bianchi — cannot receive, Ahmed Yousef — closed VIBAN, Hessa Al Ketbi, Grace Okafor, Yusuf Karim — UAE Pass failed).

| # | Scenario (§24) | Where |
|---|---|---|
| 1 | Card top-up credited T+0, acquirer settlement pending (T+1) | `TXN-S058` |
| 2 | Card top-up settled T+1 net of MDR; Operational covers Pre-fund gap | `TXN-S024` |
| 3 | Matched VIBAN top-up | `TXN-S021` |
| 4 | Unmapped VIBAN credit in suspense | `TXN-S056`, exception `EXC-S056-8` |
| 5 | External IBAN transfer, Pre-fund refilled T+1 | `TXN-S025` |
| 6 | Transfer timeout awaiting status enquiry | `TXN-S064`, `EXC-S064-5` |
| 7 | Cashback granted & funded / still pending / clawed back after refund | `TXN-S016` / `TXN-S069-CB` / `TXN-S007-CB` |
| 8 | Visa purchase with active hold (before T+2) | `TXN-S069` |
| 9 | Domestic Visa purchase settled via FAB Settlement | `TXN-S003` |
| 10 | International purchase auto-debited from the dedicated account | `TXN-S013` |
| 11 | Domestic partial refund waiting for FAB credit (not yet credited) | `TXN-S018` |
| 12 | International refund completed, customer credited after Safeguard | `TXN-S027` |
| 13 | Successful P2P (no bank movement) | `TXN-S057` |
| 14 | Duplicate webhook ignored | `TXN-S035`, `EXC-S036-2` |
| 15 | Acquirer settlement mismatch (proposal rejected by checker) | `TXN-S046`, `MC-S077` |
| 16 | FAB settlement missing | `TXN-S029`, `EXC-S050-3` |
| 17 | Month-end Visa fee debit from Operational | `TXN-S002` |
| 18 | Bank mirror mismatch (bank charge, proposal pending checker) | Operational `1140`, `EXC-S072-1`, `MC-S079` |
| 19 | Safeguarding shortfall requiring review | `EXC-S073-1`, review `SGR-S074` |

Open any of these in the admin panel through **Investigate** (exact ID). Exceptions (`EXC-…`) and proposals open from the Exception Queue.

Card servicing seeds: Layla’s card `CRD-1001` has a physical card (activated) and Apple Pay; an ATM withdrawal with the AED 2 other-UAE-ATM fee (`TXN-S080`, fee `TXN-S080-FEE`); a dispute *Under review* on `TXN-S013` (`DSP-S081`); Omar’s physical card `CRD-1002` is *dispatched* and his dispute on `TXN-S029` (`DSP-S082`) is waiting for a checker.

Also seeded: declined top-up, capture-pending top-up, transfer rejected, transfer returned by beneficiary bank, hold reversed, declined purchase (insufficient balance), P2P held for review, P2P reversed, two concurrent P2P requests (second rejected by balance lock), cashback not eligible, closed-VIBAN credit returned to sender (approved maker-checker `MC-S075`).

---

## 7. Use cases, journeys and edge cases

Each journey has its own screens; each step and edge case has a technical entry in Help & info (*How it works*). Edge cases are triggered from **Demo › Next result of customer actions**, **Demo › Outside events** and **Demo › Move time forward** (mobile), or the admin **Simulator** / transaction actions.

| Use case | Mobile journey | Edge cases (trigger) |
|---|---|---|
| Onboarding | *Create account* → UAE Pass → screening → wallet + IBAN + virtual card → PIN | UAE Pass failed / cancelled, screening pending / possible match / rejected |
| UC1 Card top-up | *Add money › Debit or credit card* | declined, 3DS failed/cancelled, capture pending/failed, gateway timeout, double tap, credit missing; settlement missing/late/mismatch, MDR top-up missing, duplicate report, chargeback (admin) |
| UC2 VIBAN top-up | *Add money › Bank transfer* (IBAN to share) | unknown/closed VIBAN, missing reference, wrong amount/currency, duplicate/late notification, credit missing, sweep unconfirmed, return to sender (maker-checker) |
| UC3 Transfer to IBAN | *Send › To a bank account* | invalid IBAN, screening pending/rejected, cooling-off, insufficient balance, rejected, API timeout (status query — never resend), double tap, accepted but unconfirmed, returned later, fee mismatch |
| UC4 Cashback | *Cashback* tile / *Rewards* tab | not eligible, duplicate trigger, calculation mismatch, wallet credit failed, Operational too low, refund while pending, clawback (incl. larger than balance) |
| UC5 Card purchase & refund | Merchant-initiated (*Demo*) → shows in *Activity*; refunds from the merchant; *Raise a dispute* on a payment | declined (controls, frozen, blocked, limits, balance, not in phone wallet), timeout, duplicate authorization, hold expiry/reversal, file missing/late, settled ≠ authorized, misrouted, FAB missing/late/duplicate, refund without purchase / larger / duplicate, interchange mismatch |
| Card servicing | *Card* tab | details behind password, freeze, PIN, phone wallets, physical card (fee, tracker, activation), ATM (fee by location, balance enquiry), limits (per transaction / day / month), block & replace (now or later), dispute → maker-checker → chargeback won / lost |
| UC6 P2P | *Send › To a wallet* (name, mobile or **QR scan**); *Receive* shows my QR | invalid/inactive recipient, cannot receive, insufficient balance, limits, double tap, concurrent requests, posting failure, timeout, reversal, held for review |

Client timings follow §2.2 exactly (T+0, T+1, T+2, after T+2, T+5 as an example point, T+2 and T+1 after that). The Bank Movement tab quotes the client movement word for word.

### Card servicing — what was added and why

Modelled on how a UAE bank’s wallet card works (virtual first, card spends the wallet balance): request/PIN, change PIN, physical card (fee, 3–5 working days), ATM withdrawal and balance enquiry fees by location, per-transaction / daily / monthly limits, Apple Pay / Google Pay / Samsung Pay, QR code to receive money, transaction history with a card filter, block & replace (permanent; replacement now or later), temporary freeze, disputes (90 days; investigation up to 180 days) and the fee table. **All reference values are configurable business rules awaiting client confirmation** (Branding & Config › Business rules › *UC5 Card*).

Every card-servicing step runs through the **Visa issuer processor** (vendor): card management, secure card-details view, PIN, Visa token service, card bureau, authorizations, settlement/refund files and Visa disputes. Card fees are posted Dr 2100 wallet / Cr 4100 fee income and swept Safeguard → Operational through the **Transfers** API. ATM cash uses the Visa card — the bank’s *Cardless Cash* product is not used.

---

## 8. Labels, assumptions and configuration

Every item is classified: *Confirmed in client documentation · Existing external API — integration pending · Proposed vendor integration · Internal platform service to be developed · Business rule awaiting client confirmation · Illustrative simulation only.*

Items shown as **“Business rule awaiting client confirmation”** (configurable in Admin › Branding & Config › Business rules — requested by a Platform Administrator, approved by the Head of Operations — defined in `packages/core/src/config/business.ts`):

* UC1 Operational covering the Pre-fund (MDR) gap at T+1.
* UC3 fee name — shown as “Transfer fee (name to be confirmed)” (the client document calls it “Tabby fees”); fee amount illustrative.
* UC4 pending state and clawback (both built as working flows).
* UC5 settlement/refund currencies, FAB Settlement Account ownership and data feed, identity of the dedicated international settlement account, domestic/international rule; provisional hold on unknown authorization; hold expiry.
* Safeguarding methodology — accounts counted as safeguarded (default **Safeguard only**) and pending liabilities included (default 2110 Transfer in transit).
* Card limits, card and ATM fees, dispute window and false-chargeback fee (reference values from a UAE bank wallet card).
* UC6 P2P limits, fees, screening/review threshold and reversal rules; chargeback handling; return-to-sender/fee treatment on returned transfers; Operational interchange-return amount and the assumption that Visa refunds arrive net of interchange.

Illustrative values: MDR 2%, interchange 0.5%, cashback 1%, Visa fee AED 1,850, opening balances, FX rates.

**APIs and vendors:** see §9. Bank API and webhook names come from the bank’s API Souq catalogue (screenshots supplied by the project team); every endpoint, method and payload is marked **“requires confirmation”**; gateway, acquirer, issuer processor and screening provider names are “to be confirmed”. No integration is claimed as live.

**Ledger:** proposed account codes (1100–1170 bank mirrors, 1200/1210 receivables, 2100 wallets, 2105–2500 clearing/payables/suspense, 4100/4200 income, 5100–5300 expenses) are labelled “proposed — not client-confirmed”; `3000` (simulation opening balances) and `5900` (approved write-offs, code to be confirmed) are additions for the simulation. Journals are double-entry, append-only and balance by currency; corrections only via reversal/adjustment entries. Holds and pending (awaiting bank confirmation) records are separate from posted entries. Bank mirror postings happen only when a (simulated) bank account-transaction record confirms the movement.

**Maker-checker:** every ledger adjustment, safeguarding sign-off, access change, branding change and business-rule change needs a second person. The maker can never approve their own item, and an approver can never approve a change to their own access — both are blocked by the engine and audited. Statuses: Draft · Pending Checker Approval · Approved · Rejected · Resubmitted. Approval posts only to the simulated ledger. Roles and users: §10.

---

## 9. Admin panel structure, data protection and integrations

### Tabs and why each exists

| Tab | Why it exists | Personal data |
|---|---|---|
| Dashboard | Single overview: volumes, exceptions, approvals and safeguarding by use case (UC1–UC6 filters), “waiting for you”, open-by-ID box | none |
| Exception Queue | Primary operations workspace; filters by use case, severity, status, transaction ID; maker-checker approvals inline (*Awaiting approval*, *Decided*) | none |
| Work Queue | Every manual approval (10), manual task (10), automated approval (11) and scheduled job (11) across onboarding, UC1–UC6, card servicing and operations, with owner role and live items; jobs can be run | none |
| Investigate | Transaction, wallet, customer and **card** records open **only after the exact ID is entered**; a customer’s transactions can be filtered by UC1–UC6 and transaction ID | masked; audited reveal |
| Finance & Recon | Regulatory: reconciliation, safeguarding, settlements, ledger, bank & settlement accounts | none |
| Audit Trail | Admin-panel (desktop) actions only — lookups, reveals, blocked attempts, approvals, releases | none |
| Access Control | Role-based access: tabs and tasks per role, users, change requests | staff only |
| Branding & Config | White-label fonts/colours/app names for admin and the mobile app, mobile release, business rules, developer contact | none |
| Integrations | Feasibility by journey, bank APIs and webhooks usage check, vendor and internal services, per-use-case matrix | none |

The *Simulator* is a presenter tool under the **Demo** button (with staff switch, sync and reset); it is not a console tab. **Help & info** (ⓘ in the header and next to every page title) holds the explanations that used to be on the pages.

### What was merged or removed (nothing in the engine was deleted)

| Previous tab | Now |
|---|---|
| Customers & KYC (list) | Removed as a browsable list → **Investigate** (by ID); KYC decisions on the customer record; pending KYC in the Work Queue |
| Wallets (list) | Removed as a list → **Investigate** (by ID) → wallet record |
| Transaction monitoring (list) | Removed as a list → **Investigate** (by ID); counts by use case on the Dashboard |
| Maker-checker approvals | Merged into **Exception Queue › Awaiting approval / Decided** and the **Work Queue** |
| Ledger explorer · Bank & settlement accounts · Reconciliation centre · Settlement tracking | Merged into **Finance & Recon** (sub-tabs) |
| Configuration & branding | **Branding & Config** (now editable, with approval and mobile release) |
| Simulator | **Demo** menu (presenter only) |
| Dashboard “failed or unknown-status transactions” list | Replaced by counts per use case (no transaction list on the dashboard) |
| Audit trail “Surface” filter and mobile/customer entries | Removed — the audit view lists desktop actions only (customer steps stay on each transaction timeline) |
| Mobile: “Open in Admin Panel” buttons, recent-activity list and notifications preview on Home | Removed — activity is the top-right button; notifications stay behind the bell; data moves to the admin by sync code |
| Per-step 🔧 wrench buttons, page subtitles and explanatory notes (both apps) | Moved into **Help & info** (ⓘ). The 7-tab technical detail is unchanged and opens from *How it works* |
| Mobile presenter panel and violet “Presenter” boxes on screens; *Pay with card*; *Request a refund* | Replaced by the small **Demo** button (next results, outside events, move time forward). Card payments and refunds are merchant-initiated, as in production |
| Admin header user selector, “Demo controls” button, footer and banner | Staff switch moved into **Demo**; header keeps search, Help, Contact developer and the signed-in user |

Old URLs (`/customers`, `/wallets`, `/transactions`, `/approvals`, `/ledger`, `/accounts`, `/reconciliation`, `/settlements`, `/configuration`) redirect to the new place.

### Data protection

* The admin panel never receives raw personal data: the store hands it a **masked copy** (names, emails, mobiles, IBANs/VIBANs, card-holder names, counterparty names in free text, audit details and result messages).
* No browsable lists of customers, wallets or transactions; records open only by exact ID (also when a direct URL is used — a gate asks for the ID). Every lookup is audited.
* **Reveal** is limited to roles with *Reveal personal data* (Compliance, Support), requires a reason, lasts 2 minutes and is audited.
* Mobile app: balances (total, available, on hold, pending, cashback) are hidden until the customer re-enters the password (simulated; demo password `demo1234`).

### Integrations — the bank’s 10 APIs and 2 webhooks

| API Souq product | Domain | Used for |
|---|---|---|
| Account Balance Inquiry | Account Services | Safeguarding calculation, bank-mirror recon, Operational balance check (UC4) |
| Account Details Inquiry | Account Services | Verify client account details; safeguarding review evidence |
| Account Transactions | Account Services | Confirm every bank movement; bank mirror (UC1–UC5) |
| Inward Transaction | Account Services | Sender details for VIBAN credits (UC2) and acquirer settlement credits (UC1) |
| Beneficiary Validation | Payment Services | Beneficiary name check before saving (UC3) |
| Payment Tracker | Payment Services | Status query for unknown transfers / late credits — never resend (UC2, UC3) |
| Transfers | Payment Services | Outgoing transfer (UC3), return to sender (UC2), own-account sweeps (UC1–UC5, to be confirmed) |
| IBAN Format Validation | Information Services | Beneficiary IBAN check (UC3) |
| Reference Data | Information Services | Purpose codes, countries (UC3) |
| Virtual Accounts | Collection Services | Create/manage the wallet VIBAN (onboarding, UC2) |
| **Webhook:** Transfer Status Notification | Real time WebHooks | Final status of transfers (UC3) |
| **Webhook:** Virtual Account Credit Notification | Real time WebHooks | VIBAN credited → match and credit wallet; duplicate check on VAMReferenceNumber (UC2) |

Vendor service integrations — **four vendor services**: card gateway / acquirer (UC1); **Visa issuer processor** (authorization, card management, secure card details, PIN, Visa token service, physical card bureau, settlement and refund files, disputes); UAE Pass; AML/sanctions screening. Partner-bank feeds to be confirmed: FAB Settlement Account feed, dedicated international settlement account statement. **Everything else is an internal platform service.** Other API Souq products (WPS, cross-border settlements, VAT, cardless cash, cheques, direct debit, trade finance, lending, FX, cardless-cash webhook) are listed in the register as *not used* with the reason. A unit test fails if any of the 10 APIs or 2 webhooks is not used by a use-case step.

## 10. Roles and tasks (RBAC)

| Role | Fictional user(s) | Tabs | Tasks |
|---|---|---|---|
| Operations Maker | Aisha Rahman | Dashboard, Exceptions, Work, Investigate, Finance, Integrations | Work exceptions, propose adjustments, run jobs, card servicing, review card disputes (maker) |
| Operations Checker | Youssef Haddad, Priya Nair | + Audit | Approve adjustments, safeguarding review and card dispute decisions |
| Compliance Officer (KYC/AML) | Reem Al Hashimi | Dashboard, Exceptions, Work, Investigate, Audit | KYC and screening decisions, beneficiary screening, held-P2P review, restrict wallets/cards, reveal personal data |
| Finance & Reconciliation Analyst | Khalid Mansoori | Dashboard, Exceptions, Work, Investigate, Finance, Integrations | Run reconciliations and jobs, prepare safeguarding review, propose adjustments |
| Customer Support Agent | Arjun Pillai | Dashboard, Exceptions, Investigate | Reveal personal data (reason, audited); block a card on the customer’s request |
| Internal Auditor | Lina Farouk | All (read-only) | None |
| Platform Administrator | Mona Khalil | Dashboard, Work, Audit, Access, Branding, Integrations | Request access, branding and business-rule changes; deploy approved branding to the mobile app |
| Head of Operations (approver) | Samir Aziz | All | Approve adjustments, safeguarding, access, branding and rules; also a maker — never on own items |

Permissions are data (Admin › Access Control) and are enforced by the engine on every staff action, not only by hiding buttons. Safeguards: an access change that would leave nobody to request or approve access changes is rejected; approvers cannot approve changes to their own access.

---

## 11. Testing performed

* `npm test` — 40 vitest tests, incl. **card servicing** (seeded ATM fee, token, physical card and disputes; frozen card declines; per-transaction limit; ATM fee leaves Safeguard without changing the safeguarding position; physical card fee charged once and lifecycle; block & replace with tokens removed and physical replacement; dispute four-eyes rule, chargeback won → refund path; duplicate dispute and role checks; every card step maps to a registered interface in one of the four vendor services) and: seed integrity (19 scenarios, balanced journals, no negative wallets, expected safeguarding shortfall and Operational mirror variance), client rules (UC1 MDR gap, UC5 no Safeguard movement before T+2, P2P without bank movement, invalid IBAN), sync merge, tool-drawer completeness, an **exhaustive simulation sweep** (every action/outcome on every seeded transaction, every scenario 3 levels deep, every exception retry/proposal/approval), and **governance**: role permissions blocked and audited, maker cannot approve, own-approval blocked, access change approval / own-access block / lock-out prevention / deactivated user, branding request → approval → mobile deploy → rollback, unreadable colours rejected, personal data absent from every masked collection, reveal needs permission and reason, every work item has a tool entry and no personal data, every scheduled job keeps the ledger balanced, and all 10 bank APIs + 2 webhooks used.
* `next build` for both apps (TypeScript checked); Vercel CLI 63.1.2 `vercel build --prod` re-run on this version from a clean copy: mobile with Root Directory `apps/mobile` (Option B) and admin with Root Directory = repository root (Option A) — both “Build completed successfully”. Build settings are unchanged.
* `tests/e2e/smoke.cjs` (Playwright, Chromium): **105 checks** — welcome screen without explanatory text; no wrench buttons and an ⓘ on every screen in both apps; card servicing (freeze → decline, details behind password, Google Pay, limits, PIN change, international ATM fee, dispute); merchant-initiated UC5 with T+1/T+2/routing and refund; QR scan; Help & info topics and technical detail; admin card record, support blocking a card, card-dispute maker-checker, feasibility tab with 4 vendor services; onboarding; mobile balances hidden until password (wrong password stays hidden, hidden again after leaving); all six use cases reachable from Home; activity via top-right button; cashback screen; no admin links in the mobile app; UC1/UC3/UC5/UC6/UC2/UC4 flows; mobile → admin by sync code; 9 tabs for Head of Operations; dashboard UC filter; exception queue without customer names, UC and transaction-ID filters; every admin page and every merged-route redirect; Investigate exact-ID only, gated direct URLs, masked customer record, audited reveal by Support; role-restricted tabs; maker-checker with SoD block, reject, resubmit, approve; access change approved by a second user; branding request → approval (admin re-themed) → deploy → visible in the mobile app; business-rule change via approval; work-queue job; integrations 10/10 + 2/2; contact developer; desktop-only audit trail with lookups, reveals, approvals, releases and SoD blocks — zero console errors.
* `tests/e2e/extended.cjs`: **20 checks** — physical card ordered → dispatched → delivered → activated, frozen card cannot order, block & replace with physical replacement, status-query retry, KYC only by Compliance, safeguarding sign-off, VIBAN sweep retry, safeguarding recalculation, UC5 jobs to end of purchase cycle with linked cashback release, simulator, ledger tabs, integration matrix, auditor read-only, held P2P in Compliance’s work queue, unmapped VIBAN, frozen card, cashback detail, profile — zero console errors.
* Layout checked at 390 px width (no horizontal page scroll) for the admin tabs and the mobile app.

To run the browser tests: start both apps, then `npm i --no-save playwright && npx playwright install chromium && npm run test:e2e && npm run test:e2e:extended`.

---

## 12. White-label branding

* **In the admin panel** (*Branding & Config*): mobile app name, admin console name, five colours (with live preview and a contrast check) and the font (system stacks or web fonts loaded on demand, incl. Arabic-capable Cairo). A Platform Administrator submits; the Head of Operations approves; the approved version re-themes the admin panel at once. *Mobile app release* deploys a version to the associated mobile app (simulated build → checks → release) or rolls back; the mobile app shows the deployed version.
* **Defaults** live in `packages/core/src/config/brand.ts` (client name, disclaimer, currency display, initial colours/font). The **logo** is still a file: replace `apps/*/public/brand/logo.svg` and `favicon.svg` (a neutral placeholder is used because the official logo was not supplied).
* The engine, ledger, reconciliation and rules never depend on branding.

---

## 13. Known limitations / not done

* **No deployment performed** and therefore no production URLs — follow §4. The Vercel settings were verified with the Vercel CLI’s local build (same builder), but not on Vercel’s servers.
* State is **per browser** (localStorage) and moves between the apps through “Open in Mobile App” (admin → mobile) or sync codes (mobile → admin) — there is no server-side shared database (by design: no secrets, no paid services). Branding deployed in the admin panel reaches a mobile browser only through that sync.
* Authentication is simulated: admin users are switched in the *Demo* menu; the mobile balance password is a demo value. Masking and permissions are enforced in the browser engine — a production build would enforce them on the server.
* Mobile release is simulated (no real app-store or hosting pipeline); the support channel behind *Contact developer* is to be confirmed.
* No API documentation was supplied — bank API names come from the API Souq catalogue screenshots, all endpoints/payloads are “requires confirmation”; diagrams and the official logo were not supplied.
* Simulated timings are labelled business dates (T, T+1, …); the simulation advances them on demand rather than in real time. Calendar days are used (business-day calendar to be confirmed).
* Card servicing (PIN, tokens, physical card, ATM, disputes/chargebacks) is modelled on a UAE bank wallet card and runs through a simulated issuer processor; FX conversion and fee values are illustrative until confirmed. The card number shown behind the password is a fictional demo number — production would use the processor’s PCI-compliant secure view.
* Accessibility: semantic markup, labels and keyboard-closable dialogs are in place; a formal accessibility audit was not performed.
