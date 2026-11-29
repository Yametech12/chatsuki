import { CalendarCheck2, FileSpreadsheet, Mail, Tag } from 'lucide-react';
import type { SiteCopy } from '../i18n/copy';

interface PilotPricingProps {
  copy: SiteCopy['pricing'];
  onStartPilot: () => void;
}

const PHASE_ICONS = [FileSpreadsheet, Tag, CalendarCheck2] as const;

export function PilotPricing({ copy, onStartPilot }: PilotPricingProps) {
  return (
    <section
      id="pricing"
      className="py-20 sm:py-28 border-t border-line bg-canvas"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="max-w-2xl">
          <h2 className="text-3xl sm:text-4xl font-semibold text-ink">{copy.heading}</h2>
          <p className="mt-4 text-base leading-relaxed text-muted">{copy.subtitle}</p>
        </div>

        {/* Asymmetric 12-col pricing split */}
        <div className="mt-12 sm:mt-16 grid gap-8 lg:gap-12 lg:grid-cols-12 items-start">
          {/* Left: Chronological 3-stage pilot walkthrough */}
          <div className="lg:col-span-6 divide-y divide-line border-t border-b border-line">
            {copy.parts.map((part, idx) => {
              const Icon = PHASE_ICONS[idx] ?? FileSpreadsheet;
              return (
                <article key={part.label} className="py-6 flex items-start gap-4">
                  <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-card text-muted">
                    <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-mono text-xs font-medium text-muted">{part.label}</p>
                    <h3 className="mt-1 text-lg font-semibold text-ink">{part.title}</h3>
                    <p className="mt-2 text-base leading-relaxed text-muted">{part.body}</p>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Right: Dominant ₱5,500 Pilot Commitment Panel */}
          <div className="lg:col-span-6 rounded-3xl border border-accent/40 bg-card p-6 sm:p-8 shadow-[0_28px_72px_-16px_rgba(0,0,0,0.75)] transition-[border-color] duration-state ease-press hover:border-accent/65">
            <div className="flex flex-wrap items-baseline gap-3">
              <span className="font-serif text-5xl font-semibold tracking-display tabular-nums text-ink">
                {copy.pilotAmount}
              </span>
              <span className="font-mono text-xs font-semibold text-accent">
                {copy.pilotBadge}
              </span>
            </div>

            <p className="mt-3 text-sm font-medium text-muted tabular-nums">
              {copy.depositLine}
            </p>

            <p className="mt-6 text-base leading-relaxed text-ink">
              {copy.startInstructions}
            </p>

            <div className="mt-8">
              <button
                type="button"
                onClick={onStartPilot}
                className="min-h-[48px] min-w-[44px] w-full sm:w-auto rounded-full bg-accent px-8 py-3 text-base font-semibold text-accent-ink hover:bg-accent-hover active:translate-y-[1px] active:scale-[0.98] transition-[background-color,transform] duration-state ease-press whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-card"
              >
                {copy.startCta}
              </button>
            </div>

            <div className="mt-6 pt-6 border-t border-line space-y-2 text-sm text-muted">
              <p>{copy.freeNote}</p>
              <p className="flex flex-wrap items-center gap-2">
                <Mail
                  className="h-4 w-4 text-muted shrink-0"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>{copy.questionsPrefix}</span>
                <a
                  href="mailto:epimetheus.support@gmail.com"
                  className="min-h-[44px] min-w-[44px] inline-flex items-center text-accent underline underline-offset-4 hover:text-accent-hover active:scale-[0.98] transition-[color,transform] duration-state ease-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded px-1"
                >
                  epimetheus.support@gmail.com
                </a>
              </p>
            </div>
          </div>
        </div>

        <p className="mt-12 sm:mt-16 max-w-2xl text-base leading-relaxed text-muted">
          {copy.closingLine}
        </p>
      </div>
    </section>
  );
}
