import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildSync } from 'esbuild';

/*
  GT-352 landing pins. The demo answers are verified by EXECUTION:
  the landing module is bundled with esbuild (the CSS import loads
  empty, the way the browser build treats it) and the real
  answerDemoQuestion runs against the batch C probes. Everything
  else is pinned to the exact source rule that answers it, in the
  same file-content style as the other guards.
*/

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (path: string): string => readFileSync(join(repoRoot, path), 'utf8');

const FALLBACK = 'I do not have that in my sheet yet';

let bundleUrl: string | null = null;
let bundleDir: string | null = null;

async function loadLandingModule(): Promise<{
  answerDemoQuestion: (question: string, language: 'en' | 'tl') => string;
  readPreHydrationDemoQuestion: (search: string) => string | null;
  DEMO_EXAMPLE_QUESTIONS: string[];
}> {
  if (bundleUrl) return (await import(bundleUrl)) as never;
  const outDir = join(repoRoot, 'node_modules', '.cache', 'gt352-landing-test');
  mkdirSync(outDir, { recursive: true });
  const result = buildSync({
    entryPoints: [join(repoRoot, 'src', 'components', 'StillSpaceLanding.tsx')],
    bundle: true,
    format: 'esm',
    platform: 'node',
    loader: { '.css': 'empty' },
    logLevel: 'silent',
    write: false,
  });
  const outFile = join(outDir, `landing-${Date.now()}.mjs`);
  writeFileSync(outFile, result.outputFiles[0]!.text);
  bundleDir = outDir;
  bundleUrl = pathToFileURL(outFile).href;
  return (await import(bundleUrl)) as never;
}

test.after(() => {
  if (bundleDir && existsSync(bundleDir)) rmSync(bundleDir, { recursive: true, force: true });
});

test('GT-352 (S-351-02): the demo answers its own scripted opening question when typed', async () => {
  const { answerDemoQuestion } = await loadLandingModule();
  const hoursAnswer = answerDemoQuestion('What time do you open?', 'en');
  assert.ok(
    hoursAnswer.includes('8 in the morning') && hoursAnswer.includes('9 in the evening'),
    `hours question did not get the scripted hours bubble: ${hoursAnswer}`,
  );
  assert.ok(!hoursAnswer.includes(FALLBACK), 'hours question hit the fallback');
  assert.equal(
    answerDemoQuestion('Hi! What time do you open?', 'en'),
    hoursAnswer,
    'the exact scripted bubble1 must answer the same way',
  );
  for (const probe of [
    'hours',
    'hours of operation',
    'open hours',
    'what time do you close',
    'open',
    'close',
  ]) {
    const answer = answerDemoQuestion(probe, 'en');
    assert.ok(!answer.includes(FALLBACK), `"${probe}" hit the fallback: ${answer}`);
    assert.ok(answer.includes('8 in the morning'), `"${probe}" did not get the hours bubble: ${answer}`);
  }
});

test('GT-352 (S-351-02): every booking variant probed in batch C gets the scripted booking reply', async () => {
  const { answerDemoQuestion } = await loadLandingModule();
  for (const probe of [
    'a booking',
    'book a table for two tomorrow',
    'I want to book a table',
    'tomorrow at 6',
    'book for two',
  ]) {
    const answer = answerDemoQuestion(probe, 'en');
    assert.ok(!answer.includes(FALLBACK), `"${probe}" hit the fallback: ${answer}`);
    assert.equal(
      answer,
      'Noted. May I have your name, please?',
      `"${probe}" did not get the scripted booking reply: ${answer}`,
    );
  }
});

test('GT-352 (A-351-03): café questions get a café answer, never Chatsuki pilot pricing', async () => {
  const { answerDemoQuestion } = await loadLandingModule();
  for (const probe of ['coffee price', 'menu', 'do you deliver']) {
    const answer = answerDemoQuestion(probe, 'en');
    assert.ok(!answer.includes(FALLBACK), `"${probe}" hit the fallback: ${answer}`);
    assert.ok(
      answer.includes('fictional demo café'),
      `"${probe}" did not get the honest café line: ${answer}`,
    );
    assert.ok(
      !answer.startsWith('The pilot setup is'),
      `"${probe}" still misroutes to Chatsuki pilot pricing: ${answer}`,
    );
    assert.ok(
      answer.includes('₱1,500'),
      `"${probe}" must quote the demo price sheet, not claim the café has no prices: ${answer}`,
    );
    assert.ok(
      !answer.includes('no menu or prices'),
      `"${probe}" still claims the café has no prices to quote: ${answer}`,
    );
  }
  /* Chatsuki questions still reach the sheet, and "book a setup
     call" is a Chatsuki question, not a table booking. */
  assert.ok(
    answerDemoQuestion('How much is the pilot?', 'en').includes('₱5,500'),
    'pilot price question lost the prices answer',
  );
  assert.ok(
    answerDemoQuestion('book a setup call', 'en').includes('setup call'),
    '"book a setup call" must reach the siteBot start answer, not the table-booking reply',
  );
  assert.ok(
    !answerDemoQuestion('book a setup call', 'en').includes('May I have your name'),
    '"book a setup call" was swallowed by the booking branch',
  );
});

