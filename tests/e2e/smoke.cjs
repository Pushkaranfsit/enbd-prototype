/**
 * End-to-end smoke test across both prototypes (optional — not needed to build or deploy).
 * Prerequisites: both apps running (npm run build && npm run start:mobile / start:admin),
 * then: npm i --no-save playwright && npx playwright install chromium && node tests/e2e/smoke.cjs
 * Override URLs with MOBILE_URL / ADMIN_URL. Each run uses a fresh browser profile (fresh demo data).
 */
const { chromium } = require('playwright');

const M = process.env.MOBILE_URL || 'http://localhost:3000';
const A = process.env.ADMIN_URL || 'http://localhost:3001';
const SHOT = require('node:path').join(__dirname, 'screenshots') + '/';
require('node:fs').mkdirSync(SHOT, { recursive: true });
const results = [];
const errors = [];
function check(name, cond, extra = '') {
  results.push({ name, ok: !!cond, extra });
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name} ${extra}`);
}
function watch(page, label) {
  page.on('pageerror', (e) => errors.push(`${label} pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`${label} console: ${m.text()}`);
  });
}
const money = (s) => Number(String(s).replace(/[^0-9.\-−]/g, '').replace('−', '-'));
const PASSWORD = 'demo1234';
const CUSTOMER_NAMES = ['Layla Al Mansouri', 'Omar Siddiqui', 'Sara Thomas', 'Rahul Menon', 'Fatima Al Zahra', 'Daniel Brooks', 'Noura Saeed', 'Ahmed Yousef', 'Hessa Al Ketbi', 'Marco Bianchi', 'Yusuf Karim', 'Grace Okafor', 'Mariam Haddad', 'Ravi Kumar'];

async function unlock(page) {
  await page.waitForSelector('[data-testid="balance-total"]');
  if ((await page.getAttribute('[data-testid="balance-total"]', 'data-hidden')) === null) return;
  await page.click('[data-testid="balance-toggle"]');
  await page.fill('[data-testid="password-input"]', PASSWORD);
  await page.click('[data-testid="password-ok"]');
  await page.waitForTimeout(150);
}

async function balances(page) {
  await page.goto(M + '/home');
  await unlock(page);
  return { total: money(await page.textContent('[data-testid="balance-total"]')), available: money(await page.textContent('[data-testid="balance-available"]')) };
}

/** Opens the mobile demo panel, runs fn, closes it. */
async function demo(page, fn) {
  await page.click('[data-testid="demo-button"]');
  await page.waitForSelector('aside[aria-label="Demo controls"]');
  await fn(page.locator('aside[aria-label="Demo controls"]'));
  await page.waitForTimeout(200);
  if (await page.locator('button[aria-label="Close demo controls"]').count()) await page.click('button[aria-label="Close demo controls"]');
}

