import { Bell, Calendar, CalendarCheck2, FileSpreadsheet, MessageSquare, Send } from 'lucide-react';
import type { SiteCopy } from '../i18n/copy';

interface HeroShowcaseProps {
  copy: SiteCopy['hero']['showcase'];
}

export function HeroShowcase({ copy }: HeroShowcaseProps) {
  return (
    <div
      className="relative mx-auto lg:mx-0 lg:ml-auto w-full max-w-[620px]"
      data-testid="hero-2d-showcase"
    >
      {/* Neutral separation halo only. Gold discipline: no gold in this glow.
          In the hero, champagne gold appears only on the confirmed state
          (confirmation card edge and its Telegram chip) and nowhere else. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-4 rounded-[32px]"
        style={{
          background:
            'radial-gradient(ellipse 70% 60% at 55% 45%, rgba(35, 35, 41, 0.1) 0%, rgba(35, 35, 41, 0.05) 50%, transparent 74%)',
        }}
      />

      {/* Back Layer (Surface): Messenger Conversation Card.
          Kept deliberately quiet: neutral border at rest and on hover, so the
          single gold edge on the confirmation card below reads as the payoff. */}
      <div className="relative rounded-3xl border border-[#2C2C33] bg-[#1A1A1F] p-5 pb-10 sm:p-7 sm:pb-12 shadow-[0_24px_64px_-16px_rgba(0,0,0,0.82)]">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#2C2C33]">
          <div className="flex items-center gap-3 min-w-0">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#2C2C33] bg-[#232329] text-[#8E8B80]">
              <MessageSquare className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[#F5F1E8]">
                {copy.businessName}
              </p>
              <p className="truncate text-xs font-medium text-[#8E8B80]">{copy.sampleMeta}</p>
            </div>
          </div>

          <span className="font-mono text-xs font-medium tabular-nums text-[#8E8B80] whitespace-nowrap shrink-0">
            8:14 PM
          </span>
        </div>

        <div className="mt-3 space-y-2.5 text-sm leading-relaxed">
          {/* Customer price inquiry */}
          <div className="flex flex-col items-end">
            <div className="max-w-[88%] rounded-2xl rounded-br-sm bg-[#232329] px-4 py-2.5 text-[#F5F1E8]">
              {copy.customerQuote}
            </div>
          </div>

          {/* Bot reply from sheet */}
          <div className="flex flex-col items-start">
            <div className="max-w-[92%] rounded-2xl rounded-bl-sm border border-[#2C2C33] bg-[#0E0E10] px-4 py-2.5 text-[#F5F1E8]">
              {copy.botQuote}
            </div>
          </div>

          {/* Customer sends name, mobile, schedule */}
          <div className="flex flex-col items-end">
            <div className="max-w-[92%] rounded-2xl rounded-br-sm bg-[#232329] px-4 py-2.5 text-[#F5F1E8] font-mono text-xs tabular-nums">
              {copy.customerBooking}
            </div>
          </div>

          {/* Bot confirmation */}
          <div className="flex flex-col items-start">
            <div className="max-w-[92%] rounded-2xl rounded-bl-sm border border-[#2C2C33] bg-[#0E0E10] px-4 py-2.5 text-[#F5F1E8]">
              {copy.botConfirmed}
            </div>
            <span className="mt-1.5 font-mono text-xs tabular-nums text-[#8E8B80]">
              {copy.botLabel} · 8:15 PM
            </span>
          </div>
        </div>
      </div>

      {/* Front Overlapping Layer: Sample Booking Confirmation Card.
          The payoff of the proof. It overlaps the conversation by 40px on
          mobile and 56px on sm and up (was 24px and 32px), offset 12px and
          48px from the left, so the confirmation visibly lands ON the chat
          instead of stacking under it. This card carries the hero's only
          gold: its edge and the Telegram chip. Its entrance is the page's
          one signature effect (see index.css, hero-confirm-sequence). */}
      <div className="hero-confirm-sequence relative z-10 ml-3 sm:ml-12 -mt-10 sm:-mt-14 rounded-2xl border border-[#D4AF6A]/40 bg-[#232329] p-4 sm:p-6 shadow-[0_28px_72px_-12px_rgba(0,0,0,0.88)]">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#2C2C33]">
          <div className="flex items-center gap-3 min-w-0">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#D4AF6A]/40 bg-[#1A1A1F] text-[#D4AF6A]">
              <CalendarCheck2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#8E8B80]">{copy.confirmedMeta}</p>
              <p className="truncate text-sm font-semibold text-[#F5F1E8]">
                {copy.confirmedTitle}
              </p>
            </div>
          </div>

          <span className="hero-confirm-chip inline-flex items-center gap-1.5 rounded-full border border-[#D4AF6A]/40 bg-[#1A1A1F] px-3 py-1 text-xs font-semibold text-[#D4AF6A] whitespace-nowrap shrink-0">
            <Send className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>{copy.telegramChip}</span>
          </span>
        </div>

        <dl className="mt-3 space-y-2 text-xs leading-relaxed">
          <div className="flex items-start gap-2.5">
            <Calendar
              className="mt-0.5 h-4 w-4 shrink-0 text-[#8E8B80]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <dt className="inline font-semibold text-[#F5F1E8]">{copy.calendarLabel}: </dt>
              <dd className="inline text-[#8E8B80] tabular-nums">{copy.calendarValue}</dd>
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <FileSpreadsheet
              className="mt-0.5 h-4 w-4 shrink-0 text-[#8E8B80]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <dt className="inline font-semibold text-[#F5F1E8]">{copy.sheetLabel}: </dt>
              <dd className="inline text-[#8E8B80] font-mono tabular-nums">{copy.sheetValue}</dd>
            </div>
          </div>

          <div className="flex items-start gap-2.5 pt-2 border-t border-[#2C2C33]">
            <Bell
              className="mt-0.5 h-4 w-4 shrink-0 text-[#8E8B80]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <dt className="inline font-semibold text-[#F5F1E8]">{copy.telegramValue} · </dt>
              <dd className="inline text-[#8E8B80]">{copy.reminderLine}</dd>
            </div>
          </div>
        </dl>
      </div>
    </div>
  );
}
