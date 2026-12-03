import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOrderRow,
  deliverOrder,
  PLAN_PRICING,
  type OrderInsertClient,
  type OrderRow,
} from './orderDelivery';
import {
  buildLeadSummary,
  buildOrderOutcome,
  buildOrderReview,
  isOrderConfirmation,
  isOrderDecline,
  parseOrderChoice,
  type LeadData,
  type OrderData,
} from '../utils/siteBot';
import { EN_COPY } from '../i18n/copy';

const LEAD: LeadData = {
  name: 'Marco Santos',
  mobile: '09175550148',
  businessType: 'cafe',
  schedule: 'Saturday 3 PM',
};

const PILOT: OrderData = { plan: 'pilot', businessName: 'Kape Kalma Cafe' };
const REGULAR: OrderData = { plan: 'regular', businessName: 'Kape Kalma Cafe' };

function fakeClient(error: unknown): { client: OrderInsertClient; calls: Array<{ table: string; row: OrderRow }> } {
  const calls: Array<{ table: string; row: OrderRow }> = [];
  const client: OrderInsertClient = {
    from: (table: string) => ({
      insert: async (row: OrderRow) => {
        calls.push({ table, row });
        return { error };
      },
    }),
  };
  return { client, calls };
}

test('buildOrderRow for pilot carries the 5500 price and the 2750 deposit', () => {
  assert.deepEqual(buildOrderRow(LEAD, PILOT), {
    contact_name: 'Marco Santos',
    mobile: '09175550148',
    business_name: 'Kape Kalma Cafe',
    business_type: 'cafe',
    plan: 'pilot',
    plan_price: 5500,
    deposit_due: 2750,
    status: 'new',
    source: 'site-order-intake',
  });
});

test('buildOrderRow for regular carries the 12000 price and a null deposit', () => {
  assert.deepEqual(buildOrderRow(LEAD, REGULAR), {
    contact_name: 'Marco Santos',
    mobile: '09175550148',
    business_name: 'Kape Kalma Cafe',
    business_type: 'cafe',
    plan: 'regular',
    plan_price: 12000,
    deposit_due: null,
    status: 'new',
    source: 'site-order-intake',
  });
  assert.equal(PLAN_PRICING.pilot.depositDue, 2750);
  assert.equal(PLAN_PRICING.regular.depositDue, null);
});

test('deliverOrder reports sent when the insert succeeds, with the full row', async () => {
  const { client, calls } = fakeClient(null);
  const outcome = await deliverOrder(LEAD, PILOT, client);
  assert.equal(outcome, 'sent');
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.table, 'orders');
  assert.deepEqual(calls[0]?.row, buildOrderRow(LEAD, PILOT));
});

test('GT-308: buildOrderRow carries owner_id only when a session owner is given', () => {
  const signedOut = buildOrderRow(LEAD, PILOT);
  assert.equal('owner_id' in signedOut, false);
  const signedIn = buildOrderRow(LEAD, PILOT, 'user-42');
  assert.equal(signedIn.owner_id, 'user-42');
  /* The rest of the row is identical, so the 017 policies see the
     same validated shape on both paths. */
  assert.equal(signedIn.plan_price, 5500);
  assert.equal(signedIn.deposit_due, 2750);
  assert.equal(signedIn.status, 'new');
  assert.equal(signedIn.source, 'site-order-intake');
});

test('GT-308: deliverOrder passes the session owner id into the inserted row', async () => {
  const { client, calls } = fakeClient(null);
  const outcome = await deliverOrder(LEAD, PILOT, client, 'user-42');
  assert.equal(outcome, 'sent');
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.row.owner_id, 'user-42');
});

test('deliverOrder reports not-sent when the insert returns an error', async () => {
  const { client } = fakeClient({ code: '42501', message: 'permission denied' });
  assert.equal(await deliverOrder(LEAD, REGULAR, client), 'not-sent');
});

test('deliverOrder reports not-sent when the request itself throws', async () => {
  const client: OrderInsertClient = {
    from: () => ({
      insert: async () => {
        throw new Error('network down');
      },
    }),
  };
  assert.equal(await deliverOrder(LEAD, PILOT, client), 'not-sent');
});

test('deliverOrder reports not-sent when Supabase is unconfigured (null client)', async () => {
  assert.equal(await deliverOrder(LEAD, PILOT, null), 'not-sent');
});

test('GT-302: buildOrderRow caps and cleans fields to the 013 policy limits', () => {
  const row = buildOrderRow(
    {
      name: 'N'.repeat(150),
      mobile: '09#17@555$0148',
      businessType: 'B'.repeat(200),
      schedule: 'Saturday 3 PM',
    },
    { plan: 'pilot', businessName: 'K'.repeat(220) },
  );
  assert.deepEqual(row, {
    contact_name: 'N'.repeat(120),
    mobile: '09175550148',
    business_name: 'K'.repeat(160),
    business_type: 'B'.repeat(120),
    plan: 'pilot',
    plan_price: 5500,
    deposit_due: 2750,
    status: 'new',
    source: 'site-order-intake',
  });
});

