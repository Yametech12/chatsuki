import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EN_COPY } from '../i18n/copy';

/*
  GT-289 Phase 2 pins. Each test pins one Design Auditor item (L1 to
  L8, P2R1 to P2R6, P2I1 to P2I6) to the exact copy string or source
  rule that answers it, in the same file-content style as the
  responsiveFixes pins. Behavior that needs a real Google sign-in
  stays owner-verifiable; these pins keep a future edit from
  silently dropping a Phase 2 change.
*/

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

function readRepoFile(path: string): string {
  return readFileSync(join(repoRoot, path), 'utf8');
}

test('L1: the loading state is a visible status line, not a blank screen', () => {
  const app = readRepoFile('src/App.tsx');
  assert.ok(app.includes('role="status"'), 'App.tsx has no role="status" holding state');
  assert.ok(
    app.includes('Checking your sign-in...'),
    'App.tsx is missing the sign-in holding line',
  );
  assert.ok(
    app.includes("dashboardGate(authPhase) === 'loading') {\n    return <ViewLoadingStatus />;"),
    'the dashboard gate loading phase does not render the status line',
  );
});

test('L2: the business and email fields render only in the demo branch', () => {
  const login = readRepoFile('src/components/LoginPage.tsx');
  assert.ok(
    login.includes('{!isSupabaseConfigured && ('),
    'LoginPage does not gate the fields on the unconfigured branch',
  );
  const gateIndex = login.indexOf('{!isSupabaseConfigured && (');
  const fieldIndex = login.indexOf('id="login-business-name"');
  assert.ok(fieldIndex > gateIndex, 'the business field is not inside the demo branch');
});

test('L3: the login value line is the exact audited copy', () => {
  assert.equal(
    EN_COPY.login.valueLine,
    'Signing in opens your dashboard: your three connections, your price sheet, and the bookings and leads Chatsuki collects for you, all in one place.',
  );
  const login = readRepoFile('src/components/LoginPage.tsx');
  assert.ok(login.includes('{copy.valueLine}'), 'LoginPage does not render the value line');
});

test('L4 and L8: the Google button carries pending and probing labels', () => {
  assert.equal(EN_COPY.login.pendingBtn, 'Opening Google sign-in...');
  assert.equal(EN_COPY.login.probingBtn, 'Checking Google sign-in...');
  const login = readRepoFile('src/components/LoginPage.tsx');
  assert.ok(
    login.includes('probing ? copy.probingBtn : pending ? copy.pendingBtn : copy.submitBtn'),
    'the button label does not switch on probing and pending',
  );
  assert.ok(
    login.includes('disabled={pending || probing || (isSupabaseConfigured && googleOff)}'),
    'the button is not disabled while probing or pending',
  );
  assert.ok(
    login.includes('useState(isSupabaseConfigured)'),
    'the probing state does not start true in configured mode',
  );
});

test('L5: the OAuth failure alert is fixed human copy, never the raw message', () => {
  assert.equal(
    EN_COPY.login.errorOAuth,
    'Google sign-in did not finish, so nothing was started. Try again with the button below, or email epimetheus.support@gmail.com and we will help you sign in.',
  );
  const login = readRepoFile('src/components/LoginPage.tsx');
  assert.ok(!login.includes('oauthError.message'), 'the raw provider message reaches the UI');
  assert.ok(login.includes('copy.errorOAuth'), 'LoginPage does not render the human copy');
  assert.ok(login.includes('mailto:'), 'the support address is not a mailto link');
});

test('L6: only the plan string crosses the redirect, and the panel reflects it', () => {
  const login = readRepoFile('src/components/LoginPage.tsx');
  assert.ok(
    login.includes("window.sessionStorage.setItem(LOGIN_INTENT_KEY, plan ?? 'none')"),
    'LoginPage does not persist the picked plan before the OAuth call',
  );
  const auth = readRepoFile('src/lib/auth.ts');
  assert.ok(
    auth.includes("export const LOGIN_INTENT_KEY = 'chatsuki_login_intent';"),
    'the intent key is not the audited key',
  );
  const app = readRepoFile('src/App.tsx');
  assert.ok(
    app.includes('window.sessionStorage.getItem(LOGIN_INTENT_KEY)'),
    'App does not read the intent key on session restore',
  );
  assert.ok(
    app.includes('window.sessionStorage.removeItem(LOGIN_INTENT_KEY)'),
    'App does not clear the intent key after reading it',
  );
  assert.ok(
    app.includes('plan={dashboardPlan ?? loginPlan}'),
    'App does not hand the plan to the dashboard',
  );
  const workbench = readRepoFile('src/components/dashboard/workbench.tsx');
  assert.ok(workbench.includes('copy.regularBadge'), 'the confirm panel ignores a regular pick');
  assert.ok(
    workbench.includes('copy.regularConfirmBtn'),
    'the confirm button ignores a regular pick',
  );
  assert.equal(EN_COPY.dashboard.regularBadge, '₱12,000 regular setup');
  assert.equal(EN_COPY.dashboard.regularConfirmBtn, 'Confirm ₱12,000 regular setup');
});

