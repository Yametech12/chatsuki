import { Bell, Calendar, FileSpreadsheet, MessageSquare, Tag } from 'lucide-react';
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
      className="py-20 sm:py-28 border-t border-line bg-canvas"
      data-testid="problems-section"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {/* Asymmetric 12-column editorial split */}
        <div className="grid gap-8 lg:gap-12 lg:grid-cols-12 items-start">
          <div className="lg:col-span-5 lg:sticky lg:top-28">
            <h2 className="text-3xl sm:text-4xl font-semibold text-ink">
              {copy.heading}
            </h2>
          </div>

          <div className="lg:col-span-7 divide-y divide-line rounded-3xl border border-line bg-card px-6 sm:px-8 transition-[border-color] duration-state ease-press hover:border-accent/35">
            {copy.items.map((item, idx) => {
              const Icon = PROBLEM_ICONS[idx] ?? MessageSquare;
              return (
                <article key={item.problem} className="py-6 flex items-start gap-4">
                  <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-muted">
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
        <div className="mt-16 sm:mt-20 pt-16 border-t border-line">
          <h3 className="text-2xl sm:text-3xl font-semibold text-ink">
            {copy.gridHeading}
          </h3>

          <div
            className="mt-10 grid gap-4 sm:gap-6 md:grid-cols-12"
            data-testid="business-types-grid"
          >
            {copy.businessTypes.map((biz, idx) => {
              const Icon = BUSINESS_TYPE_ICONS[idx] ?? MessageSquare;
              const spanClass = BUSINESS_LAYOUT_SPANS[idx] ?? 'md:col-span-6 bg-card';
              return (
                <div
                  key={biz.type}
                  className={`flex items-start gap-4 rounded-2xl border border-line p-6 transition-[border-color] duration-state ease-press hover:border-accent/35 ${spanClass}`}
                >
                  <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line bg-canvas text-muted">
                    <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <p className="text-sm sm:text-base leading-relaxed text-muted">
                    <span className="font-semibold text-ink">{biz.type}:</span>{' '}
                    {biz.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
