import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_TASTING_PRICE,
  buildBookingStepConversation,
  buildQuoteConversation,
  canConfirmPilot,
  countConnectedAccounts,
  formatPhpPrice,
  getPriceSheetWithCustomTasting,
  sanitizePriceInput,
} from './demoBot';
import { EN_COPY, TL_COPY } from '../i18n/copy';

function collectStrings(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(collectStrings);
  if (value && typeof value === 'object') {
    return Object.values(value).flatMap(collectStrings);
  }
  return [];
}

test('formatPhpPrice formats peso amounts with comma separators', () => {
  assert.equal(formatPhpPrice(1500), '₱1,500');
  assert.equal(formatPhpPrice(1800), '₱1,800');
  assert.equal(formatPhpPrice(2750), '₱2,750');
});

test('sanitizePriceInput strips non-digits and clamps range', () => {
  assert.equal(sanitizePriceInput('₱1,750'), 1750);
  assert.equal(sanitizePriceInput('abc'), 0);
  assert.equal(sanitizePriceInput('9999999'), 999999);
});

test('getPriceSheetWithCustomTasting updates only the editable row while keeping fixed rows', () => {
  const sheet = getPriceSheetWithCustomTasting(1650);
  assert.equal(sheet[0].price, 1650);
  assert.equal(sheet[1].price, 1800);
  assert.equal(sheet[2].price, 1400);
});

test('buildQuoteConversation uses edited price in both English and Tagalog and asks for name first', () => {
  const en = buildQuoteConversation(1950, 'en');
  assert.equal(en[0].text, 'How much is the tasting set?');
  assert.ok(en[1].text.includes('₱1,950'));
  assert.ok(en[1].text.toLowerCase().includes('full name'));

  const tl = buildQuoteConversation(1950, 'tl');
  assert.equal(tl[0].text, 'Magkano ang tasting set?');
  assert.ok(tl[1].text.includes('₱1,950'));
  assert.ok(tl[1].text.toLowerCase().includes('full name'));
});

test('booking collection asks name -> mobile -> schedule in order and only confirms & shows reminder after all three', () => {
  const afterName = buildBookingStepConversation(DEFAULT_TASTING_PRICE, 'en', 'ask_mobile');
  assert.equal(afterName.confirmed, false);
  assert.equal(afterName.sync, null);
  assert.ok(afterName.messages.at(-1)?.text.toLowerCase().includes('mobile number'));

  const afterMobile = buildBookingStepConversation(DEFAULT_TASTING_PRICE, 'en', 'ask_schedule');
  assert.equal(afterMobile.confirmed, false);
  assert.equal(afterMobile.sync, null);
  assert.ok(afterMobile.messages.at(-1)?.text.toLowerCase().includes('date and time'));

  const confirmed = buildBookingStepConversation(1750, 'en', 'confirmed');
  assert.equal(confirmed.confirmed, true);
  assert.ok(confirmed.sync !== null);
  assert.ok(confirmed.sync!.sheetRow.includes('₱1,750'));
  assert.ok(confirmed.sync!.calendarEvent.includes('Marco Santos'));
  assert.ok(confirmed.sync!.telegramAlert.includes('0917 555 0148'));
  assert.ok(confirmed.sync!.reminderCard.toLowerCase().includes('reminder'));
});

test('dashboard connection counting requires all three accounts before confirming pilot', () => {
  assert.equal(countConnectedAccounts({ facebook: true, google: false, telegram: true }), 2);
  assert.equal(canConfirmPilot({ facebook: true, google: false, telegram: true }), false);
  assert.equal(canConfirmPilot({ facebook: true, google: true, telegram: true }), true);
});

test('hero showcase copy labels sample data clearly in both languages', () => {
  assert.ok(EN_COPY.hero.showcase.sampleMeta.toLowerCase().includes('sample booking'));
  assert.ok(TL_COPY.hero.showcase.sampleMeta.toLowerCase().includes('halimbawang booking'));
  assert.ok(EN_COPY.hero.showcase.confirmedMeta.toLowerCase().includes('sample booking'));
  assert.ok(TL_COPY.hero.showcase.confirmedMeta.toLowerCase().includes('halimbawang booking'));
});

test('English and Tagalog copy dictionaries contain zero em dashes', () => {
  const allStrings = [...collectStrings(EN_COPY), ...collectStrings(TL_COPY)];
  assert.ok(allStrings.length > 80);
  for (const text of allStrings) {
    assert.equal(text.includes('\u2014'), false, `Found em dash in: ${text}`);
  }
});