test('L7: an OAuth error return opens the login view on the notice kind read from the error value', () => {
  assert.equal(
    EN_COPY.login.signInCancelled,
    'Sign-in was cancelled before it finished. You can try again below, go back to the site, or email epimetheus.support@gmail.com for help.',
  );
  assert.equal(
    EN_COPY.login.signInExpired,
    'Your sign-in session expired before it finished. Try again with the button below, or email epimetheus.support@gmail.com for help.',
  );
  const app = readRepoFile('src/App.tsx');
  assert.ok(
    app.includes('readOAuthErrorNotice'),
    'App never reads the OAuth error return value',
  );
  assert.ok(
    app.includes("setLoginNotice(oauthErrorNotice)"),
    'App does not seed the notice kind read from the error value',
  );
  assert.ok(
    !app.includes("setLoginNotice('cancelled')"),
    'App still seeds the cancellation notice for every error return',
  );
  const login = readRepoFile('src/components/LoginPage.tsx');
  assert.ok(
    login.includes('copy.signInCancelled'),
    'LoginPage does not render the cancellation copy',
  );
  assert.ok(
    login.includes('copy.signInExpired'),
    'LoginPage does not render the expired-state copy',
  );
});

test('GT-332: an expired OAuth state shows the expired notice, never the cancellation copy', () => {
  const app = readRepoFile('src/App.tsx');
  assert.ok(
    app.includes("'bad_oauth_state'"),
    'App does not map bad_oauth_state to the expired notice',
  );
  assert.ok(
    app.includes("'otp_expired'"),
    'App does not map otp_expired to the expired notice',
  );
  assert.ok(
    app.includes("return 'expired'"),
    'App has no expired notice kind for the expired state',
  );
  assert.ok(
    app.includes("params.get('error_code')"),
    'App never reads the error_code value from the return',
  );
  const login = readRepoFile('src/components/LoginPage.tsx');
  assert.ok(
    login.includes("alertKind === 'expired'"),
    'LoginPage does not select the expired copy for the expired kind',
  );
  assert.ok(
    login.includes('copy.signInExpired'),
    'LoginPage does not render the expired-state copy',
  );
  assert.ok(
    !EN_COPY.login.signInExpired.toLowerCase().includes('cancelled'),
    'the expired notice must not claim a cancellation',
  );
});

test('GT-332: a genuine cancellation still shows the cancellation notice', () => {
  const app = readRepoFile('src/App.tsx');
  assert.ok(
    app.includes("'access_denied'"),
    'App does not map access_denied to the cancellation notice',
  );
  assert.ok(
    app.includes("return 'cancelled'"),
    'App has no cancellation notice kind for a genuine cancellation',
  );
  const login = readRepoFile('src/components/LoginPage.tsx');
  assert.ok(
    login.includes("alertKind === 'cancelled'"),
    'LoginPage does not select the cancellation copy for the cancelled kind',
  );
  assert.ok(
    login.includes('copy.signInCancelled'),
    'LoginPage does not render the cancellation copy',
  );
});

test('GT-332: an unknown OAuth error value falls back to the generic notice, never the cancellation copy', () => {
  const app = readRepoFile('src/App.tsx');
  assert.ok(
    app.includes("return 'failed'"),
    'App has no generic fallback notice kind for unrecognized error values',
  );
  const login = readRepoFile('src/components/LoginPage.tsx');
  assert.ok(
    login.includes('copy.errorOAuth'),
    'LoginPage does not render the generic failure copy for the failed kind',
  );
  assert.ok(
    !app.includes("setLoginNotice('cancelled')"),
    'an unknown error value must never seed the cancellation notice',
  );
  assert.ok(
    !EN_COPY.login.errorOAuth.toLowerCase().includes('cancelled'),
    'the generic fallback notice must not claim a cancellation',
  );
});

test('GT-332 (D1): the SPA fallback rewrite is last and excludes /api in the pattern', () => {
  const vercel = JSON.parse(readRepoFile('vercel.json')) as {
    rewrites?: { source: string; destination: string }[];
  };
  const rewrites = vercel.rewrites ?? [];
  const fallback = rewrites.filter((rule) => rule.destination === '/index.html');
  assert.equal(fallback.length, 1, 'exactly one rewrite must send paths to the SPA entry');
  assert.equal(
    rewrites[rewrites.length - 1]?.destination,
    '/index.html',
    'the SPA fallback rewrite must be last so the specific rewrites win',
  );
  /* The fallback is the documented named-parameter lookahead
     /:path((?!api/).*). A bare-group lookahead was rejected by
     Vercel with 400 invalid_rewrite, and the documented SPA
     catch-all /(.*) that replaced it swallowed the dynamic
     /api/agent route live, because the dynamic route is not matched
     by the filesystem check. The source contains the path-to-regexp
     parameter :path, so it is asserted as an exact string below,
     not exercised as a regex. The /api exclusion is verified live
     after deploy (fetch a real /api route and confirm JSON, not the
     SPA shell); the specific rewrites sit before the fallback and
     win by first-match order, and real files are served before
     rewrites. */
  assert.equal(
    fallback[0]?.source,
    '/:path((?!api/).*)',
    'the fallback source must be the documented named-parameter lookahead excluding /api',
  );
  const specific = rewrites.slice(0, -1).map((rule) => `${rule.source} -> ${rule.destination}`);
  for (const entry of ['/desk -> /desk.html', '/desk/:id -> /desk.html', '/developers -> /developers.html', '/privacy -> /privacy.html', '/terms -> /terms.html']) {
    assert.ok(specific.includes(entry), `${entry} must sit before the fallback`);
  }
});

