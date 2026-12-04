import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHAT_HISTORY_LIMIT,
  CHAT_MESSAGE_LIMIT,
  buildChatRequest,
  fallbackReply,
  getBotReply,
  parseChatResponse,
  type ChatFetcher,
  type ChatTurn,
} from './chatClient';
import { answerQuestion } from './siteBot';

const history: ChatTurn[] = [
  { role: 'bot', text: 'Hello' },
  { role: 'user', text: 'How much is the pilot?' },
];

test('buildChatRequest maps bot turns to model and keeps lang', () => {
  const body = buildChatRequest(
    [
      { role: 'user', text: 'Hi' },
      { role: 'bot', text: 'Hello' },
      { role: 'user', text: 'How much is the pilot?' },
    ],
    'tl',
  );
  assert.equal(body.lang, 'tl');
  assert.deepEqual(body.messages, [
    { role: 'user', text: 'Hi' },
    { role: 'model', text: 'Hello' },
    { role: 'user', text: 'How much is the pilot?' },
  ]);
});

test('buildChatRequest drops a leading bot greeting', () => {
  const body = buildChatRequest(history, 'en');
  assert.deepEqual(body.messages, [{ role: 'user', text: 'How much is the pilot?' }]);
});

test('buildChatRequest caps history at the limit and truncates long messages', () => {
  const long: ChatTurn[] = Array.from({ length: 30 }, (_, i) => ({
    role: 'user' as const,
    text: `message ${i} ${'x'.repeat(600)}`,
  }));
  const body = buildChatRequest(long, 'en');
  assert.equal(body.messages.length, CHAT_HISTORY_LIMIT);
  assert.ok(body.messages[0].text.startsWith('message 18'));
  for (const message of body.messages) {
    assert.ok(message.text.length <= CHAT_MESSAGE_LIMIT);
  }
});

test('parseChatResponse accepts a reply and rejects junk', () => {
  assert.equal(parseChatResponse({ reply: 'Kumusta' }), 'Kumusta');
  assert.equal(parseChatResponse({ reply: '   ' }), null);
  assert.equal(parseChatResponse({ error: 'nope' }), null);
  assert.equal(parseChatResponse(null), null);
  assert.equal(parseChatResponse('reply'), null);
});

test('getBotReply uses the Gemini path when the fetcher succeeds', async () => {
  const fetcher: ChatFetcher = async () => ({
    ok: true,
    status: 200,
    json: async () => ({ reply: 'Live answer' }),
  });
  const result = await getBotReply(history, 'en', fetcher);
  assert.equal(result.source, 'gemini');
  assert.equal(result.text, 'Live answer');
});

test('getBotReply surfaces the polite busy reply on a 429', async () => {
  const fetcher: ChatFetcher = async () => ({
    ok: false,
    status: 429,
    json: async () => ({ reply: 'Busy right now, one moment.' }),
  });
  const result = await getBotReply(history, 'en', fetcher);
  assert.equal(result.source, 'gemini');
  assert.equal(result.text, 'Busy right now, one moment.');
});

test('getBotReply falls back to siteBot when the API fails', async () => {
  const fetcher: ChatFetcher = async () => {
    throw new Error('network down');
  };
  const result = await getBotReply(history, 'en', fetcher);
  assert.equal(result.source, 'fallback');
  assert.ok(result.text.includes('₱5,500'));
});

test('getBotReply falls back when the API returns a non-200 without a reply', async () => {
  const fetcher: ChatFetcher = async () => ({
    ok: false,
    status: 503,
    json: async () => ({ error: 'not_configured' }),
  });
  const result = await getBotReply(history, 'tl', fetcher);
  assert.equal(result.source, 'fallback');
  assert.ok(result.text.includes('₱5,500'));
});

test('GT-302: the fallback can never quote a business price sheet', async () => {
  const failing: ChatFetcher = async () => {
    throw new Error('api down');
  };
  // A question naming a typical business price sheet item, the exact
  // shape that used to be answered from a signed-in owner's own sheet.
  const question = 'How much is the Haircut & Wash?';
  const result = await getBotReply([{ role: 'user', text: question }], 'en', failing);
  assert.equal(result.source, 'fallback');
  assert.equal(result.text, answerQuestion(question, 'en').text);
  assert.equal(result.text.includes('from our price sheet'), false);
  assert.equal(fallbackReply([{ role: 'user', text: question }], 'en'), result.text);
});

test('GT-257: the same hard questions on the fallback path, in EN and TL', async () => {
  const failing: ChatFetcher = async () => {
    throw new Error('api down');
  };
  const cases: Array<{ question: string; lang: 'en' | 'tl'; mustInclude: string[] }> = [
    {
      question: 'How do I cancel?',
      lang: 'en',
      mustInclude: ['epimetheus.support@gmail.com', 'not the same as cancelling'],
    },
    {
      question: 'Gusto kong ikansela ang serbisyo',
      lang: 'tl',
      mustInclude: ['epimetheus.support@gmail.com', 'hindi katumbas ng pagkansela'],
    },
    {
      // GT-313: monthly fee questions are answered directly on the
      // fallback path too (no monthly fee, one-time payments), never
      // with the not-published evasion.
      question: 'How much per month after the pilot?',
      lang: 'en',
      mustInclude: ['no monthly fee and no subscription', '₱5,500', '₱12,000'],
    },
    {
      question: 'Magkano ang buwanan?',
      lang: 'tl',
      mustInclude: ['Walang buwanang bayad', '₱5,500', '₱12,000'],
    },
    {
      question: 'How much does it cost?',
      lang: 'en',
      mustInclude: ['₱5,500', 'remaining ₱2,750 is due at the live walkthrough', '₱12,000'],
    },
    {
      question: 'Magkano ang pilot?',
      lang: 'tl',
      mustInclude: ['₱5,500', 'natitirang ₱2,750', '₱12,000'],
    },
  ];
  for (const { question, lang, mustInclude } of cases) {
    const result = await getBotReply([{ role: 'user', text: question }], lang, failing);
    assert.equal(result.source, 'fallback', `question: ${question}`);
    for (const fragment of mustInclude) {
      assert.ok(result.text.includes(fragment), `question: ${question} missing: ${fragment}`);
    }
    assert.equal(result.text.includes('1,800'), false, `question: ${question}`);
    assert.equal(result.text.includes('18,000'), false, `question: ${question}`);
    assert.equal(result.text.includes('—'), false, `question: ${question}`);
  }
});
