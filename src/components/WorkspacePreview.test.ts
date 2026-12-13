import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BOOKING_STEP,
  LEAD_STEP,
  PREVIEW_MESSAGES,
  PREVIEW_STEP_COUNT,
  nextPreviewStep,
  previewStepCounter,
  previewStepLabel,
} from './WorkspacePreview';

/*
  GT-346 pins for the salvaged 3D layered workspace preview. The
  step machine, the demo copy, and the copy guards keep a future
  edit from silently reintroducing the paste's banned claims
  (live sync, "0 Missed", dental prices) or breaking the replay.
*/

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

function readRepoFile(path: string): string {
  return readFileSync(join(repoRoot, path), 'utf8');
}

test('GT-348: the replay steps through all six messages and restarts at step 1, never blank (Sim1000 S1)', () => {
  assert.equal(PREVIEW_STEP_COUNT, 6);
  assert.equal(LEAD_STEP, 5);
  assert.equal(BOOKING_STEP, 6);
  let step = 0;
  for (let expected = 1; expected <= 6; expected += 1) {
    step = nextPreviewStep(step);
    assert.equal(step, expected, `step ${expected - 1} must advance to ${expected}`);
  }
  assert.equal(nextPreviewStep(step), 1, 'step 6 must restart at step 1, not wrap to 0');
});

test('GT-348: the first Replay click from the finished state shows the first message (Sim1000 S1)', () => {
  const restarted = nextPreviewStep(PREVIEW_STEP_COUNT);
  assert.equal(restarted, 1, 'restarting from step 6 must land on step 1');
  const shown = PREVIEW_MESSAGES.slice(0, restarted);
  assert.equal(shown.length, 1, 'the restarted feed must show one message, never an empty feed');
  assert.equal(shown[0].who, 'customer');
  assert.equal(shown[0].text, 'Hi! What time do you open?');
  assert.equal(previewStepLabel(restarted), 'Next step', 'the button must offer the next step after a restart');
  /* The step machine must never produce step 0: no state in the
     cycle shows an empty feed. */
  let step = 0;
  for (let clicks = 0; clicks < 20; clicks += 1) {
    step = nextPreviewStep(step);
    assert.ok(step >= 1 && step <= 6, `step must stay in 1..6, got ${step}`);
    assert.ok(PREVIEW_MESSAGES.slice(0, step).length >= 1, 'the feed must never be empty');
  }
});

test('GT-348: the preview head and the demo chat head use locked ink, no indigo, no divider hairline (Sim1000 S2/S3)', () => {
  const css = readRepoFile('src/still-space.css');
  for (const selector of ['.ss .workspace-preview-head {', '.ss .chat-head {']) {
    const at = css.indexOf(selector);
    assert.ok(at >= 0, `the ${selector} rule is missing`);
    const block = css.slice(at, css.indexOf('}', at));
    assert.ok(
      block.includes('color: var(--ink);'),
      `${selector} must use the locked ink token`,
    );
    assert.ok(
      !block.includes('var(--indigo)'),
      `${selector} must not use indigo, a seventh color outside the six locked tokens`,
    );
    assert.ok(
      !block.includes('border-bottom'),
      `${selector} must not carry a divider hairline`,
    );
  }
  /* No indigo anywhere in the new section: the GT-346 block holds
     only the preview rules, and the head was its one indigo use. */
  const gt346At = css.indexOf('/* GT-346:');
  assert.ok(gt346At >= 0, 'the GT-346 CSS block is missing');
  const gt346Block = css.slice(gt346At);
  assert.ok(
    !gt346Block.includes('var(--indigo)'),
    'the new preview section must not use indigo anywhere',
  );
});

test('GT-352: the replay button label is Next step until the flow is complete, then Replay', () => {
  for (let step = 0; step < 6; step += 1) {
    assert.equal(previewStepLabel(step), 'Next step');
  }
  assert.equal(previewStepLabel(6), 'Replay');
});

test('GT-346: the preview replays the site demo exchange, in order, roles alternating', () => {
  assert.deepEqual(
    PREVIEW_MESSAGES.map((message) => message.who),
    ['customer', 'chatsuki', 'customer', 'chatsuki', 'customer', 'chatsuki'],
  );
  assert.deepEqual(
    PREVIEW_MESSAGES.map((message) => message.text),
    [
      'Hi! What time do you open?',
      'Hello! Kape Kalma opens at 8 in the morning and closes at 9 in the evening. Would you like to book a table?',
      'Yes, for two, tomorrow at 6.',
      'Noted. May I have your name, please?',
      'Ana Santos.',
      'Thank you, Ana. Your table for two tomorrow at 6 is booked. See you then.',
    ],
  );
});