test('P2R1 and P2R2: the orphaned components and hero image are deleted', () => {
  for (const path of [
    'src/components/HeroShowcase.tsx',
    'src/components/InteractiveDemo.tsx',
    'src/components/HowItWorks.tsx',
    'src/components/ProblemsSection.tsx',
    'src/components/PilotPricing.tsx',
    'src/components/BubbleMark.tsx',
    'src/assets/images/hero_cafe_ambient_1795948392775.jpg',
  ]) {
    assert.ok(!existsSync(join(repoRoot, path)), `${path} still exists`);
  }
});

test('P2R1: the copy sections with no remaining readers are removed, the rest stay', () => {
  for (const copy of [EN_COPY]) {
    assert.ok(!('problems' in copy), 'the problems section is still in the dictionary');
    assert.ok(!('howItWorks' in copy), 'the howItWorks section is still in the dictionary');
    assert.ok(!('pricing' in copy), 'the pricing section is still in the dictionary');
    assert.ok('demo' in copy, 'the demo section must stay (demoBot.test reads it)');
    assert.ok('footer' in copy, 'the footer section must stay (App reads it)');
    assert.ok(
      'showcase' in copy.hero,
      'hero.showcase must stay (demoBot.test reads it)',
    );
  }
});

test('P2R3: dead stylesheet selectors are gone, live widget selectors stay', () => {
  const css = readRepoFile('src/index.css');
  for (const dead of [
    '.hero-confirm-sequence',
    '.hero-confirm-chip',
    '.sync-row',
    '.hero-stage-fade',
    '.rotator-word',
  ]) {
    assert.ok(!css.includes(dead), `${dead} is still in index.css`);
  }
  for (const live of ['.bubble-in', '.pulse-dot', '.typing-dot', '.mark-bob']) {
    assert.ok(css.includes(live), `${live} must stay (ChatWidget uses it)`);
  }
});

test('P2R4 and P2I4: Still Space strings drop dead keys and fix the demo CTA', () => {
  const landing = readRepoFile('src/components/StillSpaceLanding.tsx');
  for (const dead of ['motionLabel', 'motionFull', 'motionCalm', 'footLanguage']) {
    assert.ok(!landing.includes(dead), `${dead} is still in the strings record`);
  }
  assert.ok(
    landing.includes("demoCta: 'See pricing and start'"),
    'the demo CTA label is not the audited copy',
  );
});

test('P2R5: the login brand mark is not a second back button', () => {
  const login = readRepoFile('src/components/LoginPage.tsx');
  const header = login.slice(login.indexOf('<header'), login.indexOf('</header>'));
  assert.equal(
    (header.match(/onClick={onBack}/g) ?? []).length,
    1,
    'the login header must carry exactly one back action',
  );
  assert.ok(header.includes('{copy.backToSite}'), 'the labeled Back to site button is gone');
});

test('P2R6 and P2I2: the desk footer rule backs a real return-leg footer and the desk gains a loading note', () => {
  const desk = readRepoFile('public/desk.html');
  const deskJs = readRepoFile('public/desk.js');
  assert.ok(
    desk.includes('<footer><a href="https://chatsuki.vercel.app/">Back to Chatsuki</a>'),
    'the desk return-leg footer is gone from desk.html',
  );
  assert.ok(
    deskJs.includes("addMessage('note', 'Loading this desk...')"),
    'desk.js does not render the loading note on load',
  );
});

test('P2I1: the bookings empty state names what appears there', () => {
  assert.equal(
    EN_COPY.dashboard.real.bookings.empty,
    'No bookings in this view yet. Bookings will appear here as they come in.',
  );
});

test('P2I3: the post-lead pilot button matches the chip target size', () => {
  const widget = readRepoFile('src/components/ChatWidget.tsx');
  assert.ok(
    widget.includes('btn-primary min-h-[44px] px-5 py-2 text-sm'),
    'the Start a pilot button does not carry the 44px, text-sm classes',
  );
});

test('P2I5 and P2I6: back labels and the trust list use the tightened copy', () => {
  assert.equal(EN_COPY.notFound.homeLabel, 'Back to site');
  assert.equal(EN_COPY.hero.trustItems[0], 'Accounts stay under your name');
  assert.equal(EN_COPY.hero.trustItems[1], 'We never see your passwords');
  assert.equal(EN_COPY.hero.trustItems[2], 'Disconnect anytime');
});

