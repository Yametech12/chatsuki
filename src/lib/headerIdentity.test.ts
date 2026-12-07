import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EN_COPY } from '../i18n/copy';

/*
  GT-318 header identity pins, in the same file-content style as the
  responsiveFixes and launcherDrag guards (the suite is DOM-free, so
  the behaviour is pinned at the wiring level).

  Defect being pinned against: App used to seed userEmail and
  businessName from the dictionary's sample demo identity (GT-258),
  and the header pill rendered businessName for any signed-in
  session. A signed-in session whose business row had not loaded (or
  failed to load) therefore showed the sample business name in the
  header, the exact defect in the owner's Dec 3 screenshot.
*/

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

function readRepoFile(path: string): string {
  return readFileSync(join(repoRoot, path), 'utf8');
}

const app = readRepoFile('src/App.tsx');

test('GT-318: App identity state starts empty, never seeded from the sample identity', () => {
  assert.ok(
    app.includes("const [userEmail, setUserEmail] = useState('');"),
    'userEmail must initialise to an empty string',
  );
  assert.ok(
    app.includes("const [businessName, setBusinessName] = useState('');"),
    'businessName must initialise to an empty string',
  );
  assert.equal(
    app.includes('demoIdentity'),
    false,
    'App.tsx must not read the sample demo identity at all',
  );
});

test('GT-318: header label falls back to Log in when signed in with no business name', () => {
  assert.ok(
    app.includes(
      'loginLabel={signedIn && businessName ? businessName : copy.nav.login}',
    ),
    'loginLabel must require a non-empty businessName before showing it',
  );
});

test('GT-318: the sample identity stays in copy as labelled demo copy', () => {
  assert.ok(
    EN_COPY.demoIdentity.businessName.toLowerCase().includes('sample'),
    'the demo identity business name must stay labelled as a sample',
  );
  assert.ok(
    EN_COPY.demoIdentity.email.startsWith('sample@'),
    'the demo identity email must stay labelled as a sample',
  );
});

test('GT-332: footer Privacy and Terms are real links to the legal pages', () => {
  const landing = readRepoFile('src/components/StillSpaceLanding.tsx');
  assert.ok(
    landing.includes('href="/privacy"'),
    'the Privacy footer entry must link to the real /privacy page',
  );
  assert.ok(
    landing.includes('href="/terms"'),
    'the Terms footer entry must link to the real /terms page',
  );
  assert.equal(
    landing.includes("onClick={() => onOpenLegal('privacy')}"),
    false,
    'the Privacy footer entry must no longer be a button that opens the modal',
  );
  assert.equal(
    landing.includes("onClick={() => onOpenLegal('terms')}"),
    false,
    'the Terms footer entry must no longer be a button that opens the modal',
  );
  const css = readRepoFile('src/still-space.css');
  assert.ok(
    css.includes('.ss .foot-links a, .ss .foot-links button'),
    'footer buttons must share the footer link styling',
  );
});
