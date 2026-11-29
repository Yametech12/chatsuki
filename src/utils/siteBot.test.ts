import test from 'node:test';
import assert from 'node:assert/strict';
import {
  answerQuestion,
  buildLeadSummary,
  isValidMobile,
  leadPrompt,
  matchTopic,
  normalizeMobile,
} from './siteBot';

test('prices answer quotes the exact sheet figures in both languages', () => {
  for (const lang of ['en', 'tl'] as const) {
    const answer = answerQuestion('How much does it cost?', lang);
    assert.equal(answer.topic, 'prices');
    assert.ok(answer.text.includes('₱5,500'));
    assert.ok(answer.text.includes('₱2,750'));
    assert.ok(answer.text.includes('₱12,000'));
  }
});

test('keyword matching works in English and Tagalog regardless of toggle', () => {
  assert.equal(matchTopic('Magkano ang pilot?'), 'prices');
  assert.equal(matchTopic('What is the price?'), 'prices');
  assert.equal(matchTopic('Paano gumagana ito?'), 'how');
  assert.equal(matchTopic('How does it work?'), 'how');
  assert.equal(matchTopic('Para kanino ito?'), 'who');
  assert.equal(matchTopic('Do you support pickleball courts?'), 'who');
  assert.equal(matchTopic('Ano si Chatsuki?'), 'what');
  assert.equal(matchTopic('How long is the walkthrough process?'), 'process');
  assert.equal(matchTopic('Can I talk to a human?'), 'contact');
  assert.equal(matchTopic('I want to book a setup call'), 'start');
});

test('who answer names all ten business types', () => {
  const answer = answerQuestion('Who is it for?', 'en');
  assert.equal(answer.topic, 'who');
  for (const type of [
    'cafes',
    'restaurants',
    'salons and barbershops',
    'spas',
    'laundry shops',
    'car wash and detailing',
    'clinics',
    'fitness studios',
    'pet services',
    'pickleball and sports courts',
  ]) {
    assert.ok(answer.text.includes(type), `missing business type: ${type}`);
  }
});

test('unknown questions get the graceful fallback with the email, never an invention', () => {
  for (const lang of ['en', 'tl'] as const) {
    const answer = answerQuestion('Do you deliver to Mars?', lang);
    assert.equal(answer.topic, 'fallback');
    assert.ok(answer.text.includes('epimetheus.support@gmail.com'));
  }
});

test('mobile validation accepts PH formats and rejects short numbers', () => {
  assert.equal(isValidMobile('0917 555 0148'), true);
  assert.equal(isValidMobile('09175550148'), true);
  assert.equal(isValidMobile('+63 917 555 0148'), true);
  assert.equal(isValidMobile('12345'), false);
  assert.equal(isValidMobile('hello'), false);
  assert.equal(normalizeMobile('+63 917 555 0148'), '09175550148');
});

test('lead prompts follow name, mobile, business type, schedule in both languages', () => {
  const lead = { name: 'Marco Santos' };
  assert.ok(leadPrompt('name', 'en', {}).toLowerCase().includes('full name'));
  assert.ok(leadPrompt('mobile', 'en', lead).includes('Marco'));
  assert.ok(leadPrompt('businessType', 'tl', lead).toLowerCase().includes('negosyo'));
  assert.ok(leadPrompt('schedule', 'tl', lead).toLowerCase().includes('setup call'));
});

test('lead summary is honest: sample framing, what happens next, on-device only', () => {
  const summary = buildLeadSummary(
    {
      name: 'Marco Santos',
      mobile: '09175550148',
      businessType: 'cafe',
      schedule: 'Saturday 3 PM',
    },
    'en',
  );
  assert.ok(summary.includes('Marco Santos'));
  assert.ok(summary.includes('calendar event'));
  assert.ok(summary.includes('on this device only'));
  assert.ok(summary.includes('nothing was sent'));
});

test('lead summary after a real send says the team has it, in both languages', () => {
  const lead = {
    name: 'Marco Santos',
    mobile: '09175550148',
    businessType: 'cafe',
    schedule: 'Saturday 3 PM',
  };
  const en = buildLeadSummary(lead, 'en', 'sent');
  assert.ok(en.includes('Marco Santos'));
  assert.ok(en.includes('has been sent to the Chatsuki team'));
  assert.ok(en.includes('message your mobile number'));
  assert.equal(en.includes('nothing was sent'), false);
  assert.equal(en.includes('on this device only'), false);

  const tl = buildLeadSummary(lead, 'tl', 'sent');
  assert.ok(tl.includes('Marco Santos'));
  assert.ok(tl.includes('naipadala na sa Chatsuki team'));
  assert.equal(tl.includes('walang naipadala'), false);
});

test('lead summary after a failed send never claims it was sent', () => {
  const lead = {
    name: 'Marco Santos',
    mobile: '09175550148',
    businessType: 'cafe',
    schedule: 'Saturday 3 PM',
  };
  for (const lang of ['en', 'tl'] as const) {
    const summary = buildLeadSummary(lead, lang, 'not-sent');
    assert.ok(summary.includes('epimetheus.support@gmail.com'));
    assert.equal(summary.includes('has been sent to the Chatsuki team'), false);
    assert.equal(summary.includes('naipadala na sa Chatsuki team'), false);
  }
  const en = buildLeadSummary(lead, 'en', 'not-sent');
  assert.ok(en.includes('nothing was sent to us'));
});

test('siteBot strings contain zero em dashes', () => {
  const samples = [
    answerQuestion('price', 'en').text,
    answerQuestion('presyo', 'tl').text,
    answerQuestion('something unknown', 'en').text,
    answerQuestion('something unknown', 'tl').text,
    leadPrompt('name', 'tl', {}),
    buildLeadSummary({ name: 'A', businessType: 'cafe', schedule: 'Sat' }, 'tl'),
    buildLeadSummary({ name: 'A', businessType: 'cafe', schedule: 'Sat' }, 'en', 'sent'),
    buildLeadSummary({ name: 'A', businessType: 'cafe', schedule: 'Sat' }, 'tl', 'sent'),
    buildLeadSummary({ name: 'A', businessType: 'cafe', schedule: 'Sat' }, 'en', 'not-sent'),
  ];
  for (const text of samples) {
    assert.equal(text.includes('\u2014'), false, `Found em dash in: ${text}`);
  }
});
