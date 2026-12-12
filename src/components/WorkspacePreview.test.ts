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

test('GT-346: the replay steps through all six messages and cycles back to the start', () => {
  assert.equal(PREVIEW_STEP_COUNT, 6);
  assert.equal(LEAD_STEP, 5);
  assert.equal(BOOKING_STEP, 6);
  let step = 0;
  for (let expected = 1; expected <= 6; expected += 1) {
    step = nextPreviewStep(step);
    assert.equal(step, expected, `step ${expected - 1} must advance to ${expected}`);
  }
  assert.equal(nextPreviewStep(step), 0, 'step 6 must cycle back to 0');
});

test('GT-346: the replay button label is Next step until the flow is complete, then Replay', () => {
  for (let step = 0; step < 6; step += 1) {
    assert.equal(previewStepLabel(step), 'Next step');
  }
  assert.equal(previewStepLabel(6), 'Replay the booking');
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
    cardBlock.includes('padding: 28px 32px 24px;'),
    'the card does not carry 32px side padding for the float overlap',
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
    css.includes('.ss .layered-float-1,\n  .ss .layered-float-2,\n  .ss .perspective-stage:hover .layered-float-1,\n  .ss .perspective-stage:hover .layered-float-2 {\n    order: 0;\n    flex: none;\n    width: auto;\n    margin: 16px 0 0;\n    align-self: stretch;\n    transform: none;\n  }'),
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
