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
  'md:col-span-7 bg-[#232329]', // Cafes (wide lead)
  'md:col-span-5 bg-[#1A1A1F]', // Restaurants
  'md:col-span-5 bg-[#1A1A1F]', // Salons and barbershops
  'md:col-span-7 bg-[#232329]', // Spas (offset wide)
  'md:col-span-4 bg-[#232329]', // Laundry
  'md:col-span-4 bg-[#1A1A1F]', // Car wash and detailing
  'md:col-span-4 bg-[#232329]', // Clinics
  'md:col-span-3 bg-[#1A1A1F]', // Fitness studios
  'md:col-span-4 bg-[#232329]', // Pet services
  'md:col-span-5 bg-[#1A1A1F]', // Pickleball and sports courts
] as const;

export function ProblemsSection({ copy }: ProblemsSectionProps) {
  return (
    <section
      id="problems"
      className="py-20 sm:py-28 border-t border-[#2C2C33] bg-[#0E0E10]"
      data-testid="problems-section"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {/* Asymmetric 12-column editorial split */}
        <div className="grid gap-8 lg:gap-12 lg:grid-cols-12 items-start">
          <div className="lg:col-span-5 lg:sticky lg:top-28">
            <h2 className="text-3xl sm:text-4xl font-semibold text-[#F5F1E8]">
              {copy.heading}
            </h2>
          </div>

          <div className="lg:col-span-7 divide-y divide-[#2C2C33] rounded-3xl border border-[#2C2C33] bg-[#232329] px-6 sm:px-8 transition-[border-color] duration-200 ease-out hover:border-[#D4AF6A]/35">
            {copy.items.map((item, idx) => {
              const Icon = PROBLEM_ICONS[idx] ?? MessageSquare;
              return (
                <article key={item.problem} className="py-6 flex items-start gap-4">
                  <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#2C2C33] bg-[#1A1A1F] text-[#8E8B80]">
                    <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <p className="text-base leading-relaxed text-[#8E8B80]">
                    <span className="font-semibold text-[#F5F1E8]">{item.problem}:</span>{' '}
                    <span>{item.fix}</span>
                  </p>
                </article>
              );
            })}
          </div>
        </div>

        {/* Offset asymmetric 12-col composition for 10 business types */}
        <div className="mt-16 sm:mt-20 pt-16 border-t border-[#2C2C33]">
          <h3 className="text-2xl sm:text-3xl font-semibold text-[#F5F1E8]">
            {copy.gridHeading}
          </h3>

          <div
            className="mt-10 grid gap-4 sm:gap-6 md:grid-cols-12"
            data-testid="business-types-grid"
          >
            {copy.businessTypes.map((biz, idx) => {
              const Icon = BUSINESS_TYPE_ICONS[idx] ?? MessageSquare;
              const spanClass = BUSINESS_LAYOUT_SPANS[idx] ?? 'md:col-span-6 bg-[#232329]';
              return (
                <div
                  key={biz.type}
                  className={`flex items-start gap-4 rounded-2xl border border-[#2C2C33] p-6 transition-[border-color] duration-200 ease-out hover:border-[#D4AF6A]/35 ${spanClass}`}
                >
                  <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#2C2C33] bg-[#0E0E10] text-[#8E8B80]">
                    <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <p className="text-sm sm:text-base leading-relaxed text-[#8E8B80]">
                    <span className="font-semibold text-[#F5F1E8]">{biz.type}:</span>{' '}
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
