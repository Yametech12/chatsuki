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

test('GT-308: notification questions get the honest dashboard answer', () => {
  for (const lang of ['en', 'tl'] as const) {
    const answer = answerQuestion(
      'Will I get a Telegram alert and a calendar event when someone books?',
      lang,
    );
    assert.equal(answer.topic, 'how');
    assert.ok(answer.text.includes('dashboard'));
    assert.ok(
      answer.text.includes('not part of the current setup') ||
        answer.text.includes('hindi bahagi ng kasalukuyang setup'),
    );
    assert.equal(answer.text.includes('Telegram alert on your phone'), false);
    assert.equal(answer.text.includes('event on your calendar'), false);
  }
  const what = answerQuestion('What is Chatsuki?', 'en');
  assert.equal(what.topic, 'what');
  assert.ok(what.text.includes('business dashboard'));
  assert.equal(what.text.includes('your calendar, your booking sheet'), false);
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
  assert.ok(summary.includes('business dashboard'));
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

test('GT-257: cancellation routes to its own answer, before the broad how match, in both languages', () => {
  const en = answerQuestion('How do I cancel?', 'en');
  assert.equal(en.topic, 'cancel');
  assert.ok(en.text.includes('epimetheus.support@gmail.com'));
  assert.ok(en.text.toLowerCase().includes('not the same as cancelling'));

  const tl = answerQuestion('Gusto kong ikansela ang serbisyo', 'tl');
  assert.equal(tl.topic, 'cancel');
  assert.ok(tl.text.includes('epimetheus.support@gmail.com'));
  assert.ok(tl.text.includes('hindi katumbas ng pagkansela'));

  assert.equal(matchTopic('How do I cancel my pilot?'), 'cancel');
  assert.equal(matchTopic('Paano magkansela?'), 'cancel');
});

test('GT-257: post-pilot pricing questions get the not-published answer, never an invented figure', () => {
  const questions: Array<[string, 'en' | 'tl']> = [
    ['Do you offer a discount?', 'en'],
    ['May diskwento ba pagkatapos ng pilot?', 'tl'],
  ];
  for (const [question, lang] of questions) {
    const answer = answerQuestion(question, lang);
    assert.equal(answer.topic, 'afterPilot', `question: ${question}`);
    assert.ok(answer.text.includes('epimetheus.support@gmail.com'), `question: ${question}`);
    assert.equal(answer.text.includes('1,800'), false, `question: ${question}`);
    assert.equal(answer.text.includes('18,000'), false, `question: ${question}`);
  }
});

test('GT-313: monthly fee and subscription questions get the direct no-fee answer', () => {
  const en = answerQuestion('Is there a monthly fee or subscription?', 'en');
  assert.equal(en.topic, 'fees');
  assert.ok(en.text.includes('no monthly fee and no subscription'));
  assert.ok(en.text.includes('₱5,500'));
  assert.ok(en.text.includes('₱12,000'));
  assert.equal(en.text.toLowerCase().includes('not published'), false);

  assert.equal(answerQuestion('How much per month after the pilot?', 'en').topic, 'fees');

  const tl = answerQuestion('Magkano ang buwanan?', 'tl');
  assert.equal(tl.topic, 'fees');
  assert.ok(tl.text.includes('Walang buwanang bayad'));
  assert.ok(tl.text.includes('₱5,500'));
  assert.equal(tl.text.includes('—'), false);
});

test('GT-313: refund questions lead with the locked no-policy-published line', () => {
  const en = answerQuestion('Can I get a refund?', 'en');
  assert.equal(en.topic, 'cancel');
  assert.ok(en.text.startsWith('Chatsuki has not published a refund or cancellation policy.'));
  assert.ok(en.text.includes('epimetheus.support@gmail.com'));

  const tl = answerQuestion('Pwede bang mag-refund?', 'tl');
  assert.equal(tl.topic, 'cancel');
  assert.ok(tl.text.includes('patakaran sa refund o pagkansela'));
  assert.ok(tl.text.includes('epimetheus.support@gmail.com'));
});

test('GT-257: prices and process answers state the walkthrough balance and carry no timeline claim', () => {
  const enPrices = answerQuestion('How much does it cost?', 'en');
  assert.ok(enPrices.text.includes('₱5,500'));
  assert.ok(enPrices.text.includes('remaining ₱2,750 is due at the live walkthrough'));
  assert.ok(enPrices.text.includes('₱12,000'));

  const tlPrices = answerQuestion('Magkano ang pilot?', 'tl');
  assert.ok(tlPrices.text.includes('natitirang ₱2,750'));
  assert.ok(tlPrices.text.includes('live walkthrough'));

  for (const lang of ['en', 'tl'] as const) {
    const process = answerQuestion('How long is the walkthrough process?', lang);
    assert.equal(process.topic, 'process');
    assert.equal(process.text.includes('3 days'), false);
    assert.equal(process.text.includes('3 araw'), false);
    assert.ok(process.text.includes('2,750'));
  }

  // The pre-existing routing still holds after the new topics were added.
  assert.equal(matchTopic('How does it work?'), 'how');
  assert.equal(matchTopic('How much is the deposit?'), 'prices');
});

test('GT-306: how-to-pay questions land on the grounded deposit answer', () => {
  for (const question of [
    'How do I pay the deposit?',
    'How can I pay?',
    'Can I pay via GCash?',
    'Do you accept Maya or bank transfer?',
    'Paano magbayad ng deposit?',
  ]) {
    assert.equal(matchTopic(question), 'deposit', `question: ${question}`);
  }
  // Asking the amount still lands on prices, not the payment method.
  assert.equal(matchTopic('How much is the deposit?'), 'prices');

  const en = answerQuestion('How do I pay the deposit?', 'en');
  assert.equal(en.topic, 'deposit');
  assert.ok(en.text.includes('₱2,750'));
  assert.ok(en.text.includes('confirms with you during setup'));
  assert.ok(en.text.includes('payment reference number'));
  assert.ok(en.text.includes('dashboard'));
  // No payment channel or account is ever named.
  assert.equal(en.text.toLowerCase().includes('gcash'), false);
  assert.equal(en.text.toLowerCase().includes('maya'), false);

  const tl = answerQuestion('Paano magbayad ng deposit?', 'tl');
  assert.equal(tl.topic, 'deposit');
  assert.ok(tl.text.includes('₱2,750'));
  assert.ok(tl.text.includes('payment reference number'));
  assert.equal(tl.text.includes('—'), false);
});

test('GT-352 (S-351-02, A-351-03): demo-context questions answer from the scripted cafe exchange', () => {
  // The demo's own opening line, and every hours/booking variant the
  // sim probed, must return real answers in demo context, never the
  // fallback. Hours come from scripted bubble 2 (8 in the morning
  // to 9 in the evening); booking from the scripted name, mobile,
  // date-time flow.
  for (const question of [
    'What time do you open?',
    'hours',
    'What are your opening hours?',
    'a booking',
    'I want to book a table',
    'How do I make a booking?',
  ]) {
    const answer = answerQuestion(question, 'en', 'demo');
    assert.notEqual(answer.topic, 'fallback', `question: ${question}`);
    assert.equal(answer.text.includes('I do not have that in my sheet yet'), false);
  }
  const hours = answerQuestion('What time do you open?', 'en', 'demo');
  assert.equal(hours.topic, 'hours');
  assert.ok(hours.text.includes('8 in the morning'));
  assert.ok(hours.text.includes('9 in the evening'));

  const booking = answerQuestion('a booking', 'en', 'demo');
  assert.equal(booking.topic, 'booking');
  assert.ok(booking.text.includes('full name'));
  assert.ok(booking.text.includes('mobile number'));
  assert.ok(booking.text.includes('preferred date and time'));

  // Cafe price questions get the demo fact, never Chatsuki pricing.
  const tasting = answerQuestion('How much is the tasting set?', 'en', 'demo');
  assert.equal(tasting.topic, 'cafePrice');
  assert.ok(tasting.text.includes('₱1,500'));
  assert.equal(tasting.text.includes('₱5,500'), false);
  const coffee = answerQuestion('coffee price', 'en', 'demo');
  assert.equal(coffee.topic, 'cafePrice');
  assert.ok(coffee.text.includes('₱1,500'));
  assert.ok(
    tasting.text.includes('₱1,400'),
    'the café price answer must quote the whole price sheet, not only the tasting set',
  );

  // Chatsuki questions in the demo still get Chatsuki answers.
  const pilot = answerQuestion('How much is the pilot?', 'en', 'demo');
  assert.equal(pilot.topic, 'prices');
  assert.ok(pilot.text.includes('₱5,500'));

  // GT-352 merge fix: "book a setup call" is a Chatsuki question, not
  // a table booking, so the demo booking topic must not swallow it.
  const setupCall = answerQuestion('book a setup call', 'en', 'demo');
  assert.equal(setupCall.topic, 'start');
  assert.ok(setupCall.text.includes('setup call'));
});

test('GT-352 (S-351-02): widget-context hours and booking questions also answer, never fall back', () => {
  const hours = answerQuestion('What time do you open?', 'en');
  assert.equal(hours.topic, 'hours');
  assert.equal(hours.text.includes('I do not have that in my sheet yet'), false);
  const booking = answerQuestion('a booking', 'en');
  assert.equal(booking.topic, 'start');
  assert.ok(booking.text.includes('setup call'));
});

test('GT-352 (A-351-04, A-351-05): the inclusions route answers plan questions, and "How do I start?" no longer misroutes', () => {
  for (const question of [
    'What is included in the regular plan?',
    'What is included in the pilot?',
    'What do I get for P5,500?',
    'What is the regular plan?',
    'Is the web desk free?',
  ]) {
    const answer = answerQuestion(question, 'en');
    assert.equal(answer.topic, 'inclusions', `question: ${question}`);
    assert.equal(answer.text.includes('I do not have that in my sheet yet'), false);
  }
  const regular = answerQuestion('What is included in the regular plan?', 'en');
  assert.ok(regular.text.includes('₱12,000'));
  assert.ok(regular.text.includes('same setup'));
  assert.ok(regular.text.includes('free web desk'));
  const pilot = answerQuestion('What is included in the pilot?', 'en');
  assert.ok(pilot.text.includes('₱5,500'));
  assert.ok(pilot.text.includes('Facebook Page connected'));
  assert.ok(pilot.text.includes('live walkthrough'));
  assert.ok(pilot.text.includes('dashboard ready'));

  // The misroute: "How do I start?" went to the customer-flow how
  // answer; it must start the setup call now.
  assert.equal(matchTopic('How do I start?'), 'start');
  assert.equal(matchTopic('How do I get started?'), 'start');
  assert.equal(answerQuestion('How do I start?', 'en').topic, 'start');
  // "How does booking work" still lands on how, not start.
  assert.equal(matchTopic('How does booking work?'), 'how');

  // The regular-plan chip (copy.chipsRegular) answers in both paths.
  assert.equal(
    answerQuestion('What is included in the regular plan?', 'en').topic,
    'inclusions',
  );
});

test('GT-352: new siteBot answers contain zero em dashes', () => {
  const samples = [
    answerQuestion('What is included in the regular plan?', 'en').text,
    answerQuestion('What is included in the pilot?', 'tl').text,
    answerQuestion('What time do you open?', 'en').text,
    answerQuestion('What time do you open?', 'tl').text,
    answerQuestion('a booking', 'en').text,
    answerQuestion('a booking', 'tl').text,
    answerQuestion('What time do you open?', 'en', 'demo').text,
    answerQuestion('a booking', 'en', 'demo').text,
    answerQuestion('How much is the tasting set?', 'en', 'demo').text,
    answerQuestion('How much is the tasting set?', 'tl', 'demo').text,
    answerQuestion('coffee price', 'en', 'demo').text,
  ];
  for (const text of samples) {
    assert.equal(text.includes('\u2014'), false, `Found em dash in: ${text}`);
  }
});

test('siteBot strings contain zero em dashes', () => {
  const samples = [
    answerQuestion('price', 'en').text,
    answerQuestion('presyo', 'tl').text,
    answerQuestion('something unknown', 'en').text,
    answerQuestion('something unknown', 'tl').text,
    answerQuestion('How do I cancel?', 'en').text,
    answerQuestion('Gusto kong ikansela', 'tl').text,
    answerQuestion('How much per month?', 'en').text,
    answerQuestion('Magkano ang buwanan?', 'tl').text,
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
