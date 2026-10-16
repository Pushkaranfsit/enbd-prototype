/**
 * Extended browser checks (optional): exception retries, role-restricted KYC, safeguarding review,
 * scheduled jobs from the work queue, simulator, auditor read-only, compliance work items, unmapped VIBAN,
 * frozen card, physical card lifecycle and block-and-replace.
 * Run: node tests/e2e/extended.cjs  (override MOBILE_URL / ADMIN_URL).
 */
const { chromium } = require('playwright');
const M = process.env.MOBILE_URL || 'http://localhost:3000';
const A = process.env.ADMIN_URL || 'http://localhost:3001';
const errors = []; let pass = 0, fail = 0;
const check = (n, c) => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'} ${n}`); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 950 } });
  const a = await ctx.newPage();
  a.on('pageerror', (e) => errors.push('pageerror ' + e.message));
  a.on('console', (m) => m.type() === 'error' && errors.push('console ' + m.text()));

  const as = async (id) => { await a.click('[data-testid="demo-controls"]'); await a.selectOption('[data-testid="admin-user"]', id); await a.click('[data-testid="demo-controls"]'); await a.waitForTimeout(150); };
  const open = async (id) => {
    await a.goto(A + '/investigate?id=' + id);
    await a.click('[data-testid="investigate-open"]');
    await a.waitForTimeout(400);
  };
  await a.goto(A + '/');
  await a.waitForSelector('[data-testid="demo-controls"]');
  // Transfer timeout retry (operations maker)
  await as('U-AISHA');
  await a.goto(A + '/exceptions/EXC-S064-5');
  await a.waitForSelector('[data-testid="exc-retry"]');
  await a.click('[data-testid="exc-retry"]');
  await a.waitForTimeout(300);
  check('transfer timeout resolved by status query', (await a.locator('main').innerText()).includes('executed once'));
  // KYC: only Compliance can decide
  await as('U-AISHA');
  await open('CUS-1004');
  check('ops maker cannot decide KYC', await a.locator('[data-testid="kyc-approve"]').isDisabled());
  await as('U-REEM');
  await open('CUS-1004');
  await a.getByRole('button', { name: 'Record cleared' }).click();
  await a.click('[data-testid="kyc-approve"]');
  await a.waitForTimeout(300);
  check('KYC approval recorded by compliance', (await a.locator('main').innerText()).toLowerCase().includes('approved'));
  // Safeguarding review approve by checker
  await as('U-YOUSSEF');
  await a.goto(A + '/finance?tab=safeguarding');
  await a.waitForSelector('text=Review and approval');
  await a.getByRole('button', { name: 'Approve (checker)' }).first().click();
  await a.waitForTimeout(300);
  check('safeguarding review approved', (await a.locator('main').innerText()).includes('approved'));
  // VIBAN sweep retry and safeguarding recalculation (finance)
  await as('U-KHALID');
  await a.goto(A + '/exceptions/EXC-S061-11');
  await a.waitForSelector('[data-testid="exc-retry"]');
  await a.click('[data-testid="exc-retry"]');
  await a.waitForTimeout(300);
  check('VIBAN sweep confirmed by retry', (await a.locator('main').innerText()).includes('Resolved'));
  await a.goto(A + '/finance?tab=safeguarding');
  await a.click('[data-testid="run-safeguarding"]');
  await a.waitForTimeout(300);
  const sgText = await a.locator('main').innerText();
  check('safeguarding position recalculated', sgText.includes('Surplus') || sgText.includes('−AED 20.00') || sgText.includes('Shortfall'));
  // Scheduled jobs from the work queue (replaces simulator batch buttons for operations)
  for (const item of ['uc5.t1', 'uc5.t2', 'uc5.route']) {
    await a.goto(A + '/work?item=' + item);
    await a.waitForSelector(`[data-testid="run-job-${item}"]`);
    if (await a.locator(`[data-testid="run-job-${item}"]`).isEnabled()) await a.click(`[data-testid="run-job-${item}"]`);
    await a.waitForTimeout(300);
  }
  await open('TXN-S069');
  check('seeded hold settled through jobs → end of cycle', (await a.locator('main').innerText()).includes('End of purchase cycle'));
  await open('TXN-S069-CB');
  check('linked cashback released on settlement', (await a.locator('main').innerText()).includes('Cashback added'));
  // Simulator (presenter tool) still works
  await a.goto(A + '/simulator');
  await a.getByRole('button', { name: 'Simulate incoming credit' }).click();
  await a.waitForTimeout(300);
  check('simulator incoming credit', (await a.locator('text=Incoming credit processed').count()) > 0);
  // Ledger tabs inside Finance
  await a.goto(A + '/finance?tab=ledger');
  for (const t of ['Holds & pending records', 'Account balances', 'Journal templates']) {
    await a.getByRole('tab', { name: t }).click();
    await a.waitForTimeout(150);
  }
  check('ledger tabs render', (await a.locator('main').innerText()).includes('Clawed-back money returned'));
  // Integrations matrix
  await a.goto(A + '/integrations');
  await a.getByRole('tab', { name: 'Per use case: which steps use what' }).click();
  check('integration matrix renders', (await a.locator('main').innerText()).includes('UC5 Visa purchase & refund'));
  // Auditor cannot act
  await as('U-LINA');
  await a.goto(A + '/exceptions/EXC-S056-8');
  await a.waitForTimeout(300);
  check('auditor actions disabled', await a.locator('[data-testid="exc-investigate"]').isDisabled());
  // Compliance releases the held P2P transfer from the work queue
  await as('U-REEM');
  await a.goto(A + '/work?item=uc6.review');
  await a.waitForTimeout(300);
  check('compliance sees held P2P in work queue', (await a.locator('[data-work="uc6.review"]').innerText()).includes('held for review'));

  // Mobile extras
  const m = await ctx.newPage();
  m.on('pageerror', (e) => errors.push('m pageerror ' + e.message));
  m.on('console', (x) => x.type() === 'error' && errors.push('m console ' + x.text()));
  await m.goto(M + '/signin');
  await m.click('[data-testid="signin-demo"]');
  await m.click('[data-testid="signin-CUS-1003"]');
  await m.waitForSelector('[data-testid="balance-total"]');
  const demo = async (fn) => {
    await m.click('[data-testid="demo-button"]');
    const d = m.locator('aside[aria-label="Demo controls"]');
    await fn(d);
    await m.waitForTimeout(200);
  };
  await demo(async (d) => {
    await d.locator('select[aria-label="Transfer scenario"]').selectOption('unmapped');
    await d.locator('[data-testid="sim-bank-in"]').click();
  });
  check('UC2 unmapped goes to suspense', (await m.locator('text=held in suspense').count()) > 0);
  await m.click('button[aria-label="Close demo controls"]');
  await m.goto(M + '/card');
  await m.click('[data-testid="card-freeze"]');
  await m.waitForTimeout(200);
  await demo(async (d) => d.locator('[data-testid="sim-purchase"]').click());
  await m.goto(M + '/activity?f=card');
  check('frozen card declines authorization', (await m.locator('[data-testid="txn-row"]').first().innerText()).includes('Declined'));
  await m.goto(M + '/card');
  await m.click('[data-testid="card-physical"]');
  await m.click('[data-testid="card-physical-confirm"]');
  await m.waitForSelector('[data-testid="card-tracker"]', { timeout: 3000 }).catch(() => null);
  check('frozen card cannot order a physical card', (await m.locator('[data-testid="card-tracker"]').count()) === 0);
  await m.goto(M + '/card');
  await m.click('[data-testid="card-freeze"]');
  await m.waitForTimeout(150);
  await m.click('[data-testid="card-physical"]');
  await m.click('[data-testid="card-physical-confirm"]');
  await m.waitForSelector('[data-testid="card-tracker"]');
  await demo(async (d) => d.locator('[data-testid="sim-card-delivery"]').click());
  await m.click('button[aria-label="Close demo controls"]');
  await demo(async (d) => d.locator('[data-testid="sim-card-delivery"]').click());
  await m.click('button[aria-label="Close demo controls"]');
  await m.goto(M + '/card');
  await m.click('[data-testid="card-activate"]');
  await m.waitForTimeout(200);
  check('physical card ordered → dispatched → delivered → activated', (await m.locator('text=Active — works at ATMs and in shops').count()) > 0);
  await m.click('[data-testid="card-block"]');
  await m.click('[data-testid="block-next"]');
  await m.click('[data-testid="block-replace"]');
  await m.waitForTimeout(300);
  check('block and replace issues a new card with a physical replacement', (await m.locator('[data-testid="card-tracker"]').count()) === 1);
  await m.goto(M + '/tx/TXN-S007-CB');
  await m.waitForTimeout(300);
  check('mobile cashback detail renders', (await m.locator('[data-testid="tx-customer-status"]').innerText()).includes('Cashback reversed'));
  await m.goto(M + '/profile');
  await m.waitForTimeout(200);
  check('profile renders with Help & info', (await m.locator('[data-testid="open-help"]').count()) > 0);
  console.log('errors', errors.length, errors.slice(0, 8));
  console.log(`${pass} passed, ${fail} failed`);
  if (fail || errors.length) process.exitCode = 1;
  await b.close();
})().catch((e) => { console.error(e); process.exit(2); });
