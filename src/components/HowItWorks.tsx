import { Bell, Calendar, MessageSquare } from 'lucide-react';
import { BubbleGlyph, SectionChip } from './BubbleMark';
import type { SiteCopy } from '../i18n/copy';

interface HowItWorksProps {
  copy: SiteCopy['howItWorks'];
}

const STEP_ICONS = [MessageSquare, Calendar, Bell] as const;

export function HowItWorks({ copy }: HowItWorksProps) {
  return (
    <section
      id="how-it-works"
      className="py-section sm:py-section-lg border-t border-line bg-surface"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="grid gap-8 lg:gap-12 lg:grid-cols-12 items-start">
          {/* Left editorial lead */}
          <div className="lg:col-span-5 lg:sticky lg:top-28">
            <div className="flex items-center gap-3">
              <SectionChip num="03" />
              {/* GT-243: the eyebrow takes the accent voice like the
                  hero's, so every section label on the page speaks in
                  the same tone beside its marker. */}
              <p className="flex items-center gap-2 text-xs font-semibold text-accent">
                <BubbleGlyph className="h-3.5 w-3.5 shrink-0 text-accent" />
                {copy.eyebrow}
              </p>
            </div>
            <h2 className="mt-5 text-heading-md sm:text-heading-lg font-semibold text-ink">
              {copy.heading}
            </h2>
          </div>

          {/* Right sequenced 3-step rail. GT-242: the three steps stop
              sharing one card recipe. The first step, where the product
              connects, spans the rail at full width with the hairline
              frame and a larger title; the two steps it feeds sit side
              by side below it at standard weight. The sequence is real,
              so the big serif numerals stay. Copy strings are unchanged. */}
          <ol className="lg:col-span-7 grid gap-4 sm:gap-5 md:grid-cols-2">
            {copy.steps.map((step, idx) => {
              const Icon = STEP_ICONS[idx] ?? MessageSquare;
              const lead = idx === 0;
              return (
                <li
                  key={step.num}
                  className={`card-lift shadow-card rounded-3xl border bg-canvas ${
                    lead
                      ? 'border-gradient-hairline md:col-span-2 p-6 sm:p-8'
                      : 'border-line p-5 sm:p-6'
                  }`}
                >
                  <div className="flex items-start gap-4 sm:gap-5">
                    <span
                      aria-hidden="true"
                      className={`font-serif font-semibold tabular-nums leading-none text-accent ${
                        lead ? 'text-display-lg' : 'text-heading-lg'
                      }`}
                    >
                      {step.num}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-3">
                        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line bg-card text-accent">
                          <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                        </span>
                        <h3
                          className={`font-semibold text-ink ${
                            lead ? 'text-heading-sm' : 'text-title'
                          }`}
                        >
                          {step.title}
                        </h3>
                      </div>
                      <p className="mt-3 text-base leading-relaxed text-muted">{step.body}</p>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </section>
  );
}
