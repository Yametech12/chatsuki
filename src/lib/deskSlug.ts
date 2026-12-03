/*
  GT-306: web desk slug rules, shared by the dashboard editor and its
  tests. The database enforces the same shape (the CHECK constraint
  in database/016_desk_slug_and_payment.sql): lowercase letters,
  digits, and hyphens, 3 to 40 characters, starting and ending with a
  letter or digit. The desk URL is /desk/<slug>; the business UUID
  URL keeps working alongside it forever.
*/

export const DESK_SLUG_MIN_LENGTH = 3;
export const DESK_SLUG_MAX_LENGTH = 40;

export const DESK_SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;

export function isValidDeskSlug(value: string): boolean {
  return (
    value.length >= DESK_SLUG_MIN_LENGTH &&
    value.length <= DESK_SLUG_MAX_LENGTH &&
    DESK_SLUG_PATTERN.test(value)
  );
}

/*
  One-click suggestion from the business name. This only ever fills
  the input; the owner still presses save, and a taken or invalid
  suggestion surfaces the same errors as a typed slug.
*/
export function suggestDeskSlug(businessName: string): string {
  const base = businessName
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, DESK_SLUG_MAX_LENGTH)
    .replace(/-+$/g, '');
  return base;
}

/* The public desk URL for a business, preferring its slug. */
export function deskUrlFor(business: { id: string; slug?: string | null }): string {
  const slug = business.slug?.trim();
  return `https://chatsuki.vercel.app/desk/${slug ? slug : business.id}`;
}
