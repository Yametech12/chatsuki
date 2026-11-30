import { Bell, Calendar, FileSpreadsheet, MessageSquare, Tag } from 'lucide-react';
import { SectionChip } from './BubbleMark';
import type { SiteCopy } from '../i18n/copy';

interface ProblemsSectionProps {
  copy: SiteCopy['problems'];
}

// Strict owned product-object icon set: price tag, chat, sheet, bell, calendar
const PROBLEM_ICONS = [Tag, MessageSquare, FileSpreadsheet, Bell, Calendar] as const;

const BUSINESS_TYPE_ICONS = [
  Calendar, // Cafes: table reservations & pre-orders
  MessageSquare, // Restaurants: peak-hour inquiry floods
  Bell, // Salons and barbershops: no-shows
  Calendar, // Spas: bookings and reschedules
  Bell, // Laundry: automated follow-ups
  Tag, // Car wash and detailing: packages quoted
  FileSpreadsheet, // Clinics: appointment requests collected
  MessageSquare, // Fitness studios: inquiries answered
  Calendar, // Pet services: appointments booked
  Tag, // Pickleball and sports courts: rates quoted & slots reserved
] as const;

const BUSINESS_LAYOUT_SPANS = [
  'md:col-span-7 bg-card', // Cafes (wide lead)
  'md:col-span-5 bg-surface', // Restaurants
  'md:col-span-5 bg-surface', // Salons and barbershops
  'md:col-span-7 bg-card', // Spas (offset wide)
  'md:col-span-4 bg-card', // Laundry
  'md:col-span-4 bg-surface', // Car wash and detailing
  'md:col-span-4 bg-card', // Clinics
  'md:col-span-3 bg-surface', // Fitness studios
  'md:col-span-4 bg-card', // Pet services
  'md:col-span-5 bg-surface', // Pickleball and sports courts
] as const;

export function ProblemsSection({ copy }: ProblemsSectionProps) {
  return (
    <section
      id="problems"
      className="relative overflow-hidden py-section sm:py-section-lg bg-canvas"
      data-testid="problems-section"
    >
      {/* GT-239 flat decoration: a masked dot grid in the upper right
          corner, the hero's geometry echoed at section scale. */}
      <div
        aria-hidden="true"
        className="dot-grid absolute right-0 top-0 h-44 w-72"
        style={{
          maskImage:
            'radial-gradient(closest-side at 100% 0%, black, transparent)',
          WebkitMaskImage:
            'radial-gradient(closest-side at 100% 0%, black, transparent)',
        }}
      />
      <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
        {/* Asymmetric 12-column editorial split */}
        <div className="grid gap-8 lg:gap-12 lg:grid-cols-12 items-start">
          <div className="lg:col-span-5 lg:sticky lg:top-28">
            <div className="flex items-center gap-3">
              <SectionChip num="02" />
              <span aria-hidden="true" className="h-px w-16 bg-line" />
            </div>
            <h2 className="mt-5 text-heading-md sm:text-heading-lg font-semibold text-ink">
              {copy.heading}
            </h2>
          </div>

          {/* GT-238: the problem list is now a numbered ledger inside a
              hairline panel (GT-239: the frame is a flat deep purple
              hairline), so the five rows read as one grouped
              instrument instead of a flat divided list. Row numbers are
              decorative structure; the copy strings are unchanged. */}
          <div className="card-lift border-gradient-hairline bg-card shadow-card lg:col-span-7 divide-y divide-line rounded-3xl px-6 sm:px-8">
            {copy.items.map((item, idx) => {
              const Icon = PROBLEM_ICONS[idx] ?? MessageSquare;
              return (
                <article key={item.problem} className="py-5 sm:py-6 flex items-start gap-4">
                  <span aria-hidden="true" className="bubble-num mt-0.5 h-7 min-w-7 px-1 text-xs">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-accent">
                    <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <p className="text-base leading-relaxed text-muted">
                    <span className="font-semibold text-ink">{item.problem}:</span>{' '}
                    <span>{item.fix}</span>
                  </p>
                </article>
              );
            })}
          </div>
        </div>

        {/* Offset asymmetric 12-col composition for 10 business types */}
        <div className="mt-14 sm:mt-16 pt-14 sm:pt-16 border-t border-line">
          <h3 className="text-heading-sm sm:text-heading-md font-semibold text-ink">
            {copy.gridHeading}
          </h3>

          {/* GT-246: on a phone the asymmetric spans collapse into a
              single column anyway, so the tiles stop pretending to be
              ten separate cards there: tighter gaps and padding, and
              the quiet tiles drop their shadows below md, reading as
              one stacked list with the purple lead tile as its single
              raised moment. The desktop mosaic is untouched. */}
          <div
            className="mt-8 sm:mt-10 grid gap-3 sm:gap-5 md:grid-cols-12"
            data-testid="business-types-grid"
          >
            {copy.businessTypes.map((biz, idx) => {
              const Icon = BUSINESS_TYPE_ICONS[idx] ?? MessageSquare;
              const spanClass = BUSINESS_LAYOUT_SPANS[idx] ?? 'md:col-span-6 bg-card';
              // GT-242: the lead tile (Cafes, the widest span) takes the
              // flat accent ground, so the ten tiles stop reading as one
              // repeated kit: one tile carries the brand at full strength
              // and the other nine stay quiet. Its text tones are the
              // measured on-accent pair (11.16 and 7.75 to 1).
              const lead = idx === 0;
              return (
                <div
                  key={biz.type}
                  className={`card-lift flex items-start gap-4 rounded-2xl border p-4 sm:p-6 ${
                    lead
                      ? 'accent-ground border-accent bg-accent shadow-card-raised md:col-span-7'
                      : `border-line shadow-card max-md:shadow-none ${spanClass}`
                  }`}
                >
                  <span
                    className={`mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                      lead
                        ? 'border-white/30 bg-white/10 text-white'
                        : 'border-line bg-canvas text-accent'
                    }`}
                  >
                    <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <span
                      aria-hidden="true"
                      className={`font-mono text-micro font-medium tabular-nums ${
                        lead ? 'text-on-accent-muted' : 'text-accent'
                      }`}
                    >
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <p
                      className={`mt-1 text-sm sm:text-base leading-relaxed ${
                        lead ? 'text-on-accent-muted' : 'text-muted'
                      }`}
                    >
                      <span className={`font-semibold ${lead ? 'text-white' : 'text-ink'}`}>
                        {biz.type}:
                      </span>{' '}
                      {biz.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
