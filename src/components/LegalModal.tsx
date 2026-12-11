import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import type { SiteCopy } from '../i18n/copy';

interface LegalModalProps {
  doc: 'privacy' | 'terms' | null;
  copy: SiteCopy['legal'];
  onClose: () => void;
}

export function LegalModal({ doc, copy, onClose }: LegalModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<Element | null>(null);

  /*
    GT-335 F-14: focus management for the dialog. On open, focus moves
    to the close button and the opener is remembered. While open, Tab
    is trapped inside the dialog (wrapping at either end, and pulling
    focus back in if it somehow lands outside). On close, focus
    returns to the opener. Escape still closes.
  */
  useEffect(() => {
    if (!doc) return;
    openerRef.current = document.activeElement;
    closeBtnRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (e.key !== 'Tab') return;
      const root = dialogRef.current;
      if (!root) return;
      const focusables = Array.from(
        root.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (!root.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      } else if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      const opener = openerRef.current;
      if (opener instanceof HTMLElement && document.contains(opener)) {
        opener.focus();
      }
    };
  }, [doc, onClose]);

  if (!doc) return null;

  const isPrivacy = doc === 'privacy';
  const paragraphs = isPrivacy ? copy.privacyParagraphs : copy.termsParagraphs;

  return (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-canvas/85 px-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
    >
      <div className="max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto overscroll-contain rounded-3xl border border-line bg-card p-6 sm:p-8 text-muted shadow-[0_28px_72px_rgba(28,27,24,0.28)]">
        <div className="flex items-center justify-between gap-4 pb-4">
          <h2 id="legal-modal-title" className="text-2xl font-semibold text-ink">
            {isPrivacy ? copy.privacyTitle : copy.termsTitle}
          </h2>
          <button
            type="button"
            ref={closeBtnRef}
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