test('GT-346: the preview carries none of the paste banned claims', () => {
  const component = readRepoFile('src/components/WorkspacePreview.tsx');
  const banned: Array<string> = [
    '0 Missed',
    'sync',
    'Telegram',
    'Calendar',
    'Sheet',
    'F96A1B',
    'Dental',
    '0917',
    'Auto-Desk',
    '1,200',
    '1,500',
    '\u2014',
  ];
  for (const fragment of banned) {
    assert.ok(
      !component.toLowerCase().includes(fragment.toLowerCase()),
      `WorkspacePreview must not carry the banned fragment "${fragment}"`,
    );
  }
  /* The paste's LIVE badge is a rendered ">LIVE<" label; the plain
     substring would also match the aria-live accessibility
     attribute, which the feed keeps (GT-335 F-08 pattern). */
  assert.ok(
    !component.includes('>LIVE<'),
    'WorkspacePreview must not carry the paste LIVE badge',
  );
  assert.ok(
    !component.includes('\u2014'),
    'WorkspacePreview must not carry an em dash',
  );
});

test('GT-346: the staging keeps the paste perspective and tilt values in Still Space', () => {
  const css = readRepoFile('src/still-space.css');
  assert.ok(
    css.includes('perspective: 1400px'),
    'the stage is missing the 1400px perspective',
  );
  assert.ok(
    css.includes('rotateY(-4deg) rotateX(2deg)'),
    'the main card is missing its rest tilt',
  );
  assert.ok(
    css.includes('transform: rotateY(0deg) rotateX(0deg)'),
    'the main card does not straighten on hover',
  );
  assert.ok(
    css.includes('translateZ(36px) translateY(-10px)'),
    'float 1 is missing its rest depth',
  );
  assert.ok(
    css.includes('translateZ(54px) translateY(8px)'),
    'float 2 is missing its rest depth',
  );
  assert.ok(
    css.includes('translateZ(48px) translateY(-14px)'),
    'float 1 does not deepen on hover',
  );
  assert.ok(
    css.includes('translateZ(68px) translateY(12px)'),
    'float 2 does not deepen on hover',
  );
  assert.ok(
    css.includes('transition: transform 0.4s var(--ease-out)'),
    'the tilt does not run on the 0.4s ease-out curve',
  );
  assert.ok(
    css.includes('.ss .perspective-stage:hover .layered-card-main'),
    'the hover straighten rule is missing',
  );
});

test('GT-346: the floats sit in side gutters and overlap the card by 24px only (fresh-eye D1/D2)', () => {
  const css = readRepoFile('src/still-space.css');
  const stageAt = css.indexOf('.ss .perspective-stage {');
  assert.ok(stageAt >= 0, 'the perspective-stage rule is missing');
  const stageBlock = css.slice(stageAt, css.indexOf('}', stageAt));
  assert.ok(
    stageBlock.includes('display: flex;'),
    'the stage is not a flex row',
  );
  const cardAt = css.indexOf('.ss .layered-card-main {');
  assert.ok(cardAt >= 0, 'the layered-card-main rule is missing');
  const cardBlock = css.slice(cardAt, css.indexOf('}', cardAt));
  assert.ok(
    cardBlock.includes('padding: 20px 32px 20px;'),
    'the card does not carry 32px side padding for the float overlap (GT-355: top/bottom tightened 28px/24px to 20px, sides stay 32px)',
  );
  const float1At = css.indexOf('.ss .layered-float-1 {');
  assert.ok(float1At >= 0, 'the float 1 rule is missing');
  const float1Block = css.slice(float1At, css.indexOf('}', float1At));
  assert.ok(
    float1Block.includes('margin-right: -24px;'),
    'float 1 does not overlap the card by 24px',
  );
  assert.ok(
    float1Block.includes('order: -1;'),
    'float 1 is not placed left of the card',
  );
  const float2At = css.indexOf('.ss .layered-float-2 {');
  assert.ok(float2At >= 0, 'the float 2 rule is missing');
  const float2Block = css.slice(float2At, css.indexOf('}', float2At));
  assert.ok(
    float2Block.includes('margin-left: -24px;'),
    'float 2 does not overlap the card by 24px',
  );
});

