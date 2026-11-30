import { CalendarCheck2, FileSpreadsheet, Mail, Tag } from 'lucide-react';
import { SectionChip } from './BubbleMark';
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
      className="relative overflow-hidden py-section sm:py-section-lg border-t border-line bg-canvas"
    >
      {/* GT-239 flat decoration, GT-242 placement: concentric arcs in
          flat deep purple and blue strokes, pushed into the section's
          top corner at whisper strength so they texture the margin
          instead of crossing the heading and subtitle. GT-246: at
          phone width the 400px rings still crossed the text column, so
          below lg they push further out and drop to a whisper of the
          desktop strength; the margin device stays in the margin. */}
      <svg
        aria-hidden="true"
        className="absolute -left-56 -top-24 h-[400px] w-[400px] opacity-30 max-lg:-left-72 max-lg:opacity-[0.12]"
        viewBox="0 0 200 200"
        fill="none"
      >
        <circle cx="100" cy="100" r="96" stroke="#522081" strokeOpacity="0.25" strokeWidth="1" />
        <circle cx="100" cy="100" r="76" stroke="#4459F4" strokeOpacity="0.38" strokeWidth="1.5" />
        <circle cx="100" cy="100" r="56" stroke="#522081" strokeOpacity="0.50" strokeWidth="2" />
      </svg>
      <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
        <div className="max-w-2xl">
          <div className="flex items-center gap-3">
            <SectionChip num="04" />
            <span aria-hidden="true" className="h-px w-16 bg-line" />
          </div>
          <h2 className="mt-5 text-heading-md sm:text-heading-lg font-semibold text-ink">
            {copy.heading}
          </h2>
          <p className="mt-4 text-lede text-muted">{copy.subtitle}</p>
        </div>

        {/* Asymmetric 12-col pricing split */}
        <div className="mt-10 sm:mt-14 grid gap-6 lg:gap-10 lg:grid-cols-12 items-start">
          {/* Left: Chronological 3-stage pilot walkthrough, grouped in one
              surface panel so the stages read as a single sequence */}
          <div className="lg:col-span-6 divide-y divide-line rounded-3xl border border-line bg-surface px-6 sm:px-8 shadow-card">
            {copy.parts.map((part, idx) => {
              const Icon = PHASE_ICONS[idx] ?? FileSpreadsheet;
              return (
                <article
                  key={part.label}
                  className={`flex items-start gap-4 ${idx === 0 ? 'py-7 sm:py-8' : 'py-5 sm:py-6'}`}
                >
                  <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-card text-accent">
                    <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-mono text-xs font-medium text-accent">{part.label}</p>
                    <h3
                      className={`mt-1 font-semibold text-ink ${
                        idx === 0 ? 'text-heading-sm' : 'text-title'
                      }`}
                    >
                      {part.title}
                    </h3>
                    <p className="mt-2 text-base leading-relaxed text-muted">{part.body}</p>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Right: Dominant ₱5,500 Pilot Commitment Panel. GT-239: the
              flat deep purple is spent in exactly two places here, the
              hairline frame and the primary CTA, so the price figure in
              plain ink stays the loudest element. Prices are unchanged.
              GT-246: below lg the panel takes the first slot, so the
              figure lands right under the subtitle instead of after the
              full walkthrough; on desktop the split is unchanged. */}
          <div className="card-lift border-gradient-hairline relative bg-card max-lg:order-first lg:col-span-6 rounded-3xl p-6 sm:p-8 shadow-card-raised">
            {/* GT-242: the commitment panel speaks, so it gets the
                bubble's tail: one small rotated square at its top edge
                in the panel's own surface and frame tone. */}
            <span
              aria-hidden="true"
              className="absolute -top-[9px] left-12 h-4 w-4 rotate-45 rounded-[4px] border-l border-t bg-card"
              style={{
                borderColor:
                  'color-mix(in srgb, var(--color-brand-deep) 42%, var(--color-line))',
              }}
            />
            <div className="flex flex-wrap items-baseline gap-3">
              <span className="font-serif text-price sm:text-display-xl font-semibold tracking-display tabular-nums text-ink">
                {copy.pilotAmount}
              </span>
              <span className="font-mono text-xs font-semibold text-accent">
                {copy.pilotBadge}
              </span>
            </div>

            <p className="mt-3 text-sm font-semibold text-ink tabular-nums">
              {copy.depositLine}
            </p>

            <p className="mt-6 text-base leading-relaxed text-ink">
              {copy.startInstructions}
            </p>

            <div className="mt-8">
              <button
                type="button"
                onClick={onStartPilot}
                className="btn-primary w-full sm:w-auto px-8 py-3 text-base whitespace-nowrap shrink-0 focus-visible:ring-offset-card"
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

        <p className="mt-10 sm:mt-14 max-w-2xl text-base leading-relaxed text-muted">
          {copy.closingLine}
        </p>
      </div>
    </section>
  );
}