test('GT-352 (improvement 7): every tappable example question returns a real answer', async () => {
  const { answerDemoQuestion, DEMO_EXAMPLE_QUESTIONS } = await loadLandingModule();
  assert.deepEqual(DEMO_EXAMPLE_QUESTIONS, [
    'What time do you open?',
    'How much is the pilot?',
    'How do I start?',
  ]);
  for (const question of DEMO_EXAMPLE_QUESTIONS) {
    const answer = answerDemoQuestion(question, 'en');
    assert.ok(!answer.includes(FALLBACK), `example "${question}" hit the fallback: ${answer}`);
  }
});

test('GT-352 (A-351-12): a pre-hydration question survives in the URL and reads back', async () => {
  const { readPreHydrationDemoQuestion } = await loadLandingModule();
  assert.equal(
    readPreHydrationDemoQuestion('?q=What+time+do+you+open%3F'),
    'What time do you open?',
  );
  assert.equal(readPreHydrationDemoQuestion('?x=1&q=hours'), 'hours');
  assert.equal(readPreHydrationDemoQuestion(''), null);
  assert.equal(readPreHydrationDemoQuestion('?q=%20%20'), null);
  assert.equal(readPreHydrationDemoQuestion('?q='), null);
  const landing = read('src/components/StillSpaceLanding.tsx');
  assert.ok(
    landing.includes('<form className="chat-composer" action="/#demo" method="get"'),
    'the demo form must carry a working action and method so a pre-hydration submit keeps the question',
  );
  assert.ok(
    landing.includes('name="q"'),
    'the demo input must carry name="q" so the question reaches the URL',
  );
  assert.ok(
    landing.includes('readPreHydrationDemoQuestion(window.location.search)'),
    'the mount effect must restore the pre-hydration question',
  );
});

test('GT-352 (A-351-13): the sign-in hold shows progress, names a slow check, and resolves a failed load', () => {
  const app = read('src/App.tsx');
  assert.ok(app.includes('<progress'), 'the loading fallback must carry a progress indicator');
  assert.ok(
    app.includes('This is taking longer than usual.'),
    'a slow session check must name the stall instead of holding the bare line',
  );
  assert.ok(app.includes('Reload the page'), 'a slow check must offer a reload path');
  assert.ok(
    app.includes('setTimeout(() => setSlow(true), 10000)'),
    'the slow copy must fire on a timeout',
  );
  assert.ok(
    app.includes("nextAuthPhase(prev, 'SESSION_CHECK', null)"),
    'a failed session-check load must resolve the gate instead of holding loading forever',
  );
});

test('GT-352 (A7, improvement 6): the split and the total are stated on the cards', () => {
  const landing = read('src/components/StillSpaceLanding.tsx');
  assert.ok(
    landing.includes('pilotSplit: `${formatPeso(PILOT_DEPOSIT_PHP)} now, ${formatPeso(PILOT_BALANCE_PHP)} at the walkthrough`'),
    'the Pilot card must state the split',
  );
  assert.ok(
    landing.includes('depositSum: `${formatPeso(PILOT_DEPOSIT_PHP)} + ${formatPeso(PILOT_BALANCE_PHP)} = ${formatPeso(PILOT_PRICE_PHP)}`'),
    'the Deposit card must state the total in one line',
  );
  assert.ok(landing.includes('<p className="price-split">{t.pilotSplit}</p>'), 'the split line must render');
  assert.ok(landing.includes('<p className="price-sum">{t.depositSum}</p>'), 'the total line must render');
});