/*
  Flow-step coverage. siteBot.test.ts is outside this specialist's file
  list for GT-291, so the order flow helpers are exercised here, next to
  the delivery tests they pair with.
*/

test('order offer copy carries the exact published figures and names no payment route', () => {
  const offer = EN_COPY.widget.order.offer;
  assert.ok(offer.includes('₱5,500'));
  assert.ok(offer.includes('₱2,750 deposit to start'));
  assert.ok(offer.includes('remaining ₱2,750 is due at the live walkthrough'));
  assert.ok(offer.includes('₱12,000'));
  for (const banned of ['GCash', 'bank transfer', 'payment link', 'Maya', 'card']) {
    assert.equal(offer.toLowerCase().includes(banned.toLowerCase()), false, `offer names: ${banned}`);
  }
});

test('parseOrderChoice reads plan picks, declines, and unknowns', () => {
  assert.equal(parseOrderChoice('Pilot'), 'pilot');
  assert.equal(parseOrderChoice('Pilot: ₱5,500 one time'), 'pilot');
  assert.equal(parseOrderChoice('Regular'), 'regular');
  assert.equal(parseOrderChoice('the regular setup please'), 'regular');
  assert.equal(parseOrderChoice('No thanks'), 'decline');
  assert.equal(parseOrderChoice('not now'), 'decline');
  assert.equal(parseOrderChoice('maybe later this week'), null);
  assert.equal(isOrderDecline('Cancel'), true);
  assert.equal(isOrderDecline('Pilot'), false);
  assert.equal(isOrderConfirmation('Confirm order'), true);
  assert.equal(isOrderConfirmation('yes'), true);
  assert.equal(isOrderConfirmation('Regular'), false);
});

test('order review for pilot states price, deposit, and walkthrough balance', () => {
  const review = buildOrderReview(EN_COPY.widget.order, PILOT);
  assert.ok(review.includes('Kape Kalma Cafe'));
  assert.ok(review.includes('₱5,500 one time'));
  assert.ok(review.includes('₱2,750 deposit to start'));
  assert.ok(review.includes('remaining ₱2,750 due at the live walkthrough'));
});

test('order review for regular states the 12000 price and team-confirmed start steps, no deposit figure', () => {
  const review = buildOrderReview(EN_COPY.widget.order, REGULAR);
  assert.ok(review.includes('Kape Kalma Cafe'));
  assert.ok(review.includes('₱12,000 one time'));
  assert.ok(review.includes('team will confirm the start steps with you'));
  assert.equal(review.includes('2,750'), false);
  assert.equal(review.includes('deposit'), false);
});

test('order outcome copy follows the real delivery outcome', () => {
  const sent = buildOrderOutcome(EN_COPY.widget.order, 'sent');
  assert.ok(sent.includes('Your order is recorded'));
  assert.ok(sent.includes('team will contact you'));

  const notSent = buildOrderOutcome(EN_COPY.widget.order, 'not-sent');
  assert.ok(notSent.includes('nothing was saved'));
  assert.ok(notSent.includes('epimetheus.support@gmail.com'));
  assert.equal(notSent.includes('Your order is recorded'), false);
});

test('declining leaves the legacy lead ending unchanged', () => {
  // The decline path adds no copy of its own: the last word stays the
  // lead summary, byte for byte what the plain lead path produces.
  const summary = buildLeadSummary(LEAD, 'en', 'sent');
  assert.ok(summary.includes('has been sent to the Chatsuki team'));
  assert.equal(summary.includes('order'), false);
  assert.equal(parseOrderChoice(EN_COPY.widget.order.declineLabel), 'decline');
});

test('order flow strings contain zero em dashes and no monthly fee claim', () => {
  const order = EN_COPY.widget.order;
  const samples = [
    order.offer,
    order.pilotLabel,
    order.regularLabel,
    order.planRetry,
    order.businessNamePrompt,
    order.reviewPilot,
    order.reviewRegular,
    order.confirmRetry,
    order.sent,
    order.notSent,
    buildOrderReview(order, PILOT),
    buildOrderReview(order, REGULAR),
  ];
  for (const text of samples) {
    assert.equal(text.includes('\u2014'), false, `Found em dash in: ${text}`);
    assert.equal(text.toLowerCase().includes('per month'), false, `Monthly claim in: ${text}`);
    assert.equal(text.toLowerCase().includes('monthly'), false, `Monthly claim in: ${text}`);
  }
});
