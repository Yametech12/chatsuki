import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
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
    html.includes('content="#F4F6F8"'),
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
    '--color-canvas: #F4F6F8',
    '--color-ink: #14202E',
    '--color-brand-blue: #33506B',
    '--color-brand-sky: #7A97AC',
    '--color-brand-violet: #27405A',
    '--color-brand-magenta: #A84307',
    '--color-brand-deep: #14202E',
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

test('GT-335 F-01: index.html carries a noscript core message for JavaScript-off visitors', () => {
  const html = readRepoFile('index.html');
  assert.ok(html.includes('<noscript>'), 'index.html has no noscript block');
  assert.ok(
    html.includes('Chatsuki is a counter ticket front desk for Philippine local businesses.'),
    'the noscript block does not say what Chatsuki is',
  );
  assert.ok(html.includes('₱5,500'), 'the noscript block does not carry the pilot price');
  assert.ok(
    html.includes('epimetheus.support@gmail.com'),
    'the noscript block does not carry the support email',
  );
  assert.ok(html.includes('href="#pricing"'), 'the noscript block does not link to #pricing');
  assert.ok(html.includes('href="/privacy"'), 'the noscript block does not link to the privacy page');
  assert.ok(html.includes('href="/terms"'), 'the noscript block does not link to the terms page');
  assert.equal(html.includes('—'), false, 'no em dash character anywhere');
});

test('GT-335 F-11 and F-12: the 96px WebP brand icon ships and the manifest is linked', () => {
  const icon = join(repoRoot, 'public/brand/icon-96.webp');
  assert.equal(existsSync(icon), true, 'public/brand/icon-96.webp is missing');
  assert.ok(statSync(icon).size > 0, 'public/brand/icon-96.webp is empty');
  assert.ok(
    statSync(icon).size < statSync(join(repoRoot, 'public/brand/icon-192.png')).size,
    'the 96px WebP icon must be smaller than the 192px PNG',
  );
  const app = readRepoFile('src/App.tsx');
  assert.ok(
    app.includes('brandIconSrc="/brand/icon-96.webp?v=edd5ba7e"'),
    'the landing does not render the 96px WebP brand icon',
  );
  const landing = readRepoFile('src/components/StillSpaceLanding.tsx');
  assert.ok(
    landing.includes('src="/brand/icon-192.png?v=614599a3"'),
    'the footer seal no longer keeps the 192px file',
  );
  const manifest = JSON.parse(readRepoFile('public/manifest.json')) as {
    name?: string;
    theme_color?: string;
    background_color?: string;
    icons?: { src?: string }[];
  };
  assert.equal(manifest.name, 'Chatsuki', 'the manifest name is not Chatsuki');
  assert.equal(manifest.theme_color, '#F4F6F8', 'the manifest theme color is not #F4F6F8');
  assert.equal(manifest.background_color, '#F4F6F8', 'the manifest background color is not #F4F6F8');
  const iconSrcs = (manifest.icons ?? []).map((icon) => icon.src);
  assert.ok(iconSrcs.includes('/brand/icon-192.png?v=614599a3'), 'the manifest does not list icon-192.png');
  assert.ok(iconSrcs.includes('/brand/icon-512.jpg?v=7a307278'), 'the manifest does not list icon-512.jpg');
  const html = readRepoFile('index.html');
  assert.ok(
    html.includes('<link rel="manifest" href="/manifest.json" />'),
    'index.html does not link the manifest',
  );
});

test('GT-342 L-06: every /brand/ reference outside ChatWidget.tsx carries a content-hash version', () => {
  /* ?v= is the first 8 hex of the file sha256, computed from the
     bytes on disk, so a brand file change fails here until every
     reference is re-versioned. ChatWidget.tsx is the widget
     slice's job (W-02) and is not scanned here. */
  const versioned = (file: string) =>
    createHash('sha256')
      .update(readFileSync(join(repoRoot, 'public/brand', file)))
      .digest('hex')
      .slice(0, 8);
  const expected: Record<string, string> = {
    'favicon-32.png': versioned('favicon-32.png'),
    'icon-192.png': versioned('icon-192.png'),
    'icon-512.jpg': versioned('icon-512.jpg'),
    'apple-touch-icon.png': versioned('apple-touch-icon.png'),
    'icon-96.webp': versioned('icon-96.webp'),
    'og-image.jpg': versioned('og-image.jpg'),
  };
  for (const path of [
    'index.html',
    'public/desk.html',
    'public/developers.html',
    'public/privacy.html',
    'public/terms.html',
    'public/404.html',
    'public/manifest.json',
    'src/still-space.css',
    'src/App.tsx',
    'src/components/StillSpaceLanding.tsx',
    'src/components/LoginPage.tsx',
    'src/components/DashboardPage.tsx',
    'src/components/dashboard/workbench.tsx',
    'src/preview/main.tsx',
  ]) {
    const lines = readRepoFile(path).split('\n');
    for (const [i, line] of lines.entries()) {
      /* The signed-in header icon at App.tsx:389 is HELD: the one
         bare reference this slice keeps on purpose. */
      if (path === 'src/App.tsx' && line.includes('src="/brand/icon-192.png"') && !line.includes('?v=')) {
        continue;
      }
      for (const match of line.matchAll(/\/brand\/([A-Za-z0-9._-]+)(\?v=([0-9a-f]{8}))?/g)) {
        const name = match[1]!;
        const v = match[3];
        assert.ok(
          expected[name] !== undefined,
          `${path}:${i + 1} references an unknown brand file: ${name}`,
        );
        assert.equal(
          v,
          expected[name],
          `${path}:${i + 1} /brand/${name} carries ?v=${v}, expected ?v=${expected[name]}`,
        );
      }
    }
  }
});