test('GT-352 (A8, A-351-06, A11): no undefined price claim, no payment the flow cannot perform', () => {
  const landing = read('src/components/StillSpaceLanding.tsx');
  assert.ok(!landing.includes('once the pilot price has passed'), 'pricingDefine still names the undefined pilot-price end');
  assert.ok(!landing.includes('past the pilot price'), 'storyRegular still names the undefined pilot-price end');
  assert.ok(!landing.includes('Pay the deposit now'), 'the Deposit card still promises an immediate payment');
  assert.ok(
    landing.includes('Sign in to reserve your pilot slot.'),
    'the Deposit card must promise only the sign-in it performs',
  );
  assert.ok(
    landing.includes('Every button above opens sign-in. No payment is taken on this page.'),
    'the pricing buttons must be labeled honestly as sign-in',
  );
  assert.ok(
    landing.includes('priceCta2: `Reserve my slot, ${formatPeso(PILOT_DEPOSIT_PHP)}`'),
    'the Deposit button must name its price',
  );
  assert.ok(
    landing.includes('priceCta3: `Book regular setup, ${formatPeso(REGULAR_PRICE_PHP)}`'),
    'the Regular button must name its price',
  );
});

test('GT-352 (A10): the Regular card lists what the extra P6,500 buys, from real facts only', () => {
  const landing = read('src/components/StillSpaceLanding.tsx');
  /* GT-352 QA blocker 1: per the standing GT-328 pin, the owner has
     not decided whether the Agent API is included in a setup price
     or an add-on, so the page must make no pricing claim about it.
     The Regular list mirrors the Pilot list and nothing more. */
  assert.equal(
    landing.includes('Agent API included'),
    false,
    'the Regular list must not claim the Agent API is included',
  );
  const regularBlock = landing.slice(landing.indexOf('<h3>Regular setup</h3>'));
  for (const item of ['{t.pilotGet1}', '{t.pilotGet2}', '{t.pilotGet3}', '{t.pilotGet4}', '{t.pilotGet5}']) {
    assert.ok(regularBlock.includes(`<li>${item}</li>`), `the Regular list is missing ${item}`);
  }
});

test('GT-352 (A-351-20, A-351-21): the support email is tappable and the page bottom starts something', () => {
  const landing = read('src/components/StillSpaceLanding.tsx');
  assert.ok(
    landing.includes('{renderFaqAnswerWithEmail(t.faqA5)}'),
    'FAQ A5 must render the support email as a mailto link',
  );
  assert.ok(
    landing.includes('{renderFaqAnswerWithEmail(t.faqA6)}'),
    'FAQ A6 must render the support email as a mailto link',
  );
  assert.ok(
    landing.includes('<a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>'),
    'the mailto link itself is missing',
  );
  assert.ok(
    landing.includes('<a href="#pricing">{t.footStartPilot}</a>'),
    'the footer needs a start link',
  );
  assert.ok(
    landing.includes('className="btn btn-solid foot-start-btn"'),
    'the signoff must be a real control, not a paragraph',
  );
});

test('GT-352 (A-351-01, A1): the header CTA and wordmark close the menu, and section 03 is in the nav', () => {
  const landing = read('src/components/StillSpaceLanding.tsx');
  assert.ok(
    landing.includes('onClick={() => setMenuOpen(false)}'),
    'the wordmark must close the open menu',
  );
  assert.ok(
    landing.includes("window.dispatchEvent(new Event('chatsuki:close-chat'))"),
    '"See the demo" must tell the widget to close',
  );
  assert.ok(landing.includes('<a href="#preview">'), 'the nav must link section 03');
  assert.ok(landing.includes('navPreview: \'The desk at work\''), 'the nav entry must name the section');
  assert.ok(
    landing.includes('<a href="#preview" onClick={() => { setMenuOpen(false); closeChatSheet(); }}>'),
    'the phone menu must link section 03 too',
  );
});

test('GT-352 (fresh-eye follow-up): every scroll control above the open chat sheet closes it first', () => {
  const landing = read('src/components/StillSpaceLanding.tsx');
  assert.ok(
    landing.includes('const closeChatSheet'),
    'the close-sheet helper must exist',
  );
  for (const href of ['#how', '#demo', '#preview', '#pricing', '#faq']) {
    assert.ok(
      landing.includes(`<a href="${href}" onClick={closeChatSheet}>`),
      `the desktop nav link ${href} must close the chat sheet before scrolling`,
    );
  }
  /* GT-365: the hero is LampDesk now (Egris V1). The same two
     controls live there and receive the helper as a prop; the
     behavior pin is unchanged, only the file it reads. */
  const lamp = read('src/components/LampDesk.tsx');
  assert.ok(
    landing.includes('<LampDesk closeChatSheet={closeChatSheet} />'),
    'the landing must hand the close-sheet helper to the lamp hero',
  );
  assert.ok(
    lamp.includes('<a className="btn btn-solid" href="#demo" onClick={closeChatSheet}>'),
    'the hero "See the demo" button must close the chat sheet before scrolling',
  );
  assert.ok(
    lamp.includes('<a className="hero-start" href="#pricing" onClick={closeChatSheet}>'),
    'the hero start anchor must close the chat sheet before scrolling',
  );
  assert.ok(
    lamp.includes('<a href="#pricing" onClick={closeChatSheet}>'),
    'the lamp note pricing link must close the chat sheet before scrolling',
  );
});

