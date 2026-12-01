import type { SiteLanguage } from '../i18n/copy';

/*
  GT-275: one language toggle for every app surface, styled to match
  the Still Space landing's utility pill (44px tall, pill shape,
  "EN | TL" text with the active side in the seal accent at full
  weight, no globe icon per the owner's order). The landing keeps its
  own .ss-scoped button; this component is the Tailwind twin for the
  login view, the dashboard header, and the branded 404, so the
  toggle looks identical everywhere. One button that flips the
  language, with the same aria label the segmented control carried.
*/
export function LanguagePill({
  language,
  onLanguageChange,
  ariaLabel,
  testId,
}: {
  language: SiteLanguage;
  onLanguageChange: (language: SiteLanguage) => void;
  ariaLabel: string;
  testId?: string;
}) {
  return (
    <button
      type="button"
      onClick={() => onLanguageChange(language === 'en' ? 'tl' : 'en')}
      aria-label={ariaLabel}
      data-testid={testId}
      className="inline-flex h-11 min-h-[44px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-card/70 px-3 font-sans text-[12.5px] font-medium tracking-[0.01em] text-ink transition-[background-color,border-color,transform] duration-state ease-press hover:bg-card active:translate-y-[0.5px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      <span className={language === 'en' ? 'font-bold text-accent' : undefined}>EN</span>
      <span aria-hidden="true" className="opacity-35">
        |
      </span>
      <span className={language === 'tl' ? 'font-bold text-accent' : undefined}>TL</span>
    </button>
  );
}
