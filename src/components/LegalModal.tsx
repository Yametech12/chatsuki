import { useEffect } from 'react';
import { X } from 'lucide-react';
import type { SiteCopy } from '../i18n/copy';

interface LegalModalProps {
  doc: 'privacy' | 'terms' | null;
  copy: SiteCopy['legal'];
  onClose: () => void;
}

export function LegalModal({ doc, copy, onClose }: LegalModalProps) {
  useEffect(() => {
    if (!doc) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [doc, onClose]);

  if (!doc) return null;

  const isPrivacy = doc === 'privacy';
  const paragraphs = isPrivacy ? copy.privacyParagraphs : copy.termsParagraphs;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-canvas/85 px-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
    >
      <div className="max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto rounded-3xl border border-line bg-card p-6 sm:p-8 text-muted shadow-[0_28px_72px_rgba(31,42,55,0.28)]">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-line">
          <h2 id="legal-modal-title" className="text-2xl font-semibold text-ink">
            {isPrivacy ? copy.privacyTitle : copy.termsTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={copy.closeBtn}
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full text-muted hover:bg-surface hover:text-ink active:scale-[0.96] transition-[background-color,color,transform] duration-state ease-press cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-card"
          >
            <X className="h-5 w-5" strokeWidth={1.75} />
          </button>
        </div>

        <div className="mt-5 space-y-4 text-sm leading-relaxed text-ink">
          {paragraphs.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-full bg-accent px-6 py-2.5 text-sm font-semibold text-accent-ink hover:bg-accent-hover active:translate-y-[1px] active:scale-[0.98] transition-[background-color,transform] duration-state ease-press cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-card"
          >
            {copy.closeBtn}
          </button>
        </div>
      </div>
    </div>
  );
}