async function asUser(a, id) {
  await a.click('[data-testid="demo-controls"]');
  await a.selectOption('[data-testid="admin-user"]', id);
  await a.click('[data-testid="demo-controls"]');
  await a.waitForTimeout(150);
}

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: M });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: A });
  const page = await ctx.newPage();
  watch(page, 'mobile');

  // ---------------------------------------------------------------- loading + onboarding
  await page.goto(M + '/');
  await page.waitForSelector('[data-testid="create-account"]');
  const welcome = await page.locator('#phone-scroll').innerText();
  check('welcome screen has no explanatory text', welcome.split(/\s+/).filter(Boolean).length <= 8, JSON.stringify(welcome));
  await page.click('[data-testid="create-account"]');
  await page.waitForSelector('[data-testid="reg-submit"]');
  await page.click('[data-testid="reg-submit"]');
  check('registration shows validation errors', (await page.locator('text=Valid email address').count()) > 0);
  await page.fill('[data-testid="reg-name"]', 'Test Presenter');
  await page.fill('[data-testid="reg-mobile"]', '+971 50 555 1234');
  await page.fill('[data-testid="reg-email"]', 'presenter@example.com');
  await page.check('[data-testid="reg-terms"]');
  await page.click('[data-testid="reg-submit"]');
  await page.click('[data-testid="start-uaepass"]');
  await page.click('[data-testid="uaepass-approve"]');
  await page.waitForSelector('[data-testid="onb-ready"]', { timeout: 10000 });
  check('onboarding creates wallet, IBAN and virtual card', (await page.locator('[data-testid="card-face"]').count()) === 1);
  await page.click('[data-testid="onb-home"]');
  await page.waitForSelector('[data-testid="balance-total"]');
  check('balances hidden until password', (await page.textContent('[data-testid="balance-total"]')).includes('••••'));
  await unlock(page);
  check('new wallet starts at zero after password', (await page.textContent('[data-testid="balance-total"]')).includes('0.00'));

  // ---------------------------------------------------------------- sign-in, privacy, home layout
  await page.goto(M + '/signin');
  await page.fill('[data-testid="signin-mobile"]', '+971 50 123 4410');
  await page.fill('[data-testid="signin-password"]', PASSWORD);
  await page.click('[data-testid="signin-submit"]');
  await page.waitForSelector('[data-testid="balance-total"]');
  check('sign-in with mobile number and password', page.url().endsWith('/home'));
  const hiddenTexts = await Promise.all(['balance-total', 'balance-available', 'balance-holds', 'balance-pending'].map((t) => page.textContent(`[data-testid="${t}"]`)));
  check('total, available, on hold and pending all hidden', hiddenTexts.every((t) => t.includes('••••')));
  await page.click('[data-testid="balance-toggle"]');
  await page.fill('[data-testid="password-input"]', 'wrong');
  await page.click('[data-testid="password-ok"]');
  check('wrong password keeps balances hidden', (await page.locator('text=Incorrect password').count()) > 0 && (await page.textContent('[data-testid="balance-total"]')).includes('••••'));
  await page.fill('[data-testid="password-input"]', PASSWORD);
  await page.click('[data-testid="password-ok"]');
  check('correct password shows balances', !(await page.textContent('[data-testid="balance-total"]')).includes('••••'));
  await page.reload();
  await page.waitForSelector('[data-testid="balance-total"]');
  check('balances hide again after leaving', (await page.textContent('[data-testid="balance-total"]')).includes('••••'));
  check('home quick actions: add, send, receive, card + cashback tile', (await Promise.all(['qa-add', 'qa-send', 'qa-receive', 'qa-card', 'qa-UC4'].map((t) => page.locator(`[data-testid="${t}"]`).count()))).every((n) => n === 1));
  await page.goto(M + '/add-money');
  await page.waitForSelector('[data-testid="add-card"]');
  check('add money offers card (UC1) and bank transfer (UC2)', (await page.locator('[data-testid="add-card"]').count()) === 1 && (await page.locator('[data-testid="add-bank"]').count()) === 1);
  await page.goto(M + '/send');
  check('send offers wallet (UC6) and bank (UC3)', (await page.locator('[data-testid="send-wallet"]').count()) === 1 && (await page.locator('[data-testid="send-bank"]').count()) === 1);
  await page.goto(M + '/home');
  await page.click('[data-testid="open-activity"]');
  await page.waitForURL('**/activity');
  check('activity opens from the top-right button', page.url().endsWith('/activity'));
  let wrenches = 0;
  let infos = 0;
  let adminLinks = 0;
  for (const r of ['/home', '/add-money/card', '/add-money/bank', '/send/wallet', '/send/bank', '/receive', '/card', '/cashback', '/activity', '/profile']) {
    await page.goto(M + r);
    await page.waitForTimeout(250);
    wrenches += await page.locator('[data-tool]').count();
    infos += (await page.locator('[data-info]').count()) > 0 ? 1 : 0;
    adminLinks += await page.evaluate((a) => [...document.querySelectorAll('a[href]')].filter((x) => x.getAttribute('href').startsWith(a)).length, A);
  }
  check('no per-step wrench buttons on mobile screens', wrenches === 0, String(wrenches));
  check('screens carry an i (Help & info) link', infos >= 9, String(infos));
  check('mobile app has no admin-panel links', adminLinks === 0);

  // ---------------------------------------------------------------- UC1 card top-up
  const b0 = await balances(page);
  await page.goto(M + '/add-money/card');
  await page.fill('input[aria-label="Amount"]', '1000');
  await page.click('[data-testid="uc1-continue"]');
  await page.click('[data-testid="uc1-pay"]');
  await page.click('[data-testid="uc1-3ds-approve"]');
  await page.waitForSelector('[data-testid="uc1-result"]');
  check('UC1 success result', (await page.textContent('[data-testid="uc1-result"]')).includes('Money added'));
  const b1 = await balances(page);
  check('UC1 wallet +1000', Math.abs(b1.total - b0.total - 1000) < 0.001, `${b0.total} → ${b1.total}`);
  await demo(page, async (d) => d.locator('[data-testid="outcome-uc1"]').selectOption('declined'));
  await page.goto(M + '/add-money/card');
  await page.click('[data-testid="uc1-continue"]');
  await page.click('[data-testid="uc1-pay"]');
  await page.click('[data-testid="uc1-3ds-approve"]');
  await page.waitForSelector('[data-testid="uc1-result"]');
  check('UC1 declined edge (outcome from demo controls)', (await page.textContent('[data-testid="uc1-result"]')).includes('Card declined'));
  await demo(page, async (d) => d.locator('[data-testid="outcome-uc1"]').selectOption('success'));

  // ---------------------------------------------------------------- UC6 P2P incl. QR
  await page.goto(M + '/send/wallet');
  await page.click('[data-testid="p2p-scan"]');
  await page.click('[data-testid="qr-WAL-100002"]');
  await page.fill('input[aria-label="Amount"]', '150');
  await page.click('[data-testid="p2p-review"]');
  await page.click('[data-testid="p2p-send"]');
  await page.waitForSelector('[data-testid="p2p-result"]');
  check('UC6 P2P sent', (await page.textContent('[data-testid="p2p-result"]')).includes('Sent'));
  await page.goto(M + '/send/wallet');
  await page.fill('[data-testid="p2p-to"]', 'WAL-999999');
  await page.click('[data-testid="p2p-continue"]');
  check('UC6 invalid recipient blocked', await page.waitForSelector('text=Recipient wallet ID not found', { timeout: 3000 }).then(() => true).catch(() => false));
  await page.goto(M + '/send/wallet');
  await page.click('[data-testid="p2p-scan"]');
  await page.click('[data-testid="qr-WAL-100003"]');
  check('UC6 QR scan fills the recipient', (await page.locator('text=Sara Thomas').count()) > 0 && (await page.locator('input[aria-label="Amount"]').count()) === 1);
  await page.goto(M + '/receive');
  check('receive screen shows my QR code', (await page.locator('[data-testid="my-qr"]').count()) === 1);

  // ---------------------------------------------------------------- UC5 purchase (merchant-initiated) + refund
  const b2 = await balances(page);
  await demo(page, async (d) => {
    await d.locator('input[aria-label="Amount (AED)"]').fill('200');
    await d.locator('[data-testid="sim-purchase"]').click();
  });
  const b3 = await balances(page);
  check('UC5 hold: ledger unchanged', Math.abs(b3.total - b2.total) < 0.001, `${b2.total} → ${b3.total}`);
  check('UC5 hold: available −200', Math.abs(b2.available - b3.available - 200) < 0.001, `${b2.available} → ${b3.available}`);
  for (const id of ['uc5-t1', 'uc5-t2', 'uc5-route']) await demo(page, async (d) => d.locator(`[data-testid="sim-${id}"]`).first().click());
  await page.goto(M + '/activity?f=card');
  await page.locator('[data-testid="txn-row"]', { hasText: 'Sunrise Coffee' }).first().click();
  await page.waitForSelector('[data-testid="tx-customer-status"]');
  const uc5Id = page.url().split('/tx/')[1];
  check('UC5 purchase settles after T+1, T+2 and routing', !(await page.textContent('[data-testid="tx-customer-status"]')).includes('Pending'), await page.textContent('[data-testid="tx-customer-status"]'));
  await demo(page, async (d) => d.locator('[data-testid="sim-uc5-refund"]').first().click());
  for (const id of ['uc5r-merchant', 'uc5r-file', 'uc5r-land']) await demo(page, async (d) => d.locator(`[data-testid="sim-${id}"]`).first().click());
  await page.goto(M + '/activity?f=card');
  check('UC5 refund processed', (await page.locator('[data-testid="txn-row"]', { hasText: 'Refund' }).first().innerText()).includes('Refund processed'));

  // ---------------------------------------------------------------- card servicing (UAE bank wallet card reference)
  await page.goto(M + '/card');
  await page.click('[data-testid="card-freeze"]');
  await page.waitForTimeout(200);
  await demo(page, async (d) => d.locator('[data-testid="sim-purchase"]').click());
  await page.goto(M + '/activity?f=card');
  check('frozen card declines', (await page.locator('[data-testid="txn-row"]').first().innerText()).includes('Declined'));
  await page.goto(M + '/card');
  await page.click('[data-testid="card-freeze"]');
  await page.click('[data-testid="card-details"]');
  await page.fill('[data-testid="password-input"]', PASSWORD);
  await page.click('[data-testid="password-ok"]');
  check('card details shown after password', !(await page.textContent('[data-testid="card-number"]')).includes('••••'));
  await page.click('[data-testid="token-google_pay"]');
  await page.waitForTimeout(200);
  check('card added to Google Pay', (await page.locator('[data-testid="token-google_pay"]').count()) === 0);
  await page.click('[data-testid="card-limits"]');
  check('card limits shown', (await page.locator('[data-testid="limits-sheet"]').innerText()).includes('10,000.00'));
  await page.keyboard.press('Escape');
  await page.goto(M + '/card');
  await page.click('[data-testid="card-pin"]');
  for (const d of '2580') await page.click(`button[aria-label="${d}"]`);
  await page.click('[data-testid="pin-next"]');
  for (const d of '2580') await page.click(`button[aria-label="${d}"]`);
  await page.click('[data-testid="pin-next"]');
  await page.fill('[data-testid="pin-password"]', PASSWORD);
  await page.click('[data-testid="pin-save"]');
  check('card PIN changed', await page.waitForSelector('text=PIN updated', { timeout: 3000 }).then(() => true).catch(() => false));
  await demo(page, async (d) => {
    await d.locator('select[aria-label="ATM location"]').selectOption('intl');
    await d.locator('[data-testid="sim-atm"]').click();
  });
  await page.goto(M + '/activity?f=card');
  await page.waitForSelector('[data-testid="txn-row"]');
  const atmText = await page.locator('#phone-scroll').innerText();
  check('ATM withdrawal charges the international ATM fee', atmText.includes('ATM withdrawal fee — International ATM'), atmText.slice(0, 160).replace(/\n/g, ' | '));
  await page.goto('about:blank');
  await page.goto(M + '/tx/' + uc5Id);
  await page.click('[data-testid="tx-raise-dispute"]');
  await page.click('[data-testid="dispute-submit"]');
  await page.waitForSelector('[data-testid="tx-dispute"]');
  check('customer raises a dispute → Under review', (await page.textContent('[data-testid="tx-dispute"]')).includes('Under review'));

  // ---------------------------------------------------------------- UC3, UC2, UC4
  await page.goto(M + '/send/bank');
  await page.click('[data-testid="ben-BEN-1001"]');
  await page.fill('input[aria-label="Amount"]', '300');
  await page.click('[data-testid="uc3-review"]');
  await page.click('[data-testid="uc3-confirm"]');
  await page.waitForSelector('[data-testid="uc3-result"]');
  check('UC3 transfer sent', (await page.textContent('[data-testid="uc3-result"]')).includes('Sent'));
  await page.goto(M + '/send/bank');
  await page.click('[data-testid="ben-BEN-1003"]');
  check('UC3 cooling-off blocks', await page.waitForSelector('text=Cooling-off period', { timeout: 3000 }).then(() => true).catch(() => false));
  await page.click('[data-testid="ben-add"]');
  await page.fill('[data-testid="ben-iban"]', 'AE070260001234567890123');
  check('UC3 invalid IBAN flagged', (await page.locator('text=IBAN check digits are invalid').count()) > 0);
  await page.goto(M + '/add-money/bank');
  const before2 = await page.locator('[data-testid="txn-row"]').count();
  await demo(page, async (d) => d.locator('[data-testid="sim-bank-in"]').click());
  check('UC2 VIBAN credit appears', (await page.locator('[data-testid="txn-row"]').count()) >= Math.min(3, before2 + 1));
  await page.goto(M + '/cashback');
  check('UC4 cashback hidden until password', (await page.textContent('[data-testid="cashback-pending"]')).includes('••••'));

  // ---------------------------------------------------------------- help & info
  await page.goto(M + '/card');
  await page.click('[data-info="card"]');
  await page.waitForURL('**/help?t=card');
  check('i opens Help & info at the card topic', (await page.locator('[data-help-topic="card"]').count()) === 1);
  await page.click('[data-help-step="card.tokenize"]');
  await page.getByRole('tab', { name: 'APIs and Vendors' }).click();
  check('How it works opens the technical detail (vendor)', (await page.locator('role=dialog').innerText()).includes('Visa token service'));
  await page.keyboard.press('Escape');
  await page.goto(M + '/help?t=fees');
  check('fees and limits table', (await page.locator('[data-help-topic="fees"]').innerText()).includes('ATM withdrawal — international'));

  // ---------------------------------------------------------------- layout at phone width
  await page.setViewportSize({ width: 390, height: 844 });
  let overflow = 0;
  for (const r of ['/home', '/card', '/activity', '/help?t=card']) {
    await page.goto(M + r);
    await page.waitForTimeout(200);
    overflow += await page.evaluate(() => (document.documentElement.scrollWidth > window.innerWidth ? 1 : 0));
  }
  check('no horizontal scroll at 390 px', overflow === 0);
  await page.screenshot({ path: SHOT + 'mobile-help.png' });
  await page.setViewportSize({ width: 1440, height: 950 });

  // ---------------------------------------------------------------- mobile → admin by sync code
  await page.goto(M + '/home');
  await demo(page, async (d) => d.getByRole('button', { name: 'Copy sync code' }).click());
  const code = await page.evaluate(() => navigator.clipboard.readText());
  check('mobile exports a sync code', code.length > 50);

  const a = await ctx.newPage();
  watch(a, 'admin');
  await a.goto(A + '/');
  await a.waitForSelector('[data-testid="demo-controls"]');
  await a.click('[data-testid="demo-controls"]');
  await a.getByRole('menuitem', { name: 'Paste sync code' }).click();
  await a.locator('role=dialog').locator('textarea').fill(code);
  await a.getByRole('button', { name: 'Import' }).click();
  await a.waitForTimeout(300);

  // ---------------------------------------------------------------- admin navigation, help, data protection
  const navSamir = await a.locator('[data-nav]').count();
  check('Head of Operations sees all 9 tabs', navSamir === 9, String(navSamir));
  await a.click('[data-uc="UC1"]');
  check('dashboard filters by use case', (await a.locator('text=UC1 transactions').count()) > 0);
  await a.goto(A + '/exceptions');
  await a.waitForSelector('[data-testid^="exc-"]');
  const excText = await a.locator('main').innerText();
  check('exception queue shows no customer names', CUSTOMER_NAMES.every((n) => !excText.includes(n)));
  await a.click('[data-uc="UC2"]');
  check('exception queue UC2 filter', (await a.locator('[data-testid^="exc-"]').count()) > 0 && (await a.locator('main').innerText()).includes('UC2'));
  await a.fill('input[placeholder="e.g. TXN-S064"]', 'TXN-S064');
  await a.click('[data-uc="all"]');
  check('exception queue transaction-ID filter', (await a.locator('[data-testid^="exc-"]').count()) === 1);
  let adminWrenches = 0;
  for (const path of ['/', '/exceptions', '/work', '/investigate', '/finance', '/finance?tab=safeguarding', '/finance?tab=ledger', '/finance?tab=settlements', '/finance?tab=accounts', '/audit', '/access', '/branding', '/branding?tab=release', '/branding?tab=rules', '/branding?tab=support', '/integrations', '/simulator', '/help?t=cards']) {
    await a.goto(A + path);
    await a.waitForTimeout(250);
    const t = await a.locator('main').innerText();
    adminWrenches += await a.locator('[data-tool]').count();
    check(`admin page renders ${path}`, t.length > 60 && !t.includes('Application error'));
  }
  check('no per-step wrench buttons in the admin panel', adminWrenches === 0, String(adminWrenches));
  await a.goto(A + '/work');
  await a.click('[data-testid="open-help"]');
  await a.waitForURL('**/help?t=work');
  check('header i opens Help & info for the current tab', (await a.locator('[data-help-topic="work"]').count()) === 1);
  for (const [old, now] of [['/customers', '/investigate'], ['/transactions', '/investigate'], ['/approvals', '/exceptions'], ['/ledger', '/finance'], ['/configuration', '/branding']]) {
    await a.goto(A + old);
    await a.waitForTimeout(250);
    check(`merged route ${old} redirects`, a.url().includes(now));
  }

  // Investigate: exact ID only, masked, gated (incl. cards)
  await a.goto(A + '/investigate');
  await a.fill('[data-testid="investigate-id"]', 'TXN-S0');
  await a.click('[data-testid="investigate-open"]');
  check('partial ID shows nothing', (await a.locator('[data-testid="investigate-error"]').count()) === 1);
  await a.goto(A + '/transactions/TXN-S064');
  await a.waitForSelector('[data-testid="record-gate"]');
  check('direct record URL is gated', true);
  await a.fill('[data-testid="gate-input"]', 'TXN-S064');
  await a.click('[data-testid="gate-open"]');
  await a.waitForTimeout(300);
  check('record opens after exact ID', (await a.locator('text=Business flow and client timing').count()) > 0);
  await a.goto(A + '/investigate?id=CRD-1001');
  await a.click('[data-testid="investigate-open"]');
  await a.waitForURL('**/cards/CRD-1001');
  await a.waitForSelector('text=Recent authorizations');
  const cardRec = await a.locator('main').innerText();
  check('card record: status, tokens, physical card, authorizations, no PAN', cardRec.includes('Apple Pay') && cardRec.includes('activated') && cardRec.includes('ATM withdrawal') && !cardRec.includes('Layla'));
  await a.goto(A + '/investigate?id=CUS-1001');
  await a.click('[data-testid="investigate-open"]');
  await a.waitForURL('**/customers/CUS-1001');
  await a.waitForTimeout(200);
  const masked = await a.locator('main').innerText();
  check('customer record masked', !masked.includes('Layla Al Mansouri') && !masked.includes('layla.m@example.com'));
  check('head of operations cannot reveal', await a.locator('[data-testid="pii-reveal"]').isDisabled());
  await asUser(a, 'U-ARJUN');
  await a.goto(A + '/investigate?id=CUS-1001');
  await a.click('[data-testid="investigate-open"]');
  await a.waitForURL('**/customers/CUS-1001');
  await a.click('[data-testid="pii-reveal"]');
  await a.fill('[data-testid="pii-reason"]', 'Customer call ref 4471');
  await a.click('[data-testid="pii-confirm"]');
  await a.waitForTimeout(200);
  check('support reveals with reason', (await a.locator('main').innerText()).includes('Layla Al Mansouri'));
  const navArjun = await a.locator('[data-nav]').count();
  check('support sees only permitted tabs', navArjun === 3, String(navArjun));
  await a.goto(A + '/investigate?id=CRD-1008');
  await a.click('[data-testid="investigate-open"]');
  await a.waitForURL('**/cards/CRD-1008');
  await a.click('[data-testid="admin-block-card"]');
  await a.click('[data-testid="admin-block-confirm"]');
  await a.waitForTimeout(300);
  check('support blocks a card on the customer’s request', (await a.locator('main').innerText()).includes('Blocked'));
  await a.goto(A + '/finance');
  check('restricted tab blocked for support', await a.waitForSelector('[data-testid="access-restricted"]', { timeout: 5000 }).then(() => true).catch(() => false));
  await a.goto(A + '/investigate');
  await a.fill('[data-testid="owner-id"]', 'WAL-100001');
  await a.click('[data-testid="owner-open"]');
  await a.waitForTimeout(200);
  const before = await a.locator('[data-testid^="owner-tx-"]').count();
  await a.click('[data-uc="UC5"]');
  const after = await a.locator('[data-testid^="owner-tx-"]').count();
  check('customer transactions filter by use case', before > after && after > 0, `${before} → ${after}`);

  // ---------------------------------------------------------------- card dispute maker-checker
  await asUser(a, 'U-AISHA');
  await a.goto(A + '/work?item=card.dispute_review');
  await a.waitForTimeout(300);
  await a.locator('[data-work="card.dispute_review"] a[href^="/exceptions/"]').first().click();
  await a.waitForSelector('[data-testid="dispute-maker"]');
  await a.fill('[data-testid="dispute-note"]', 'Merchant did not deliver; raise chargeback');
  await a.click('[data-testid="dispute-propose"]');
  await a.waitForSelector('[data-testid="dispute-checker"]');
  check('maker proposes a dispute decision', true);
  check('maker cannot approve own dispute decision', await a.locator('[data-testid="dispute-approve"]').isDisabled());
  const dispUrl = a.url();
  await asUser(a, 'U-PRIYA');
  await a.goto(dispUrl);
  await a.waitForSelector('[data-testid="dispute-approve"]');
  await a.click('[data-testid="dispute-approve"]');
  await a.waitForTimeout(300);
  check('checker approves → chargeback raised with Visa', (await a.locator('main').innerText()).includes('Raised with Visa'));

  // ---------------------------------------------------------------- maker-checker on an exception
  await asUser(a, 'U-SAMIR');
  await a.goto(A + '/exceptions');
  await a.click('[data-testid="exc-unmapped_viban"]');
  await a.waitForSelector('[data-testid="exc-propose"]');
  const excUrl = a.url();
  await a.click('[data-testid="exc-propose"]');
  await a.selectOption('[data-testid="proposal-wallet"]', 'WAL-100001');
  await a.fill('[data-testid="proposal-reason"]', 'Sender confirmed intended recipient');
  await a.click('[data-testid="proposal-submit"]');
  await a.waitForTimeout(300);
  const pid = (await a.locator('[data-testid^="proposal-MC-"]').first().getAttribute('data-testid')).replace('proposal-', '');
  check('maker submits proposal (Pending Checker Approval)', (await a.locator('text=Pending Checker Approval').count()) > 0, pid);
  await a.click(`[data-testid="approve-${pid}"]`);
  await a.waitForTimeout(300);
  check('segregation of duties blocks own approval', (await a.locator('text=Pending Checker Approval').count()) > 0);
  await asUser(a, 'U-AISHA');
  check('operations maker cannot approve', await a.locator(`[data-testid="approve-${pid}"]`).isDisabled());
  await asUser(a, 'U-PRIYA');
  await a.fill(`[data-testid="comment-${pid}"]`, 'Need call recording reference');
  await a.click(`[data-testid="reject-${pid}"]`);
  await a.waitForTimeout(300);
  check('checker rejects with comment', (await a.locator('text=Rejected').count()) > 0);
  await asUser(a, 'U-SAMIR');
  await a.getByRole('button', { name: 'Revise and resubmit' }).click();
  await a.fill('[data-testid="proposal-reason"]', 'Sender confirmed intended recipient; call ref CR-1182');
  await a.click('[data-testid="proposal-submit"]');
  await a.waitForTimeout(300);
  await asUser(a, 'U-PRIYA');
  await a.goto(excUrl);
  await a.waitForSelector(`[data-testid="approve-${pid}"]`);
  await a.click(`[data-testid="approve-${pid}"]`);
  await a.waitForTimeout(300);
  check('checker approves resubmitted proposal → exception resolved', (await a.locator('main').innerText()).includes('Resolved by approved proposal'));

  // ---------------------------------------------------------------- RBAC change with second approver
  await asUser(a, 'U-MONA');
  await a.goto(A + '/access');
  await a.getByRole('button', { name: 'Customer Support Agent sees Work Queue' }).click();
  await a.click('[data-testid="access-submit"]');
  await a.fill('[data-testid="access-reason"]', 'Support to see the work queue during peak');
  await a.click('[data-testid="access-confirm"]');
  await a.waitForTimeout(300);
  await asUser(a, 'U-SAMIR');
  await a.goto(A + '/access');
  await a.getByRole('tab', { name: /Change requests/ }).click();
  const accId = (await a.locator('[data-testid^="approve-MC-"]').first().getAttribute('data-testid')).replace('approve-', '');
  await a.click(`[data-testid="approve-${accId}"]`);
  await a.waitForTimeout(300);
  await asUser(a, 'U-ARJUN');
  check('approved access change applies', (await a.locator('[data-nav="work"]').count()) === 1);

  // ---------------------------------------------------------------- branding → approve → deploy → mobile
  await asUser(a, 'U-MONA');
  await a.goto(A + '/branding');
  await a.fill('[data-testid="brand-mobile-name"]', 'Demo Wallet Plus');
  await a.selectOption('[data-testid="brand-font"]', 'georgia');
  await a.click('[data-testid="brand-submit"]');
  await a.fill('[data-testid="brand-reason"]', 'Campaign look');
  await a.click('[data-testid="brand-confirm"]');
  await a.waitForTimeout(300);
  await asUser(a, 'U-SAMIR');
  await a.goto(A + '/branding');
  const brId = (await a.locator('[data-testid^="approve-MC-"]').first().getAttribute('data-testid')).replace('approve-', '');
  await a.click(`[data-testid="approve-${brId}"]`);
  await a.waitForTimeout(300);
  const fontVar = await a.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--brand-font'));
  check('approved branding applies to admin', fontVar.includes('Georgia'));
  await asUser(a, 'U-MONA');
  await a.goto(A + '/branding?tab=release');
  await a.click('[data-testid="deploy-latest"]');
  await a.click('[data-testid="deploy-confirm"]');
  await a.waitForTimeout(300);
  check('mobile release recorded', (await a.locator('text=live').count()) > 0);
  await a.click('[data-testid="demo-controls"]');
  const [mobile2] = await Promise.all([ctx.waitForEvent('page'), a.click('[data-testid="open-mobile"]')]);
  watch(mobile2, 'mobile2');
  const reached = await mobile2.waitForSelector('text=Demo Wallet Plus', { timeout: 8000 }).then(() => true).catch(() => false);
  check('deployed branding reaches mobile app', reached);
  await mobile2.close();

  // ---------------------------------------------------------------- business rule via change request (card limit)
  await a.goto(A + '/branding?tab=rules');
  check('card fees and limits are configurable business rules', await a.waitForSelector('text=Card limit per transaction', { timeout: 5000 }).then(() => true).catch(() => false));
  await a.locator('text=Cashback pending until purchase settles').locator('..').locator('..').locator('input[type=checkbox]').first().uncheck();
  await a.click('[data-testid="config-save"]');
  await a.fill('[data-testid="config-reason"]', 'Client confirmed direct grant');
  await a.click('[data-testid="config-confirm"]');
  await a.waitForTimeout(300);
  await asUser(a, 'U-SAMIR');
  await a.goto(A + '/branding?tab=rules');
  const cfgId = (await a.locator('[data-testid^="approve-MC-"]').first().getAttribute('data-testid')).replace('approve-', '');
  await a.click(`[data-testid="approve-${cfgId}"]`);
  await a.waitForTimeout(300);

  // ---------------------------------------------------------------- work queue job, integrations, audit, support
  await asUser(a, 'U-KHALID');
  await a.goto(A + '/work?item=uc1.settle');
  await a.waitForSelector('[data-testid="run-job-uc1.settle"]');
  await a.click('[data-testid="run-job-uc1.settle"]');
  await a.waitForTimeout(400);
  check('scheduled job runs from work queue', (await a.locator('text=processed').count()) > 0);
  await a.goto(A + '/integrations');
  await a.waitForSelector('text=Bank APIs used');
  const integ = await a.locator('main').innerText();
  check('integrations: 10/10 bank APIs, 2/2 webhooks, 4 vendor services', integ.includes('10 / 10') && integ.includes('2 / 2') && integ.includes('Card gateway / acquirer · Visa issuer processor · UAE Pass · AML screening'));
  check('feasibility covers every journey incl. card servicing', (await a.locator('[data-feasibility]').count()) === 9 && integ.includes('Card servicing'));
  await a.click('[data-testid="contact-developer"]');
  await a.fill('[data-testid="support-subject"]', 'Export of recon report');
  await a.fill('[data-testid="support-message"]', 'Please add a CSV export to the bank mirror view.');
  await a.click('[data-testid="support-send"]');
  await a.waitForTimeout(200);
  await asUser(a, 'U-LINA');
  await a.goto(A + '/audit');
  await a.waitForSelector('text=Admin actions');
  const audit = await a.locator('main').innerText();
  check('audit trail is desktop-only (no customer actions)', !audit.includes('\tCustomer\t') && !/Top-up (initiated|requested)/.test(audit));
  const wanted = ['Personal data revealed', 'Configuration updated', 'Mobile app deployed', 'Developer support request submitted', 'Access change approved', 'Segregation of duties violation blocked', 'Record opened by ID', 'Card blocked', 'Dispute decision approved (checker)'];
  check('audit records reveals, lookups, approvals, deployment, support, card block, dispute and SoD blocks', wanted.every((x) => audit.includes(x)), wanted.filter((x) => !audit.includes(x)).join(', '));
  check('auditor sees every tab (read-only)', (await a.locator('[data-nav]').count()) === 9);
  await a.screenshot({ path: SHOT + 'admin-audit.png' });

  console.log('\n' + (errors.length ? 'ERRORS:\n' + errors.join('\n') : 'ERRORS: 0'));
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  await browser.close();
  process.exit(failed.length || errors.length ? 1 : 0);
})().catch(async (e) => {
  console.error(e);
  process.exit(2);
});
