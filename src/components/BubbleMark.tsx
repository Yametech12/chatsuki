/*
  GT-242: the site's own marker devices, drawn from the product itself.
  The mascot is a speech bubble; the page's graphic language follows it.
  BubbleGlyph is the flat bubble silhouette used beside quiet labels.
  SectionChip is the numbered section marker: the bubble filled with the
  flat accent, its numeral set in the data voice. Both are decorative
  structure; the words they sit beside live in the copy files.
*/

export function BubbleGlyph({ className = '' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
    >
      <path d="M5.5 3h13A2.5 2.5 0 0 1 21 5.5v8a2.5 2.5 0 0 1-2.5 2.5H12l-5.2 4.2c-.35.28-.8.02-.8-.4V16H5.5A2.5 2.5 0 0 1 3 13.5v-8A2.5 2.5 0 0 1 5.5 3Z" />
    </svg>
  );
}

export function SectionChip({
  num,
  tone = 'page',
}: {
  num: string;
  tone?: 'page' | 'stage';
}) {
  if (tone === 'stage') {
    return (
      <span
        aria-hidden="true"
        className="bubble-num h-9 min-w-9 bg-white px-2 text-sm text-accent"
      >
        {num}
      </span>
    );
  }
  return (
    <span aria-hidden="true" className="bubble-num h-9 min-w-9 px-2 text-sm">
      {num}
    </span>
  );
}
