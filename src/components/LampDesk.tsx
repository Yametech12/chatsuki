import { useEffect, useRef, useState, type FormEvent } from 'react';
import { answerDemoQuestion } from './StillSpaceLanding';
import './lamp-desk.css';

/* V1 "The Lamp Is the Desk" (Mission 10, Iris 1st): the desk is the
   first screen, the definition line is the only headline, a timer
   ticks beside the input while the answer types. Every simulation
   element is labelled "Preview simulation"; the verb is "note",
   never "hold"; no reference numbers, no confirmed/booked language. */

const CHIPS = ['What time do you open?', 'How much is the pilot?', 'Can I book a table?'];
export function nextTableSlots(now = new Date()): string[] {
  const start = new Date(now);
  start.setSeconds(0, 0);
  start.setMinutes(start.getMinutes() + 60);
  start.setMinutes(Math.ceil(start.getMinutes() / 30) * 30);
  return Array.from({ length: 4 }, (_, i) => {
    const slot = new Date(start.getTime() + i * 30 * 60000);
    const day = slot.toDateString() === now.toDateString() ? '' : 'Tomorrow ';
    return day + slot.toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' });
  });
}

export function LampDesk({ closeChatSheet }: { closeChatSheet: () => void }) {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [typing, setTyping] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [slot, setSlot] = useState<string | null>(null);
  const [clock, setClock] = useState('');
  const [slots, setSlots] = useState<string[]>(() => nextTableSlots());
  const timers = useRef<number[]>([]);

  useEffect(() => {
    const tick = () => {
      const now = new Date();
      setClock(now.toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' }));
      setSlots(nextTableSlots(now));
    };
    tick();
    const id = window.setInterval(tick, 30000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => () => timers.current.forEach((t) => window.clearInterval(t)), []);

  const ask = (raw: string) => {
    const q = raw.trim();
    if (!q || typing) return;
    timers.current.forEach((t) => window.clearInterval(t));
    timers.current = [];
    setTyping(true);
    setAnswer('');
    setElapsed(0);
    const started = Date.now();
    const clockTimer = window.setInterval(() => setElapsed((Date.now() - started) / 1000), 100);
    timers.current.push(clockTimer);
    const full = answerDemoQuestion(q, 'en');
    let i = 0;
    const typeTimer = window.setInterval(() => {
      i += 2;
      setAnswer(full.slice(0, i));
      if (i >= full.length) {
        window.clearInterval(typeTimer);
        window.clearInterval(clockTimer);
        setElapsed((Date.now() - started) / 1000);
        setTyping(false);
      }
    }, 24);
    timers.current.push(typeTimer);
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    ask(question);
  };

  return (
    <section id="hero" className="lamp-night" aria-labelledby="hero-title">
      <div className="wrap lamp-wrap">
        <p className="lamp-kicker">
          Kape Kalma Cafe (sample shop) · {clock || 'your time'} · The counter is quiet
        </p>
        <h1 id="hero-title" className="lamp-h1">
          Chatsuki is the front desk that keeps answering after your shop closes, so a
          customer can book a table at 11pm while you sleep.
        </h1>

        <div className="lamp-desk">
          <div className="lamp-desk-head">
            <h2>The desk</h2>
            <span className="lamp-on">
              <i aria-hidden="true" /> Lamp on · Desk open
            </span>
            <span className="lamp-sim">Preview simulation</span>
          </div>

          <form className="lamp-askrow" onSubmit={onSubmit}>
            <label className="sr-only" htmlFor="lamp-ask">
              Or ask anything
            </label>
            <input
              id="lamp-ask"
              type="text"
              enterKeyHint="send"
              placeholder="Or ask anything"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
            />
            <button type="submit" className="lamp-ask-btn" disabled={typing}>
              Ask the desk
            </button>
            <span className="lamp-timer" aria-label="Answer timer">
              <b>{elapsed.toFixed(1)}s</b>
            </span>
          </form>

          <div className="lamp-chips" aria-label="Example questions">
            {CHIPS.map((chip) => (
              <button key={chip} type="button" className="lamp-chip" onClick={() => ask(chip)}>
                {chip}
              </button>
            ))}
          </div>

          <div className="lamp-answer" aria-live="polite">
            <p className="lamp-who">Chatsuki</p>
            <p className="lamp-answer-text">
              {answer ||
                'Ask about hours, prices, or a table. The desk answers from the sample shop sheet.'}
              {typing ? <span className="lamp-cursor" aria-hidden="true" /> : null}
            </p>
          </div>

          <div className="lamp-book">
            <h3>Note a table</h3>
            <p>Pick a time and the desk notes it in this preview. Nothing is sent anywhere.</p>
            <div className="lamp-slots">
              {slots.map((s) => (
                <button
                  key={s}
                  type="button"
                  className={slot === s ? 'lamp-slot sel' : 'lamp-slot'}
                  aria-pressed={slot === s}
                  onClick={() => setSlot(s)}
                >
                  {s}
                </button>
              ))}
            </div>
            {slot ? (
              <div className="lamp-receipt" role="status">
                <p className="lamp-receipt-head">Noted in this preview</p>
                <p>
                  Table time noted: {slot}. <span className="lamp-seal">Preview simulation</span>{' '}
                  only, so please message the shop on Messenger to make it real.
                </p>
              </div>
            ) : null}
          </div>
        </div>

        {/* GT-365: the hero scroll controls the old hero carried.
            Both close the open chat sheet first (GT-352 fresh-eye
            rule), so the tap scrolls to a section the visitor can
            actually see instead of scrolling behind the sheet. */}
        <div className="lamp-cta">
          <a className="btn btn-solid" href="#demo" onClick={closeChatSheet}>
            See the demo
          </a>
          <a className="hero-start" href="#pricing" onClick={closeChatSheet}>
            Start with the ₱5,500 pilot
          </a>
        </div>

        <p className="lamp-note">
          Pilot ₱5,500 one-time, ₱2,750 deposit, regular setup ₱12,000. No monthly fee.{' '}
          <a href="#pricing" onClick={closeChatSheet}>
            See pricing
          </a>
        </p>
      </div>
    </section>
  );
}
