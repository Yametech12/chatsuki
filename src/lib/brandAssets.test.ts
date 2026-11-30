import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/*
  GT-237 brand integration guards. The owner brand mark ships as static
  files under public/brand and is wired by hand into index.html and the
  header, footer, and chat widget components. These tests fail if a
  future edit drops an asset, a reference, or the palette tokens the
  mark's colors were sampled into.
*/

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

function readRepoFile(path: string): string {
  return readFileSync(join(repoRoot, path), 'utf8');
}

const BRAND_FILES = [
  'public/brand/favicon-32.png',
  'public/brand/icon-192.png',
  'public/brand/icon-512.jpg',
  'public/brand/apple-touch-icon.png',
  'public/brand/og-image.jpg',
  'public/brand/og-image-1200x630.jpg',
];

test('brand asset files exist and stay lean', () => {
  for (const path of BRAND_FILES) {
    const full = join(repoRoot, path);
    assert.equal(existsSync(full), true, `${path} is missing`);
    const size = statSync(full).size;
    assert.ok(size > 0, `${path} is empty`);
    assert.ok(size < 120_000, `${path} is ${size} bytes, over the 120 KB cap`);
  }
});

test('index.html references the favicon set and the OG image', () => {
  const html = readRepoFile('index.html');
  for (const ref of [
    '/brand/favicon-32.png',
    '/brand/icon-192.png',
    '/brand/icon-512.jpg',
    '/brand/apple-touch-icon.png',
    // GT-259: og:image and twitter:image point at the absolute URL of
    // the true 1200x630 export; the 1200x1200 og-image.jpg stays on
    // disk for other uses but is no longer the social card.
    'https://chatsuki.vercel.app/brand/og-image-1200x630.jpg',
  ]) {
    assert.ok(html.includes(ref), `index.html does not reference ${ref}`);
  }
  assert.ok(html.includes('property="og:image"'), 'og:image meta is missing');
  assert.ok(
    html.includes('content="#FFFFFF"'),
    'theme-color meta does not match the brand canvas',
  );
});

test('theme tokens carry the brand mark palette', () => {
  const css = readRepoFile('src/index.css');
  for (const token of [
    '--color-canvas: #FFFFFF',
    '--color-ink: #221243',
    '--color-brand-blue: #4459F4',
    '--color-brand-sky: #59A6F1',
    '--color-brand-violet: #8437DC',
    '--color-brand-magenta: #DC1494',
    '--color-brand-deep: #522081',
  ]) {
    assert.ok(css.includes(token), `index.css is missing token ${token}`);
  }
  assert.ok(
    !css.includes('#D4AF6A'),
    'the retired champagne accent is still in index.css',
  );
});

test('header, footer, login, dashboard, and widget render the mark', () => {
  for (const path of [
    'src/App.tsx',
    'src/components/LoginPage.tsx',
    'src/components/DashboardPage.tsx',
    'src/components/ChatWidget.tsx',
  ]) {
    assert.ok(
      readRepoFile(path).includes('/brand/icon-192.png'),
      `${path} does not render the brand mark`,
    );
  }
});
