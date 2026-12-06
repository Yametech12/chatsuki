import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/*
  GT-293 Phase C micro-interaction pins, in the same file-content
  style as the brandAssets and responsiveFixes guards: easing swap,
  view-switch mount animation, and the sign-out confirmation wiring.
  The suite is DOM-free (node:test, no jsdom in this repo), so the
  sign-out behavior is pinned at the wiring level: every Log out
  entry point calls requestSignOut, the raw onLogout prop is invoked
  in exactly one place (confirmSignOut), and cancel invokes nothing.
*/

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

function readRepoFile(path: string): string {
  return readFileSync(join(repoRoot, path), 'utf8');
}

test('ease-press carries the brief curve', () => {
  const css = readRepoFile('src/index.css');
  assert.ok(
    css.includes('--ease-press: cubic-bezier(0.22, 1, 0.36, 1)'),
    'index.css --ease-press is not the brief curve cubic-bezier(0.22, 1, 0.36, 1)',
  );
  assert.ok(
    !css.includes('--ease-press: cubic-bezier(0, 0, 0.2, 1)'),
    'the retired ease-press curve is still declared',
  );
  assert.ok(
    css.includes('--ease-editorial: cubic-bezier(0.16, 1, 0.3, 1)'),
    '--ease-editorial must stay unchanged',
  );
  assert.ok(
    css.includes('--transition-duration-state: 200ms'),
    'the state duration token must stay 200ms (inside the 180 to 240ms brief band)',
  );
});

test('view-enter keyframes and utilities exist at 220ms with the brief curve', () => {
  const css = readRepoFile('src/index.css');
  assert.ok(css.includes('@keyframes chatsuki-view-enter'), 'view-enter keyframes are missing');
  const start = css.indexOf('@keyframes chatsuki-view-enter');
  const block = css.slice(start, css.indexOf('}', css.indexOf('100%', start)) + 1);
  assert.ok(block.includes('opacity: 0'), 'view-enter does not start transparent');
  assert.ok(block.includes('translate3d(0, 8px, 0)'), 'view-enter has no subtle vertical slide');
  assert.ok(block.includes('opacity: 1'), 'view-enter does not end opaque');
  assert.ok(
    css.includes(
      '--animate-view-enter: chatsuki-view-enter 220ms cubic-bezier(0.22, 1, 0.36, 1) backwards',
    ),
    'the animate-view-enter token is missing its 220ms duration, brief curve, or backwards fill',
  );
  assert.ok(css.includes('--motion-duration-view: 220ms'), 'the view duration token is missing');
  assert.ok(css.includes('.chatsuki-view-enter'), 'the chatsuki-view-enter utility class is missing');
  assert.ok(
    css.includes('animation-duration: var(--motion-duration-view)'),
    'the utility does not consume the view duration token',
  );
  assert.ok(
    css.includes('animation-timing-function: var(--ease-press)'),
    'the utility does not consume the press easing token',
  );
  assert.ok(
    css.includes('animation-fill-mode: backwards'),
    'the utility fill mode must be backwards so no transform persists',
  );
});

test('view-enter animation is fully disabled under prefers-reduced-motion', () => {
  const css = readRepoFile('src/index.css');
  const reduceStart = css.lastIndexOf('@media (prefers-reduced-motion: reduce)');
  assert.ok(reduceStart >= 0, 'the reduced-motion block is missing');
  const reduceBlock = css.slice(reduceStart);
  assert.ok(
    reduceBlock.includes('.chatsuki-view-enter'),
    'the reduced-motion block does not name the view-enter class',
  );
  assert.ok(
    reduceBlock.includes('.animate-view-enter'),
    'the reduced-motion block does not name the animate-view-enter utility',
  );
  assert.ok(
    reduceBlock.includes('animation: none !important'),
    'the view-enter animation is not fully disabled under reduced motion',
  );
});

