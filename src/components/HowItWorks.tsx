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
      className="py-20 sm:py-28 border-t border-[#2C2C33] bg-[#1A1A1F]"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="grid gap-8 lg:gap-12 lg:grid-cols-12 items-start">
          {/* Left editorial lead */}
          <div className="lg:col-span-5">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#8E8B80]">
              {copy.eyebrow}
            </p>
            <h2 className="mt-3 text-3xl sm:text-4xl font-semibold text-[#F5F1E8]">
              {copy.heading}
            </h2>
          </div>

          {/* Right sequenced 3-step editorial rail */}
          <ol className="lg:col-span-7 space-y-6">
            {copy.steps.map((step, idx) => {
              const Icon = STEP_ICONS[idx] ?? MessageSquare;
              return (
                <li
                  key={step.num}
                  className="border-t border-[#2C2C33] pt-6 first:border-t-0 first:pt-0"
                >
                  <div className="flex items-start gap-4">
                    <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#2C2C33] bg-[#232329] text-[#8E8B80]">
                      <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-baseline gap-3">
                        <span className="font-mono text-xs font-medium tabular-nums text-[#D4AF6A]">
                          {step.num}
                        </span>
                        <h3 className="text-lg sm:text-xl font-semibold text-[#F5F1E8]">
                          {step.title}
                        </h3>
                      </div>
                      <p className="mt-2 text-base leading-relaxed text-[#8E8B80]">{step.body}</p>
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
