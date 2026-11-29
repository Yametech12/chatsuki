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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0E0E10]/85 px-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
    >
      <div className="w-full max-w-lg rounded-3xl border border-[#2C2C33] bg-[#232329] p-6 sm:p-8 text-[#8E8B80] shadow-[0_28px_72px_rgba(0,0,0,0.82)]">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#2C2C33]">
          <h2 id="legal-modal-title" className="text-2xl font-semibold text-[#F5F1E8]">
            {isPrivacy ? copy.privacyTitle : copy.termsTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={copy.closeBtn}
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full text-[#8E8B80] hover:bg-[#1A1A1F] hover:text-[#F5F1E8] active:scale-[0.96] transition-[background-color,color,transform] duration-200 ease-out cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF6A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#232329]"
          >
            <X className="h-5 w-5" strokeWidth={1.75} />
          </button>
        </div>

        <div className="mt-5 space-y-4 text-sm leading-relaxed text-[#F5F1E8]">
          {paragraphs.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-full bg-[#D4AF6A] px-6 py-2.5 text-sm font-semibold text-[#141310] hover:bg-[#E2C182] active:translate-y-[1px] active:scale-[0.98] transition-[background-color,transform] duration-200 ease-out cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF6A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#232329]"
          >
            {copy.closeBtn}
          </button>
        </div>
      </div>
    </div>
  );
}
