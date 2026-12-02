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

  GT-275 re-pin: the mark changed to the official cat badge (GT-274)
  and the owner ordered the app palette unified with the Still Space
  landing tokens, so the palette pins below now carry the unified
  Still Space values instead of the retired bubble-mark sampling.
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
    '/brand/og-image.jpg',
  ]) {
    assert.ok(html.includes(ref), `index.html does not reference ${ref}`);
  }
  assert.ok(html.includes('property="og:image"'), 'og:image meta is missing');
  /* GT-293 re-pin: the theme-color meta now carries the Phase C
     base canvas #F8F6F1 (owner brief), replacing the GT-287 paper
     value #EEF0EC. */
  assert.ok(
    html.includes('content="#F8F6F1"'),
    'theme-color meta does not match the Phase C base canvas value',
  );
});

test('theme tokens carry the brand mark palette', () => {
  const css = readRepoFile('src/index.css');
  for (const token of [
    /* GT-293 re-pins (palette pins only, owner Phase C brief):
       canvas is now the warm page ground, ink the warm near-black,
       magenta the new accent, deep the new ink. Blue, sky, and
       violet are unchanged by the brief and stay pinned as-is. */
    '--color-canvas: #F8F6F1',
    '--color-ink: #1C1B18',
    '--color-brand-blue: #33506B',
    '--color-brand-sky: #7A97AC',
    '--color-brand-violet: #27405A',
    '--color-brand-magenta: #B83A2D',
    '--color-brand-deep: #1C1B18',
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