test('App applies the view-enter animation to every view switch', () => {
  const app = readRepoFile('src/App.tsx');
  assert.ok(
    app.includes('animate-view-enter'),
    'App.tsx does not apply the view-enter animation',
  );
  assert.ok(
    app.includes('className="min-h-screen bg-canvas text-ink flex flex-col animate-view-enter"'),
    'the not-found view does not carry the view-enter animation',
  );
  // Landing: the animation lives on the StillSpaceLanding root, not
  // on the App wrapper that also contains the fixed ChatWidget.
  const landing = readRepoFile('src/components/StillSpaceLanding.tsx');
  assert.ok(
    landing.includes('chatsuki-view-enter'),
    'the StillSpaceLanding root does not carry the view-enter class',
  );
  assert.ok(
    app.includes('id="top" className="min-h-screen"'),
    'the landing wrapper in App.tsx must stay unanimated so the fixed chat launcher is never under a transformed ancestor',
  );
});

test('Log out opens the confirmation; onLogout runs only on confirm', () => {
  const page = readRepoFile('src/components/DashboardPage.tsx');
  assert.ok(
    page.includes('const [confirmingSignOut, setConfirmingSignOut] = useState(false)'),
    'DashboardPage has no confirmingSignOut state',
  );
  assert.ok(
    page.includes('const requestSignOut = useCallback(() => setConfirmingSignOut(true), [])'),
    'requestSignOut does not just open the confirmation',
  );
  // The header Log out button must open the confirmation, not log out.
  assert.ok(
    page.includes('onClick={requestSignOut}'),
    'no entry point calls requestSignOut',
  );
  assert.ok(
    !page.includes('onClick={onLogout}'),
    'a Log out button still calls onLogout directly',
  );
  // Both workbench modes receive the wrapped handler.
  assert.equal(
    page.split('onLogout={requestSignOut}').length - 1,
    2,
    'RealDashboard and DemoWorkbench must both receive requestSignOut as their onLogout',
  );
  // The original onLogout is invoked in exactly one place: the
  // confirm handler. (Declarations and the comment do not count.)
  const confirmStart = page.indexOf('const confirmSignOut');
  assert.ok(confirmStart >= 0, 'confirmSignOut handler is missing');
  const confirmBlock = page.slice(confirmStart, page.indexOf('}, [onLogout]);', confirmStart));
  assert.ok(confirmBlock.includes('setConfirmingSignOut(false)'), 'confirm does not close the modal');
  assert.ok(confirmBlock.includes('onLogout()'), 'confirm does not call the original onLogout');
  assert.equal(
    page.split('onLogout()').length - 1,
    1,
    'onLogout() must be invoked exactly once in DashboardPage (inside confirmSignOut)',
  );
  // Cancel closes and calls nothing.
  const cancelStart = page.indexOf('const cancelSignOut');
  const cancelBlock = page.slice(cancelStart, page.indexOf(');', cancelStart));
  assert.ok(cancelBlock.includes('setConfirmingSignOut(false)'), 'cancel does not close the modal');
  assert.ok(!cancelBlock.includes('onLogout'), 'cancel must never call onLogout');
});

test('sign-out confirmation modal carries the dialog semantics and copy keys', () => {
  const page = readRepoFile('src/components/DashboardPage.tsx');
  for (const needle of [
    'role="dialog"',
    'aria-modal="true"',
    'aria-labelledby="sign-out-confirm-title"',
    'id="sign-out-confirm-title"',
    'fixed inset-0',
    'bg-card',
    'border border-line',
    'font-serif',
    'autoFocus',
    'onClick={confirmSignOut}',
    'onClick={cancelSignOut}',
    "e.key === 'Escape'",
    'copy.signOutHeading',
    'copy.signOutBody',
    'copy.signOutStayBtn',
    'copy.signOutConfirmBtn',
  ]) {
    assert.ok(page.includes(needle), `DashboardPage sign-out modal is missing: ${needle}`);
  }
  const copy = readRepoFile('src/i18n/copy.ts');
  for (const needle of [
    'signOutHeading: string',
    'signOutBody: string',
    'signOutStayBtn: string',
    'signOutConfirmBtn: string',
    "signOutHeading: 'Sign out of Chatsuki?'",
    "signOutStayBtn: 'Stay signed in'",
    "signOutConfirmBtn: 'Sign out'",
    'sign in again with Google at any time to return to your business dashboard',
  ]) {
    assert.ok(copy.includes(needle), `copy.ts sign-out copy is missing: ${needle}`);
  }
});

