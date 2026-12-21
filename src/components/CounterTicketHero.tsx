import { useEffect, useRef, useState, type FormEvent } from 'react';
import { answerDemoQuestion } from './StillSpaceLanding';
/* Styles: counter-ticket.css, imported by StillSpaceLanding after still-space.css so the ticket tokens win. */

/*
  Counter Ticket hero (Dec 22 redesign): the mechanism is the product
  data model. A customer question becomes Ticket #001 and moves
  Asked -> Answered -> Lead captured -> Owner notified. A question
  outside the shop sheet stamps Passed to owner instead of inventing
  an answer. This is a labelled preview: nothing is sent anywhere,
  and Messenger setup is done with the owner at the live walkthrough.
*/

export function nextTableSlots(now = new Date()): string[] {
  const slots: string[] = [];
  const cursor = new Date(now);
  cursor.setSeconds(0, 0);
  cursor.setMinutes(cursor.getMinutes() + 60);
  cursor.setMinutes(Math.ceil(cursor.getMinutes() / 30) * 30);
  while (slots.length < 4) {
    const hour = cursor.getHours() + cursor.getMinutes() / 60;
    if (hour < 8) cursor.setHours(8, 0, 0, 0);
    else if (hour > 20.5) { cursor.setDate(cursor.getDate() + 1); cursor.setHours(8, 0, 0, 0); }
    else {
      const day = cursor.toDateString() === now.toDateString() ? '' : 'Tomorrow ';
      slots.push(day + cursor.toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' }));
      cursor.setMinutes(cursor.getMinutes() + 30);
    }
  }
  return slots;
}

type TicketState = 'waiting' | 'answered' | 'lead' | 'passed';

const CHIPS: Array<{ label: string; answer: string; state: TicketState }> = [
  {
    label: 'Open pa ba kayo?',
    answer: 'Open po kami today until 9 PM. Gusto niyo po bang magpa-reserve ng table?',
    state: 'answered',
  },
  {
    label: 'May parking ba?',
    answer: 'Meron pong parking sa harap ng cafe. Ilan po kayo mamaya?',
    state: 'answered',
  },
  {
    label: 'Pwede magpa-reserve?',
    answer: 'Pwede po. Pili po kayo ng oras, tapos kukunin ko ang name at mobile number niyo para sa shop.',
    state: 'answered',
  },
  {
    label: 'Nagke-cater ba kayo ng kasal?',
    answer:
      'Hindi po iyon nasa price sheet namin, kaya ipapasa ko po ito sa owner para hindi ako mag-imbento ng sagot.',
    state: 'passed',
  },
];

const STATES = ['Asked', 'Answered', 'Lead captured', 'Owner notified'] as const;

export function CounterTicketHero({
  closeChatSheet,
  brandIconSrc,
}: {
  closeChatSheet: () => void;
  brandIconSrc: string;
}) {
  const [question, setQuestion] = useState('');
  const [asked, setAsked] = useState('');
  const [answer, setAnswer] = useState('');
  const [state, setState] = useState<TicketState>('waiting');
  const [slot, setSlot] = useState<string | null>(null);
  const [slots, setSlots] = useState<string[]>(() => nextTableSlots());
  const [announcement, setAnnouncement] = useState('');
  const timers = useRef<number[]>([]);

  useEffect(() => {
    const tick = () => { const next = nextTableSlots(); setSlots(next); setSlot((cur) => (cur && next.includes(cur) ? cur : null)); };
    const id = window.setInterval(tick, 30000);
    return () => window.clearInterval(id);
  }, []);
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);

  const applyAnswer = (q: string, full: string, next: TicketState) => {
    setAsked(q);
    setAnswer(full);
    setState(next);
    setSlot(null);
setAnnouncement(`${q} ${full}${next === 'passed' ? ' Passed to owner.' : ''}`);
  };

  const ask = (raw: string) => {
    const q = raw.trim();
    if (!q) return;
    const chip = CHIPS.find((c) => c.label === q);
    if (chip) {
      applyAnswer(q, chip.answer, chip.state);
      return;
    }
    const full = answerDemoQuestion(q, 'en');
    applyAnswer(q, full, full.includes('Passed to owner') ? 'passed' : 'answered');
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    ask(question);
    setQuestion('');
  };

  const pickSlot = (s: string) => {
    setSlot(s);
    setState('lead');
    setAnnouncement(`Lead captured for ${s}. Owner notified in this preview.`);
  };

  const doneCount = state === 'waiting' ? 0 : state === 'lead' ? 4 : 2;

  return (
    <section id="hero" className="ct-hero" aria-labelledby="hero-title">
      <div className="wrap ct-hero-grid">
        <div className="ct-hero-copy">
          <p className="ct-eyebrow">Counter ticket front desk</p>
          <h1 id="hero-title" className="ct-h1">
            Every customer question becomes a ticket you can act on.
          </h1>
          <p className="ct-lead">
            Chatsuki is built to answer on your Facebook Page from your own price sheet,
            collect booking details, and save the lead to your dashboard. We set it up together in your walkthrough.
          </p>
          <div className="ct-cta">
            <a className="btn btn-solid" href="#pricing" onClick={closeChatSheet}>
              Start the ₱5,500 pilot
            </a>
            <a className="btn btn-outline" href="#demo" onClick={closeChatSheet}>
              Try the counter demo
            </a>
          </div>
          <p className="ct-price-note">
            Pilot ₱5,500 one-time, ₱2,750 deposit, regular setup ₱12,000. No monthly fee.{' '}
            <a href="#pricing" onClick={closeChatSheet}>
              See pricing
            </a>
          </p>
        </div>

        <div className="ct-ticket" role="group" aria-label="Counter ticket preview">
          <div className="ct-ticket-head">
            <div>
              <p className="ct-ticket-shop">Kape Kalma counter</p>
              <p className="ct-ticket-sub">Fictional demo cafe</p>
            </div>
            <div className="ct-ticket-meta">
              <span className="ct-ticket-no">Ticket #001</span>
              <span className="ct-preview-tag">Preview counter</span>
            </div>
          </div>

          <ol className="ct-states" aria-label="Ticket states">
            {STATES.map((label, i) => (
              <li key={label} className={i < doneCount ? 'ct-state is-done' : 'ct-state'}>
                <span aria-hidden="true">{i < doneCount ? '✓' : i + 1}</span>
                {label}
              </li>
            ))}
          </ol>
          {state === 'passed' ? <p className="ct-stamp ct-stamp-passed">Passed to owner</p> : null}
          {state === 'lead' ? <p className="ct-stamp ct-stamp-lead">Lead captured · Owner notified</p> : null}

          <div className="ct-chips" role="group" aria-label="Example customer questions">
            {CHIPS.map((chip) => (
              <button
                key={chip.label}
                type="button"
                className="ct-chip"
                aria-pressed={asked === chip.label}
                onClick={() => ask(chip.label)}
              >
                {chip.label}
              </button>
            ))}
          </div>

          <div className="ct-exchange" aria-live="polite">
            {asked ? (
              <p className="ct-msg ct-msg-customer">{asked}</p>
            ) : (
              <p className="ct-msg ct-msg-waiting">Tap a question. The ticket fills in.</p>
            )}
            {answer ? (
              <p className="ct-msg ct-msg-bot">
                <img src={brandIconSrc} alt="" width={96} height={96} className="ct-stamp-cat" />
                {answer}
              </p>
            ) : null}
          </div>
          <p className="sr-only" role="status">
            {announcement}
          </p>

          <form className="ct-askrow" action="/#demo" method="get" onSubmit={onSubmit}>
            <label className="sr-only" htmlFor="ct-ask">
              Or ask the preview counter
            </label>
            <input
              id="ct-ask"
              name="q"
              type="text"
              enterKeyHint="send"
              placeholder="Or ask anything"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
            />
            <button type="submit" className="btn btn-solid">
              Ask
            </button>
          </form>

          <div className="ct-book">
            <h2>Note a table</h2>
            <p>Pick a time and the lead stub fills in. Preview only, nothing is sent anywhere.</p>
            <div className="ct-slots" role="group" aria-label="Table times">
              {slots.map((s) => (
                <button
                  key={s}
                  type="button"
                  className={slot === s ? 'ct-slot is-selected' : 'ct-slot'}
                  aria-pressed={slot === s}
                  onClick={() => pickSlot(s)}
                >
                  {s}
                </button>
              ))}
            </div>
            <div className="ct-stub" aria-live="polite">
              <span>Lead stub</span>
              <strong>{slot ? `Table time noted: ${slot}` : 'Waiting for a time'}</strong>
              <span>{slot ? 'Owner receives this slip in the dashboard.' : 'The owner receives this slip.'}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
