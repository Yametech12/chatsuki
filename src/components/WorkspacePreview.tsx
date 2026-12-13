import { useState } from 'react';

/*
  GT-346: the salvaged 3D layered workspace preview. Only the
  concept comes from the Dec 3 pasted redesign (perspective stage,
  tilted main card, two floating layers, hover straighten/deepen,
  a Replay control); everything else is rebuilt to the locked
  rules. The paste's content is NOT adopted: no clinic price list,
  no external-service claims (the engine is off), no invented
  stats, no off-palette orange, no winking mascot.

  The salvage uses the site's real demo content instead: the Kape
  Kalma cafe exchange from the demo section, the lead it captures,
  and the booking it saves. The layers are the OUTPUT of the flow,
  so the Replay control is the engine (Standard v3): it steps
  through the six-message exchange, the lead card fills in when
  the name is captured (step 5) and the booking card when the
  booking confirms (step 6).
  GT-352 (A4): the flow mounts at step 1 and steps through from
  there, so the "step by step" sub is true on first paint.
  GT-352 (A3): the exchange is the same one the demo above shows,
  and the section says so; it is labeled as the step-by-step
  walkthrough of that exchange, not a second example. No second
  exchange is invented: no other cafe exchange exists on the page
  (the matcher topics are Chatsuki product questions, and
  pickleball appears only as a business-type example), so any
  "different" exchange would invent business facts.
*/

export interface PreviewMessage {
  who: 'customer' | 'chatsuki';
  text: string;
}

export const PREVIEW_MESSAGES: ReadonlyArray<PreviewMessage> = [
  { who: 'customer', text: 'Hi! What time do you open?' },
  {
    who: 'chatsuki',
    text: 'Hello! Kape Kalma opens at 8 in the morning and closes at 9 in the evening. Would you like to book a table?',
  },
  { who: 'customer', text: 'Yes, for two, tomorrow at 6.' },
  { who: 'chatsuki', text: 'Noted. May I have your name, please?' },
  { who: 'customer', text: 'Ana Santos.' },
  {
    who: 'chatsuki',
    text: 'Thank you, Ana. Your table for two tomorrow at 6 is booked. See you then.',
  },
];

export const PREVIEW_STEP_COUNT = PREVIEW_MESSAGES.length;

export const LEAD_STEP = 5;
export const BOOKING_STEP = 6;

export function nextPreviewStep(step: number): number {
  /* GT-348 (Sim1000 S1): the restart must show content, never an
     empty feed. Wrapping 6 to 0 blanked the card on the first
     Replay click, so the restart goes to step 1 (first message)
     instead. */
  return step >= PREVIEW_STEP_COUNT ? 1 : step + 1;
}

export function previewStepLabel(step: number): string {
  /* GT-352 (A-351-17, NA8): the short "Replay" label fits the head
     row beside "Kape Kalma · Messenger" at every width the card
     reaches, so the head stays one row in both button states and
     never jumps mid-interaction. */
  return step >= PREVIEW_STEP_COUNT ? 'Replay' : 'Next step';
}

export function previewStepCounter(step: number): string {
  /* GT-352 (A5, improvement 16): the rendered step counter. */
  return `Step ${step} of ${PREVIEW_STEP_COUNT}`;
}

export function WorkspacePreview() {
  /* GT-352 (A4): mount at step 1, not finished at step 6. The
     sub promises "step by step", so first paint shows the first
     message and the flow steps from there. */
  const [step, setStep] = useState(1);
  const shown = PREVIEW_MESSAGES.slice(0, step);

  return (
    <section id="preview" aria-labelledby="preview-title" className="workspace-preview">
      <div className="wrap">
        <p className="secnum">
          03 · <span className="sec-label">The desk at work</span>
        </p>
        <h2 id="preview-title">Six messages in, a booked table out.</h2>
        <p className="sec-sub">
          The same exchange from the demo above, replayed step by step: the conversation, the lead it captures,
          and the booking it saves.
        </p>
        <div className="perspective-stage">
          <div className="layered-card-main">
            <div className="workspace-preview-head">
              <p>
                <span>Kape Kalma · Messenger</span>{' '}
                <span className="hero-desk-tag">Demo</span>
              </p>
              {/* GT-346 D-01 fix: no aria-label here. The visible label
                  ("Next step" / "Replay") must BE the
                  accessible name (WCAG 2.5.3 Label in Name); a fixed
                  aria-label hid both visible labels from it. */}
              <button
                className="btn btn-outline workspace-replay-btn"
                type="button"
                onClick={() => setStep(nextPreviewStep(step))}
              >
                {previewStepLabel(step)}
              </button>
            </div>
            <div aria-live="polite">
              {shown.map((message, index) => (
                <div
                  key={index}
                  className={`chat-row ${message.who === 'customer' ? 'customer' : 'chatsuki'}`}
                >
                  <p className="who">{message.who === 'customer' ? 'Customer' : 'Chatsuki'}</p>
                  <div className="bubble">{message.text}</div>
                </div>
              ))}
            </div>
            <p className="workspace-preview-counter" aria-live="polite">
              {previewStepCounter(step)}
            </p>
          </div>
          <div
            className={`layered-float-1${step >= LEAD_STEP ? '' : ' is-hidden'}`}
            aria-hidden={step >= LEAD_STEP ? undefined : true}
          >
            <p className="float-label">Lead captured</p>
            <p className="float-name">Ana Santos</p>
            <p>Table for two, tomorrow 6pm.</p>
            <p>Ready in your dashboard.</p>
          </div>
          <div
            className={`layered-float-2${step >= BOOKING_STEP ? '' : ' is-hidden'}`}
            aria-hidden={step >= BOOKING_STEP ? undefined : true}
          >
            <p className="float-label">Booking saved</p>
            <p>Table for two, tomorrow at 6pm.</p>
            <p>Booked for Ana Santos.</p>
          </div>
        </div>
        <p className="workspace-preview-caption">
          Demo conversation. Kape Kalma is a fictional café inside this demo.
        </p>
        {/* GT-352 (A1, A2, improvement 15): the section ends with a
            next step, not a dead end. The CTA reuses the existing
            pricing anchor and the demo's own "See pricing and
            start" wording; the price line renders the exact pilot
            price, P5,500, with no monthly fee. */}
        <p className="workspace-preview-next">
          <a className="btn btn-solid" href="#pricing">See pricing and start</a>
        </p>
        <p className="workspace-preview-price">Pilot P5,500, no monthly fee.</p>
      </div>
    </section>
  );
}