test('desktop rail Log out carries the state transition treatment', () => {
  const workbench = readRepoFile('src/components/dashboard/workbench.tsx');
  const start = workbench.indexOf('onClick={onLogout}');
  assert.ok(start >= 0, 'the rail Log out button is missing');
  const button = workbench.slice(workbench.lastIndexOf('<button', start), workbench.indexOf('>', start));
  for (const needle of [
    'transition-[color,transform]',
    'duration-state',
    'ease-press',
    'active:scale-[0.98]',
    'hover:text-accent',
  ]) {
    assert.ok(button.includes(needle), `the rail Log out button is missing: ${needle}`);
  }
});

test('Back to site arrows slide on group hover in dashboard and login', () => {
  for (const path of ['src/components/DashboardPage.tsx', 'src/components/LoginPage.tsx']) {
    const file = readRepoFile(path);
    assert.ok(
      file.includes('group-hover:-translate-x-0.5'),
      `${path} Back to site arrow has no group-hover slide`,
    );
    assert.ok(
      file.includes('transition-transform duration-state ease-press group-hover:-translate-x-0.5'),
      `${path} Back to site arrow slide does not use the state duration and press easing`,
    );
  }
  const page = readRepoFile('src/components/DashboardPage.tsx');
  assert.ok(
    page.includes('hover:bg-surface'),
    'the dashboard Back to site button has no tactile hover surface',
  );
});

test('GT-296: workbench declares the testbot view with the sandbox title as its nav label', () => {
  const workbench = readRepoFile('src/components/dashboard/workbench.tsx');
  assert.ok(
    workbench.includes("export type DashboardView = 'bookings' | 'sheet' | 'connections' | 'testbot' | 'agentAccess'"),
    'DashboardView does not declare the testbot view',
  );
  assert.ok(
    workbench.includes("view: 'testbot'"),
    'NAV_ITEMS has no testbot entry',
  );
  assert.ok(
    workbench.includes('label: (copy) => copy.real.sandbox.title'),
    'the testbot nav label does not read copy.real.sandbox.title',
  );
});

test('GT-296: RealDashboard renders the sandbox exactly once, as the always-open testbot tab', () => {
  const real = readRepoFile('src/components/dashboard/RealDashboard.tsx');
  assert.equal(
    real.split('<SandboxWithItems').length - 1,
    1,
    'RealDashboard must contain exactly one <SandboxWithItems usage',
  );
  const usageStart = real.indexOf('<SandboxWithItems');
  const usage = real.slice(usageStart, real.indexOf('/>', usageStart));
  assert.ok(usage.includes('alwaysOpen'), 'the single SandboxWithItems usage is not alwaysOpen');
});

test('GT-296: bookings and sheet views no longer embed the sandbox', () => {
  const real = readRepoFile('src/components/dashboard/RealDashboard.tsx');
  const bookingsStart = real.indexOf('const bookingsView');
  const sheetStart = real.indexOf('const sheetView');
  const centerStart = real.indexOf('const center');
  assert.ok(bookingsStart >= 0 && sheetStart > bookingsStart && centerStart > sheetStart,
    'view definitions are missing or out of order');
  assert.ok(
    !real.slice(bookingsStart, sheetStart).includes('SandboxWithItems'),
    'bookingsView still embeds the sandbox',
  );
  assert.ok(
    !real.slice(sheetStart, centerStart).includes('SandboxWithItems'),
    'sheetView still embeds the sandbox',
  );
});

test('GT-296: the /api/desk sandbox contract strings are unchanged', () => {
  const real = readRepoFile('src/components/dashboard/RealDashboard.tsx');
  for (const needle of [
    "fetch('/api/desk'",
    'business: businessId',
    'history.slice(-12)',
    /* GT-303: the sandbox now sends the dashboard language. */
    'lang: language',
  ]) {
    assert.ok(real.includes(needle), `RealDashboard sandbox contract string is missing: ${needle}`);
  }
});

test('GT-296: only RealDashboard opts the nav into the testbot tab; the demo nav is unchanged', () => {
  const real = readRepoFile('src/components/dashboard/RealDashboard.tsx');
  assert.ok(real.includes('showTestBot'), 'RealDashboard does not pass showTestBot');
  const page = readRepoFile('src/components/DashboardPage.tsx');
  assert.ok(
    !page.includes('showTestBot'),
    'DashboardPage (demo mode) must not pass showTestBot',
  );
});
