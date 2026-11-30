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
  parsePriceInput,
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

test('sanitizePriceInput returns the parsed price or 0 for unusable input', () => {
  assert.equal(sanitizePriceInput('₱1,750'), 1750);
  assert.equal(sanitizePriceInput('abc'), 0);
  // GT-257: over-max input is invalid now, never silently clamped.
  assert.equal(sanitizePriceInput('9999999'), 0);
});

test('GT-257: parsePriceInput validates real prices and rejects the rest', () => {
  // Valid: plain, comma-separated, peso-prefixed, and real decimals.
  assert.deepEqual(parsePriceInput('1500'), { ok: true, value: 1500 });
  assert.deepEqual(parsePriceInput('1,500'), { ok: true, value: 1500 });
  assert.deepEqual(parsePriceInput('₱2,750'), { ok: true, value: 2750 });
  assert.deepEqual(parsePriceInput('1500.50'), { ok: true, value: 1500.5 });
  assert.deepEqual(parsePriceInput('1500.5'), { ok: true, value: 1500.5 });
  assert.deepEqual(parsePriceInput('999999'), { ok: true, value: 999999 });
  // Invalid: zero, negative, blank, text, over-max. None may be
  // silently stripped, reset, or clamped into a different price.
  for (const raw of ['0', '0.00', '-500', '', '   ', 'abc', '12a', '1000000', '1.2.3', '1500.505']) {
    assert.deepEqual(parsePriceInput(raw), { ok: false }, `input: ${JSON.stringify(raw)}`);
  }
});

test('GT-257: formatPhpPrice keeps centavos on decimal prices', () => {
  assert.equal(formatPhpPrice(1500.5), '₱1,500.50');
  assert.equal(formatPhpPrice(1500), '₱1,500');
  const quote = buildQuoteConversation(1500.5, 'en');
  assert.ok(quote[1].text.includes('₱1,500.50'));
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

test('quote stage alone never confirms, never syncs, and shows no reminder (GT-232 QA addition)', () => {
  for (const lang of ['en', 'tl'] as const) {
    const result = buildBookingStepConversation(DEFAULT_TASTING_PRICE, lang, 'quote');
    assert.equal(result.confirmed, false);
    assert.equal(result.sync, null);
  }
});

test('bot quotes only the tasting set price from the sheet, in every stage and language (GT-232 QA addition)', () => {
  const customPrice = 2222;
  const sheet = getPriceSheetWithCustomTasting(customPrice);
  const sheetPrices = new Set(sheet.map((item) => formatPhpPrice(item.price)));
  for (const lang of ['en', 'tl'] as const) {
    for (const stage of ['quote', 'ask_mobile', 'ask_schedule', 'confirmed'] as const) {
      const result = buildBookingStepConversation(customPrice, lang, stage);
      const botTexts = result.messages.filter((m) => m.sender === 'bot').map((m) => m.text);
      if (result.sync) botTexts.push(result.sync.sheetRow, result.sync.calendarEvent, result.sync.telegramAlert);
      for (const text of botTexts) {
        for (const match of text.matchAll(/₱[\d,]+/g)) {
          assert.ok(sheetPrices.has(match[0]), `Off-sheet price ${match[0]} quoted in ${lang}/${stage}: ${text}`);
          assert.equal(match[0], formatPhpPrice(customPrice));
        }
      }
    }
  }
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

test('GT-258: EN hero localLine is English, TL keeps the Tagalog line', () => {
  assert.notEqual(EN_COPY.hero.localLine, TL_COPY.hero.localLine);
  assert.equal(TL_COPY.hero.localLine, 'Kahit sarado na ang store, may sumasagot sa customer.');
  assert.ok(!EN_COPY.hero.localLine.includes('Kahit sarado'));
  assert.ok(EN_COPY.hero.localLine.toLowerCase().includes('closed'));
});

test('GT-258: TL demo confirmation artifacts use Tagalog day names and status', () => {
  const tl = buildBookingStepConversation(DEFAULT_TASTING_PRICE, 'tl', 'confirmed');
  assert.equal(tl.confirmed, true);
  assert.ok(tl.sync !== null);
  for (const artifact of [tl.sync!.sheetRow, tl.sync!.calendarEvent, tl.sync!.telegramAlert, tl.sync!.reminderCard]) {
    assert.ok(artifact.includes('Sabado'), `TL artifact missing Sabado: ${artifact}`);
    assert.ok(!artifact.includes('Saturday'), `TL artifact still English: ${artifact}`);
    assert.ok(!artifact.includes('Sat 3:00'), `TL artifact still abbreviated English: ${artifact}`);
  }
  const botConfirm = tl.messages.at(-1);
  assert.ok(botConfirm?.text.includes('Kumpirmado'));
  assert.ok(botConfirm?.text.includes('Sabado'));
  const customerSchedule = tl.messages.at(-2);
  assert.equal(customerSchedule?.text, 'Sabado, 3:00 PM');

  // EN mode is unchanged.
  const en = buildBookingStepConversation(DEFAULT_TASTING_PRICE, 'en', 'confirmed');
  assert.ok(en.sync!.calendarEvent.includes('Sat 3:00 PM'));
  assert.ok(en.messages.at(-1)?.text.includes('Saturday, 3:00 PM'));
});

test('GT-258: TL dictionary leftovers from the GT-255/GT-256 lists are cleared', () => {
  assert.notEqual(TL_COPY.dashboard.cards.telegram.inputLabel, 'Telegram username');
  assert.notEqual(TL_COPY.demo.customerLabel, 'Customer');
  assert.notEqual(TL_COPY.hero.showcase.customerLabel, 'Customer');
  assert.equal(TL_COPY.demo.stepLabels[0], '1. Pangalan');
  assert.ok(!TL_COPY.demo.stepLabels[1].endsWith('Mobile'));
  assert.ok(!TL_COPY.demo.stepLabels[2].includes('Schedule'));
  assert.ok(!TL_COPY.demo.sheetTag.includes('Sample'));
  assert.ok(!TL_COPY.demo.previewSubtitle.includes('Messenger preview'));
  assert.ok(!TL_COPY.login.eyebrow.startsWith('Access'));
  assert.ok(TL_COPY.demo.confirmedStatus.includes('Kumpirmado'));
  assert.ok(TL_COPY.hero.showcase.confirmedMeta.includes('Kumpirmado'));
});

test('GT-258: demo identity is labeled sample data in both languages', () => {
  assert.ok(EN_COPY.demoIdentity.businessName.toLowerCase().includes('sample'));
  assert.ok(TL_COPY.demoIdentity.businessName.toLowerCase().includes('halimbawa'));
  assert.ok(EN_COPY.demoIdentity.email.startsWith('sample@'));
  assert.equal(TL_COPY.demoIdentity.email, EN_COPY.demoIdentity.email);
});
