/*
  GT-306: the canonical Chatsuki business facts. Every surface that
  states a price, the deposit split, the support email, the policy
  stance, or the standard booking field list reads from here, so a
  future change lands in one place instead of drifting across the
  landing page, the site bot, the widget order flow, and the API.

  SYNC CONTRACT: these values must match
  - api/_businessFacts.ts, the mirrored server copy (the Vercel
    serverless bundle cannot import from src/; the underscore prefix
    keeps the mirror from counting against the plan's serverless
    function cap). A test asserts the two modules export identical
    values; editing one without the other fails the suite loudly.
  - The CHECK values written into the orders policies in
    database/008_orders.sql and database/013_orders_spam_hardening.sql
    (pilot plan_price 5500 with deposit_due 2750; regular plan_price
    12000 with deposit_due NULL). SQL cannot import code, so a price
    change is not done until those migrations are revisited too.

  No payment channel, account number, or account name lives here or
  anywhere else in the product: how the deposit is collected is
  confirmed by the Chatsuki team with each customer during setup.
*/

export const PILOT_PRICE_PHP = 5500;
export const PILOT_DEPOSIT_PHP = 2750;
export const PILOT_BALANCE_PHP = 2750;
export const REGULAR_PRICE_PHP = 12000;

export const SUPPORT_EMAIL = 'epimetheus.support@gmail.com';

/*
  The policy stance of record: Chatsuki has NOT published a refund or
  cancellation policy. Surfaces route those questions to the support
  email instead of stating terms. If a policy is ever published, this
  flag flips and the surfaces that read it must be updated to quote
  the published text.
*/
export const REFUND_OR_CANCELLATION_POLICY_PUBLISHED = false;

/*
  The standard field list the front desk collects for a booking or a
  setup call, in order. Copy that enumerates the fields reads from
  here so the landing page, the bot, and the terms never disagree
  about what is asked (the GT-303 mobile-number fix is the cautionary
  tale: one surface omitted the mobile number the others required).
*/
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
