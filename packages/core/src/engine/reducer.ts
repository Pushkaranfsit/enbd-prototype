import type { DemoEvent } from './commands';
import { createEmptyState, Ctx, EngineError } from './core';
import * as adm from './flows/admin';
import * as cards from './flows/cards';
import * as onb from './flows/onboarding';
import { can, isStaffActor } from './rbac';
import * as ops from './flows/ops';
import * as uc1 from './flows/uc1';
import * as uc2 from './flows/uc2';
import * as uc3 from './flows/uc3';
import * as uc4 from './flows/uc4';
import * as uc5 from './flows/uc5';
import * as uc6 from './flows/uc6';
import type { CommandResult, DemoState } from './types';

function route(ctx: Ctx): CommandResult {
  const cmd = ctx.ev.cmd;
  // Role-based access control: staff (admin panel) commands are checked against the live role permissions.
  const need = adm.requiredCap(cmd);
  if (need && isStaffActor(ctx.ev.actor) && !can(ctx.S, ctx.ev.actor, need)) return adm.permissionDenied(ctx, need);
  switch (cmd.type) {
    case 'SEED_SETUP':
      return onb.seedSetup(ctx, cmd);
    case 'CUSTOMER_REGISTER':
      return onb.register(ctx, cmd);
    case 'UAEPASS_START':
      return onb.uaePassStart(ctx, cmd);
    case 'UAEPASS_RESULT':
      return onb.uaePassResult(ctx, cmd);
    case 'AML_RESULT':
      return onb.amlResult(ctx, cmd);
    case 'WALLET_CREATE':
      return onb.walletCreate(ctx, cmd);
    case 'KYC_DECISION':
      return onb.kycDecision(ctx, cmd);
    case 'WALLET_UPDATE':
      return onb.walletUpdate(ctx, cmd);
    case 'UC1_TOPUP':
      return uc1.topup(ctx, cmd);
    case 'UC1_CAPTURE_RESULT':
      return uc1.captureResult(ctx, cmd);
    case 'UC1_STATUS_QUERY':
      return uc1.statusQuery(ctx, cmd);
    case 'UC1_WEBHOOK_REPLAY':
      return uc1.webhookReplay(ctx, cmd);
    case 'UC1_ACQUIRER_SETTLEMENT':
      return uc1.acquirerSettlement(ctx, cmd);
    case 'UC1_CHARGEBACK':
      return uc1.chargeback(ctx, cmd);
    case 'UC2_INCOMING_CREDIT':
      return uc2.incomingCredit(ctx, cmd);
    case 'UC2_NOTIFICATION_REPLAY':
      return uc2.notificationReplay(ctx, cmd);
    case 'UC3_ADD_BENEFICIARY':
      return uc3.addBeneficiary(ctx, cmd);
    case 'UC3_BENEFICIARY_UPDATE':
      return uc3.updateBeneficiary(ctx, cmd);
    case 'UC3_TRANSFER':
      return uc3.transfer(ctx, cmd);
    case 'UC3_STATUS_QUERY':
      return uc3.statusQuery(ctx, cmd);
    case 'UC3_SAFEGUARD_REFILL':
      return uc3.safeguardRefill(ctx, cmd);
    case 'UC3_RETURN':
      return uc3.transferReturn(ctx, cmd);
    case 'UC4_EARN':
      return uc4.earn(ctx, cmd);
    case 'UC4_RELEASE':
      return uc4.release(ctx, cmd);
    case 'UC4_PURCHASE_REFUNDED':
      return uc4.purchaseRefunded(ctx, cmd);
    case 'CARD_UPDATE':
      return ops.cardUpdate(ctx, cmd);
    case 'CARD_PIN_SET':
      return cards.pinSet(ctx, cmd);
    case 'CARD_TOKENIZE':
      return cards.tokenize(ctx, cmd);
    case 'CARD_BLOCK':
      return cards.block(ctx, cmd);
    case 'CARD_REPLACE':
      return cards.replace(ctx, cmd);
    case 'CARD_PHYSICAL_ORDER':
      return cards.physicalOrder(ctx, cmd);
    case 'CARD_PHYSICAL_STATUS':
      return cards.physicalStatus(ctx, cmd);
    case 'CARD_PHYSICAL_ACTIVATE':
      return cards.physicalActivate(ctx, cmd);
    case 'CARD_ATM_BALANCE':
      return cards.atmBalance(ctx, cmd);
    case 'DISPUTE_RAISE':
      return cards.disputeRaise(ctx, cmd);
    case 'DISPUTE_PROPOSE':
      return cards.disputePropose(ctx, cmd);
    case 'DISPUTE_DECIDE':
      return cards.disputeDecide(ctx, cmd);
    case 'DISPUTE_OUTCOME':
      return cards.disputeOutcome(ctx, cmd);
    case 'UC5_AUTHORIZE':
      return uc5.authorize(ctx, cmd);
    case 'UC5_AUTH_RESOLVE':
      return uc5.authResolve(ctx, cmd);
    case 'UC5_AUTH_REPLAY':
      return uc5.authReplay(ctx, cmd);
    case 'UC5_HOLD_RELEASE':
      return uc5.holdRelease(ctx, cmd);
    case 'UC5_VISA_SETTLEMENT':
      return uc5.visaSettlement(ctx, cmd);
    case 'UC5_SETTLEMENT_FILE':
      return uc5.settlementFile(ctx, cmd);
    case 'UC5_ROUTE':
      return uc5.route(ctx, cmd);
    case 'UC5_REFUND_REQUEST':
      return uc5.refundRequest(ctx, cmd);
    case 'UC5_REFUND_MERCHANT':
      return uc5.refundMerchant(ctx, cmd);
    case 'UC5_REFUND_FILE':
      return uc5.refundFile(ctx, cmd);
    case 'UC5_REFUND_SETTLE':
      return uc5.refundSettle(ctx, cmd);
    case 'UC5_VISA_FEES':
      return uc5.visaFees(ctx, cmd);
    case 'UC6_P2P':
      return uc6.p2p(ctx, cmd);
    case 'UC6_CONCURRENT':
      return uc6.concurrent(ctx, cmd);
    case 'UC6_STATUS_QUERY':
      return uc6.statusQuery(ctx, cmd);
    case 'UC6_REVIEW':
      return uc6.review(ctx, cmd);
    case 'UC6_REVERSE':
      return uc6.reverseP2P(ctx, cmd);
    case 'BANK_MOVEMENT_CONFIRM':
      return ops.movementConfirm(ctx, cmd);
    case 'BANK_MOVEMENT_FAIL':
      return ops.movementFail(ctx, cmd);
    case 'BANK_RECORD_INJECT':
      return ops.bankRecordInject(ctx, cmd);
    case 'EXCEPTION_ACTION':
      return ops.exceptionAction(ctx, cmd);
    case 'PROPOSAL_SAVE':
      return ops.proposalSave(ctx, cmd);
    case 'PROPOSAL_DECIDE':
      return ops.proposalDecide(ctx, cmd);
    case 'RECON_RUN':
      return ops.reconRun(ctx, cmd);
    case 'SAFEGUARDING_REVIEW':
      return ops.safeguardingReview(ctx, cmd);
    case 'CONFIG_UPDATE':
      return ops.configUpdate(ctx, cmd);
    case 'CHANGE_REQUEST':
      return adm.changeRequest(ctx, cmd);
    case 'MOBILE_DEPLOY':
      return adm.mobileDeploy(ctx, cmd);
    case 'PII_REVEAL':
      return adm.piiReveal(ctx, cmd);
    case 'RECORD_LOOKUP':
      return adm.recordLookup(ctx, cmd);
    case 'SUPPORT_REQUEST':
      return adm.supportRequest(ctx, cmd);
    default: {
      const never: never = cmd;
      return { ok: false, message: `Unknown command ${(never as { type: string }).type}` };
    }
  }
}

/** Applies one event in place. Results are recorded per event ID. */
export function applyEvent(S: DemoState, ev: DemoEvent): CommandResult {
  const ctx = new Ctx(S, ev);
  let result: CommandResult;
  try {
    result = route(ctx);
  } catch (e) {
    const msg = e instanceof EngineError ? e.message : `Unexpected engine error: ${(e as Error).message}`;
    result = { ok: false, message: msg };
    if (!(e instanceof EngineError) && typeof console !== 'undefined') console.error(e);
  }
  S.results[ev.id] = result;
  S.lastEventAt = ev.at;
  S.eventCount += 1;
  return result;
}

/** Deterministic: the same ordered events always produce the same state. */
export function buildState(events: DemoEvent[]): DemoState {
  const S = createEmptyState();
  for (const ev of events) applyEvent(S, ev);
  return S;
}