test('GT-352 (A-351-14): anchors clear the two-row tablet header and keep clearing the phone header', () => {
  const css = read('src/index.css');
  assert.ok(
    css.includes('scroll-margin-top: 5rem;'),
    'the base scroll margin must clear the single-row header',
  );
  const band = css.match(/@media \(min-width: 641px\) and \(max-width: 1120px\) \{[^}]*section\[id\] \{[^}]*scroll-margin-top: 9\.75rem;[^}]*\}[^}]*\}/);
  assert.ok(band, 'the 641-1120px band must raise the scroll margin past the two-row header');
});

test('GT-352 (NA1, NA2, NA3, improvement 17, improvement 18): the demo composer behaves', () => {
  const landing = read('src/components/StillSpaceLanding.tsx');
  const css = read('src/still-space.css');
  assert.ok(
    css.includes('font-family: var(--font-label); font-size: 16px; color: var(--ink);'),
    'the demo input must be 16px, Safari\'s no-zoom threshold',
  );
  assert.ok(
    landing.includes('if (!question || demoInFlightRef.current) return;'),
    'the demo submit must carry the in-flight guard',
  );
  assert.ok(
    landing.includes('disabled={demoSending}'),
    'Send must disable while an answer is in flight',
  );
  assert.ok(
    landing.includes("lastRow.scrollIntoView({ behavior: 'smooth', block: 'nearest' })"),
    'the new answer must scroll into view',
  );
  assert.ok(landing.includes('demoTyping'), 'the typing indicator state is missing');
  assert.ok(landing.includes('className="demo-typing"'), 'the typing indicator must render');
  assert.ok(landing.includes('enterKeyHint="send"'), 'the demo input must hint Send');
  assert.ok(landing.includes('className="demo-examples"'), 'the tappable example questions are missing');
});

test('GT-352 (NA5, NA6): the FAQ target and the skip link meet the floor and stay visible', () => {
  const css = read('src/still-space.css');
  assert.ok(
    css.includes('.ss .faq-item summary { cursor: pointer; list-style: none; min-height: 44px; display: flex; align-items: center; }'),
    'the FAQ summary must be a 44px target',
  );
  assert.ok(
    css.includes('position: absolute; left: 16px; top: -60px; z-index: 70;'),
    'the skip link must paint above the sticky header (z-60)',
  );
});

test('GT-352 (A-351-18, NA7): card buttons wrap instead of spilling', () => {
  const css = read('src/still-space.css');
  assert.ok(
    css.includes('.ss .card .btn { width: 100%; text-align: center; margin-top: auto; white-space: normal; line-height: 1.4; }'),
    'card buttons must wrap inside their border',
  );
});

test('GT-352 (NA9): the phone menu closes, returns focus, and announces', () => {
  const landing = read('src/components/StillSpaceLanding.tsx');
  assert.ok(landing.includes("event.key !== 'Escape'"), 'the menu must close on Escape');
  assert.ok(landing.includes("document.addEventListener('pointerdown', onPointerDown)"), 'the menu must close on a tap outside the header');
  assert.ok(landing.includes("window.addEventListener('scroll', onScroll, { passive: true })"), 'the menu must close on scroll');
  assert.ok(landing.includes("mobileNavRef.current?.querySelector('a')?.focus()"), 'opening the menu must move focus to the first link');
  assert.ok(landing.includes('menuButtonRef.current?.focus()'), 'Escape must return focus to the Menu button');
  assert.ok(landing.includes('<span className="sr-only" role="status">'), 'the menu state must be announced');
});