test('GT-346: the tilt is off under reduced motion and flat on phones', () => {
  const css = readRepoFile('src/still-space.css');
  const reducedAt = css.lastIndexOf('@media (prefers-reduced-motion: reduce)');
  assert.ok(reducedAt >= 0, 'the reduced-motion block is missing');
  const reducedBlock = css.slice(reducedAt);
  assert.ok(
    reducedBlock.includes('.ss .layered-card-main'),
    'reduced motion does not cover the main card tilt',
  );
  assert.ok(
    reducedBlock.includes('.ss .workspace-preview .chat-row'),
    'reduced motion does not cover the step-row animation',
  );
  assert.ok(
    css.includes('.ss .perspective-stage { perspective: none; flex-direction: column; }'),
    'the phone block does not switch the stage to a flat column',
  );
  assert.ok(
    css.includes('.ss .layered-float-1,\n  .ss .layered-float-2,\n  .ss .perspective-stage:hover .layered-float-1,\n  .ss .perspective-stage:hover .layered-float-2,\n  .ss .perspective-stage:focus-within .layered-float-1,\n  .ss .perspective-stage:focus-within .layered-float-2 {\n    order: 0;\n    flex: none;\n    width: auto;\n    margin: 16px 0 0;\n    align-self: stretch;\n    transform: none;\n  }'),
    'the phone block does not stack the floats flat under the main card',
  );
});

test('GT-346: the landing wires the preview between demo and pricing and renumbers the sections', () => {
  const landing = readRepoFile('src/components/StillSpaceLanding.tsx');
  assert.ok(
    landing.includes("import { WorkspacePreview } from './WorkspacePreview';"),
    'the landing does not import WorkspacePreview',
  );
  assert.ok(
    landing.includes('<WorkspacePreview />'),
    'the landing does not render WorkspacePreview',
  );
  const previewAt = landing.indexOf('<WorkspacePreview />');
  const demoAt = landing.indexOf('id="demo"');
  const pricingAt = landing.indexOf('id="pricing"');
  assert.ok(
    demoAt >= 0 && previewAt > demoAt && pricingAt > previewAt,
    'the preview must sit between the demo and pricing sections',
  );
  assert.ok(
    landing.includes('04 ·'),
    'pricing did not renumber to 04',
  );
  assert.ok(
    landing.includes('05 ·'),
    'FAQ did not renumber to 05',
  );
});

test('GT-352 (A4, A5, improvement 16): the preview mounts at step 1 with a rendered Step N of 6 counter', () => {
  const component = readRepoFile('src/components/WorkspacePreview.tsx');
  assert.ok(
    component.includes('useState(1)'),
    'the preview must mount at step 1, not finished at step 6',
  );
  assert.ok(
    !component.includes('useState(PREVIEW_STEP_COUNT)'),
    'the preview must not mount finished while the sub promises step by step',
  );
  assert.equal(previewStepCounter(1), 'Step 1 of 6', 'first paint must read Step 1 of 6');
  assert.equal(previewStepCounter(6), 'Step 6 of 6', 'the finished state must read Step 6 of 6');
  assert.ok(
    component.includes('{previewStepCounter(step)}'),
    'the counter must render the live step',
  );
  assert.ok(
    component.includes('workspace-preview-counter'),
    'the counter needs its preview class',
  );
  const css = readRepoFile('src/still-space.css');
  assert.ok(
    css.includes('.ss .workspace-preview-counter {'),
    'the counter rule is missing',
  );
});

test('GT-352 (A1, A2, improvement 15): section 03 ends with a pricing CTA and a rendered pilot price', () => {
  const component = readRepoFile('src/components/WorkspacePreview.tsx');
  assert.ok(
    component.includes('<a className="btn btn-solid" href="#pricing">See pricing and start</a>'),
    'the next-step CTA must reuse the demo wording and the pricing anchor',
  );
  assert.ok(
    component.includes('Pilot P5,500, no monthly fee.'),
    'the preview must render the exact pilot price, P5,500 with no monthly fee',
  );
  assert.ok(
    component.includes('workspace-preview-next'),
    'the CTA needs its preview class',
  );
  const css = readRepoFile('src/still-space.css');
  assert.ok(
    css.includes('.ss .workspace-preview-next {'),
    'the next-step rule is missing',
  );
  assert.ok(
    css.includes('.ss .workspace-preview-price {'),
    'the price-line rule is missing',
  );
});

