import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { deskUrlFor, isValidDeskSlug, suggestDeskSlug } from './deskSlug';

/*
  GT-306: slug validation, suggestion, and URL preference. The
  validation mirrors the CHECK constraint in
  database/016_desk_slug_and_payment.sql exactly, so a slug the
  dashboard accepts is a slug the database accepts.
*/

describe('GT-306: desk slug validation', () => {
  it('accepts lowercase letters, digits, and inner hyphens, 3 to 40 chars', () => {
    assert.equal(isValidDeskSlug('kape-kalma'), true);
    assert.equal(isValidDeskSlug('abc'), true);
    assert.equal(isValidDeskSlug('a1-b2'), true);
    assert.equal(isValidDeskSlug('x'.repeat(40)), true);
  });

  it('rejects bad shapes', () => {
    assert.equal(isValidDeskSlug(''), false);
    assert.equal(isValidDeskSlug('ab'), false);
    assert.equal(isValidDeskSlug('x'.repeat(41)), false);
    assert.equal(isValidDeskSlug('Kape-Kalma'), false);
    assert.equal(isValidDeskSlug('kape kalma'), false);
    assert.equal(isValidDeskSlug('kape_kalma'), false);
    assert.equal(isValidDeskSlug('-kape'), false);
    assert.equal(isValidDeskSlug('kape-'), false);
    assert.equal(isValidDeskSlug('kape.kalma'), false);
  });

  it('suggests a slug from the business name without applying it', () => {
    assert.equal(suggestDeskSlug('Kape Kalma Cafe'), 'kape-kalma-cafe');
    assert.equal(suggestDeskSlug("Lola's Salon & Spa!"), 'lola-s-salon-spa');
    assert.equal(suggestDeskSlug('  Tindahan  ni  Aling  Nena  '), 'tindahan-ni-aling-nena');
    assert.equal(isValidDeskSlug(suggestDeskSlug('Kape Kalma Cafe')), true);
  });

  it('prefers the slug URL and falls back to the UUID URL', () => {
    assert.equal(
      deskUrlFor({ id: 'aaaaaaaa-1111-4000-8000-000000000001', slug: 'kape-kalma' }),
      'https://chatsuki.vercel.app/desk/kape-kalma',
    );
    assert.equal(
      deskUrlFor({ id: 'aaaaaaaa-1111-4000-8000-000000000001', slug: null }),
      'https://chatsuki.vercel.app/desk/aaaaaaaa-1111-4000-8000-000000000001',
    );
    assert.equal(
      deskUrlFor({ id: 'aaaaaaaa-1111-4000-8000-000000000001' }),
      'https://chatsuki.vercel.app/desk/aaaaaaaa-1111-4000-8000-000000000001',
    );
  });
});
