/*
  GT-306: server mirror of the canonical Chatsuki business facts.

  The canonical file is src/lib/businessFacts.ts. The Vercel
  serverless bundle under api/ cannot import from src/, so the values
  are mirrored here for api/chat.ts and friends. A test
  (src/lib/businessFacts.test.ts) asserts both modules export
  identical values, so editing one without the other fails the suite
  loudly. The underscore prefix keeps this module from being counted
  as a serverless function (the Hobby plan caps a deployment at 12);
  it is a library file, never an endpoint.

  These values must also match the CHECK values in
  database/008_orders.sql and database/013_orders_spam_hardening.sql
  (pilot plan_price 5500 with deposit_due 2750; regular plan_price
  12000 with deposit_due NULL).

  No payment channel, account number, or account name lives here:
  how the deposit is collected is confirmed by the Chatsuki team
  with each customer during setup.
*/

export const PILOT_PRICE_PHP = 5500;
export const PILOT_DEPOSIT_PHP = 2750;
export const PILOT_BALANCE_PHP = 2750;
export const REGULAR_PRICE_PHP = 12000;

export const SUPPORT_EMAIL = 'epimetheus.support@gmail.com';

/* No refund or cancellation policy is published; see the canonical file. */
export const REFUND_OR_CANCELLATION_POLICY_PUBLISHED = false;

export const BOOKING_FIELD_LABELS = [
  'full name',
  'mobile number',
  'party size',
  'preferred schedule',
] as const;

/* Peso display with the sign and thousands separators: ₱5,500. */
export function formatPeso(amount: number): string {
  return `₱${amount.toLocaleString('en-US')}`;
}

/* Plain grouped number for prose that spells the unit out: 5,500. */
export function formatPesoNumber(amount: number): string {
  return amount.toLocaleString('en-US');
}