test('GT-352 (A3, A6): the headline matches the six-message flow and the section names the repeat honestly', () => {
  const component = readRepoFile('src/components/WorkspacePreview.tsx');
  assert.ok(
    component.includes('Six messages in, a booked table out.'),
    'the headline must match the six-message flow',
  );
  assert.ok(
    !component.includes('One message in'),
    'the old one-message headline must be gone',
  );
  assert.ok(
    component.includes('The same exchange from the demo above, replayed step by step'),
    'the sub must label the preview as the walkthrough of the same exchange, not a second example',
  );
  /* The exchange itself is unchanged: the GT-346 test above pins
     PREVIEW_MESSAGES to the demo exchange in order, so the section
     replays the same exchange it names. No second exchange is
     invented here. */
});

test('GT-352 (A13): the tilt and deepening answer keyboard focus the way they answer hover', () => {
  const css = readRepoFile('src/still-space.css');
  assert.ok(
    css.includes('.ss .perspective-stage:focus-within .layered-card-main'),
    'the main card does not straighten on focus-within',
  );
  assert.ok(
    css.includes('.ss .perspective-stage:focus-within .layered-float-1'),
    'float 1 does not deepen on focus-within',
  );
  assert.ok(
    css.includes('.ss .perspective-stage:focus-within .layered-float-2'),
    'float 2 does not deepen on focus-within',
  );
  /* Reduced motion still pins the focus straighten flat. */
  const reducedAt = css.lastIndexOf('@media (prefers-reduced-motion: reduce)');
  assert.ok(reducedAt >= 0, 'the reduced-motion block is missing');
  const reducedBlock = css.slice(reducedAt);
  assert.ok(
    reducedBlock.includes('.ss .perspective-stage:focus-within .layered-card-main'),
    'reduced motion does not cover the focus straighten',
  );
  assert.ok(
    reducedBlock.includes('.ss .perspective-stage:focus-within .layered-float-2'),
    'reduced motion does not cover the focus deepen',
  );
  /* Phones stay flat on focus too: transforms off below 900px. */
  assert.ok(
    css.includes('.ss .perspective-stage:focus-within .layered-card-main {\n    order: 0;\n    transform: none;\n  }'),
    'the phone block does not pin the focus straighten flat',
  );
});

test('GT-352 (A15): hidden floats collapse out of the layout', () => {
  const css = readRepoFile('src/still-space.css');
  const at = css.indexOf('.ss .layered-float-1.is-hidden,');
  assert.ok(at >= 0, 'the hidden-float rule is missing');
  const block = css.slice(at, css.indexOf('}', at));
  assert.ok(
    block.includes('display: none;'),
    'a hidden float must take no layout space, not just hide',
  );
});

test('GT-352 (A-351-17, NA8): the head stays one row in both button states', () => {
  /* The finished label is short: "Replay" (6 chars) beside the
     head label fits the 317px card inner at 901px (label about
     205px + gap 12px + button about 77px = about 294px), where
     "Replay the booking" needed about 379-384px and wrapped. */
  assert.equal(previewStepLabel(6), 'Replay', 'the finished label must fit the head row');
  assert.ok(
    previewStepLabel(6).length < previewStepLabel(1).length,
    'the finished label must be no longer than the Next step label',
  );
  const css = readRepoFile('src/still-space.css');
  const at = css.indexOf('.ss .workspace-preview-head {');
  assert.ok(at >= 0, 'the preview head rule is missing');
  const block = css.slice(at, css.indexOf('}', at));
  assert.ok(
    block.includes('flex-wrap: nowrap;'),
    'the head must never wrap the button below the label',
  );
  assert.ok(
    !block.includes('flex-wrap: wrap;'),
    'the old wrapping head must be gone',
  );
  const btnAt = css.indexOf('.ss .workspace-replay-btn {');
  assert.ok(btnAt >= 0, 'the replay button rule is missing');
  const btnBlock = css.slice(btnAt, css.indexOf('}', btnAt));
  assert.ok(
    btnBlock.includes('flex-shrink: 0;'),
    'the button must never shrink off the row',
  );
});