test('GT-352 (A16, A17, improvements 10, 13, 14): honest hero, hours, types, and after-start', () => {
  const landing = read('src/components/StillSpaceLanding.tsx');
  assert.ok(!landing.includes('Every Messenger message, answered.'), 'the absolute H1 must be gone');
  assert.ok(
    landing.includes("heroH1: 'Your shop\\'s Messenger front desk.'"),
    'the H1 must name what the product is, not guarantee every message',
  );
  assert.ok(landing.includes('<p className="demo-hours">{t.demoHours}</p>'), 'the demo hours line is missing');
  assert.ok(landing.includes('<p className="demo-types">{t.demoTypes}</p>'), 'the business-types line is missing');
  /* GT-365: the start anchor moved into the lamp hero with the
     rest of the hero; same anchor, same close-sheet behavior. */
  const lamp = read('src/components/LampDesk.tsx');
  assert.ok(lamp.includes('<a className="hero-start" href="#pricing" onClick={closeChatSheet}>'), 'the hero start anchor is missing');
  assert.ok(landing.includes('<div className="after-start">'), 'the After you start strip is missing');
  assert.ok(landing.includes('afterStart1:'), 'the strip must ground its first step in the process answer');
});

test('GT-352 (A-351-19): the breakpoint flips are staggered, not one cliff', () => {
  const css = read('src/still-space.css');
  assert.ok(css.includes('@media (max-width: 1120px)'), 'the nav must flip at 1120px, not 1080px');
  assert.ok(!css.includes('@media (max-width: 1080px)'), 'the old 1080px nav flip must be gone');
  const block900 = css.slice(css.indexOf('@media (max-width: 900px)'));
  assert.ok(
    !block900.slice(0, block900.indexOf('@media (max-width: 820px)')).includes('.ss .steps, .ss .cards, .ss .faq-list'),
    'the 900px block must no longer flip the grids',
  );
  assert.ok(
    css.includes('@media (max-width: 820px) {\n  .ss .steps, .ss .cards, .ss .faq-list { grid-template-columns: 1fr; gap: 24px; }'),
    'the grids must stack at 820px instead (GT-355: stacked gap 24px)',
  );
  assert.ok(css.includes('@media (max-width: 700px)'), 'the hero column must flip at 700px, not 640px');
  assert.ok(
    css.includes('.ss .perspective-stage { perspective: none; flex-direction: column; }'),
    'the preview stacking rule must survive the move',
  );
});

test('GT-352 (A18): the snapshot carries the preview, the renumbering, and the new copy', () => {
  const html = read('index.html');
  assert.ok(html.includes('The desk at work'), 'the snapshot must carry the preview section');
  assert.ok(html.includes('04 · <span class="sec-label">One-time</span>'), 'the snapshot pricing must number 04');
  assert.ok(html.includes('05 · <span class="sec-label">Questions</span>'), 'the snapshot FAQ must number 05');
  /* GT-365: the lamp hero H1 replaced the old hero H1 in the
     snapshot; the old line survives only in the footer signoff. */
  assert.ok(
    html.includes('Chatsuki is the front desk that keeps answering after your shop closes'),
    'the snapshot must carry the lamp hero H1',
  );
  assert.ok(!html.includes('Every Messenger message, answered.'), 'the snapshot still carries the old H1');
  assert.ok(!html.includes('once the pilot price has passed'), 'the snapshot still carries the undefined claim');
  assert.ok(html.includes('action="/#demo"'), 'the snapshot form must carry the preserving action');
  assert.ok(html.includes('After you start'), 'the snapshot must carry the after-start strip');
  assert.ok(html.includes('₱2,750 + ₱2,750 = ₱5,500'), 'the snapshot must carry the deposit total');
  /* GT-352 QA re-check: the snapshot preview H2 must match the
     hydrated H2, and the snapshot must carry neither the removed
     Agent API pricing claim nor the removed dashboard claim. */
  assert.ok(html.includes('Six messages in, a booked table out.'), 'the snapshot must carry the new preview H2');
  assert.ok(!html.includes('One message in, a booked table out.'), 'the snapshot still carries the old preview H2');
  assert.ok(!html.includes('Agent API included'), 'the snapshot still claims the Agent API is included');
  assert.ok(!html.includes('Ready in your dashboard.'), 'the snapshot still carries the dashboard claim');
});

test('GT-352: no em dashes in the changed landing files', () => {
  for (const file of [
    'src/components/StillSpaceLanding.tsx',
    'src/App.tsx',
    'src/still-space.css',
    'src/index.css',
    'index.html',
  ]) {
    assert.equal(read(file).includes('—'), false, `${file} contains an em dash`);
  }
});
