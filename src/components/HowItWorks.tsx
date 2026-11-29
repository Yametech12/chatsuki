import { Bell, Calendar, MessageSquare } from 'lucide-react';
import type { SiteCopy } from '../i18n/copy';

interface HowItWorksProps {
  copy: SiteCopy['howItWorks'];
}

const STEP_ICONS = [MessageSquare, Calendar, Bell] as const;

export function HowItWorks({ copy }: HowItWorksProps) {
  return (
    <section
      id="how-it-works"
      className="py-16 sm:py-24 border-t border-line bg-surface"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="grid gap-8 lg:gap-12 lg:grid-cols-12 items-start">
          {/* Left editorial lead */}
          <div className="lg:col-span-5 lg:sticky lg:top-28">
            <p className="text-xs font-semibold uppercase tracking-eyebrow text-muted">
              {copy.eyebrow}
            </p>
            <h2 className="mt-3 text-heading-md sm:text-heading-lg font-semibold text-ink">
              {copy.heading}
            </h2>
          </div>

          {/* Right sequenced 3-step rail. GT-238: each step is now a canvas
              depth card sunk into the surface section, with the step number
              promoted to a large serif numeral so the sequence reads at a
              glance. Copy strings are unchanged. */}
          <ol className="lg:col-span-7 space-y-4 sm:space-y-5">
            {copy.steps.map((step, idx) => {
              const Icon = STEP_ICONS[idx] ?? MessageSquare;
              return (
                <li
                  key={step.num}
                  className="card-lift shadow-card rounded-3xl border border-line bg-canvas p-5 sm:p-6"
                >
                  <div className="flex items-start gap-4 sm:gap-5">
                    <span
                      aria-hidden="true"
                      className="font-serif text-heading-lg font-semibold tabular-nums leading-none text-accent"
                    >
                      {step.num}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-3">
                        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line bg-card text-accent">
                          <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                        </span>
                        <h3 className="text-title font-semibold text-ink">{step.title}</h3>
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
