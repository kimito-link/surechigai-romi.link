#!/usr/bin/env node
/**
 * ストア用スクショの元画像を、本番 Web に「審査用デモアカウント」でログインして撮る。
 * 2026-12-14 りんくさん「実機で撮るのはめんどう、ほかの方法ない？」への答え。
 *
 * ログインの流れ（ネイティブの「デモアカウントでログイン」と同じ）:
 *   1. POST /api/auth/review-demo { loginId, password } → Clerk の ticket
 *   2. ブラウザの window.Clerk で signIn.create({ strategy: "ticket" }) → setActive
 *      （Web は satellite のことがあるので、だめなら primary のサインイン画面に __clerk_ticket で入る）
 * ID とパスワードは GitHub の secrets（IOS_REVIEW_DEMO_USERNAME / IOS_REVIEW_DEMO_PASSWORD）から。
 * ログに出さない。
 *
 * 出力: <OUT>/<名前>.png（430x932 の @3x = 1290x2796）。仕上げは render-store-art.mjs frames。
 * 使い方: node scripts/store-art/capture-store-screens.mjs [OUT]
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const BASE = process.env.SCREENSHOT_URL || 'https://surechigai.kimito.link';
const OUT = process.argv[2] || 'store-art-out/raw';
const USER = process.env.IOS_REVIEW_DEMO_USERNAME;
const PASS = process.env.IOS_REVIEW_DEMO_PASSWORD;
const CLERK_SECRET = process.env.CLERK_SECRET_KEY;
// 審査用デモの Clerk ユーザー（server/review-demo-login.ts の REVIEW_DEMO_CLERK_EXTERNAL_ID と同じ）
const DEMO_EXTERNAL_ID = 'surechigai-app-review-demo';
if ((!USER || !PASS) && !CLERK_SECRET) {
  console.error('IOS_REVIEW_DEMO_USERNAME / IOS_REVIEW_DEMO_PASSWORD も CLERK_SECRET_KEY もありません');
  process.exit(1);
}

async function loadChromium() {
  try {
    return (await import('playwright')).chromium;
  } catch {
    try {
      return (await import('@playwright/test')).chromium;
    } catch {
      return createRequire(import.meta.url)('playwright').chromium;
    }
  }
}

// 秋葉原駅（ヘッダの絵と同じ場所）。位置情報はこの座標で許可する。
const GEO = { latitude: 35.69838, longitude: 139.77302, accuracy: 8 };

const ROUTES = (process.env.STORE_SCREEN_ROUTES || '/,/checkin,/map,/zukan,/nearby,/mypage').split(',');

const HIDE_CSS = `#guest-fixed-footer{display:none!important}
*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;transition-duration:0s!important}`;

async function getTicket() {
  if (!USER || !PASS) return getTicketFromClerk();
  const r = await fetch(`${BASE}/api/auth/review-demo`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ loginId: USER, password: PASS }),
  });
  const j = await r.json().catch(() => null);
  if (!j?.ok || !j.ticket) throw new Error(`review-demo login failed: HTTP ${r.status} ${j?.error ?? ''}`);
  return j.ticket;
}

/**
 * パスワードが無いとき: 審査用デモの Clerk ユーザーにだけ、サーバーと同じ手順で ticket を作る
 * （2026-12-14 りんくさん承認「このほうほうでよいです」）。
 */
async function getTicketFromClerk() {
  const h = { Authorization: `Bearer ${CLERK_SECRET}`, 'Content-Type': 'application/json' };
  // ★2026-12-14: kimito.link の Clerk はメール識別子が無効で、審査用デモの ticket は断られる。
  //   りんくさん承認で、見本ユーザー @yukkurikonta（りんくさんのサブアカウント）で撮る。
  const xHandle = process.env.STORE_SCREEN_X_HANDLE;
  if (xHandle) {
    const q = await fetch(`https://api.clerk.com/v1/users?query=${encodeURIComponent(xHandle)}&limit=10`, { headers: h });
    const users = await q.json().catch(() => []);
    const hit = (Array.isArray(users) ? users : []).find((u) =>
      (u.external_accounts ?? []).some((a) => String(a.username ?? '').toLowerCase() === xHandle.toLowerCase()),
    );
    if (!hit) throw new Error(`X の @${xHandle} の Clerk ユーザーが見つからない（HTTP ${q.status}、候補 ${Array.isArray(users) ? users.length : 0}）`);
    const t = await fetch('https://api.clerk.com/v1/sign_in_tokens', {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ user_id: hit.id, expires_in_seconds: 600 }),
    });
    const j = await t.json().catch(() => null);
    if (!j?.token) throw new Error(`sign_in_tokens failed: HTTP ${t.status}`);
    console.log(`@${xHandle} でログインする`);
    return j.token;
  }
  const u = await fetch(`https://api.clerk.com/v1/users?external_id=${DEMO_EXTERNAL_ID}`, { headers: h });
  const list = await u.json().catch(() => []);
  const id = Array.isArray(list) ? list[0]?.id : null;
  if (!id) throw new Error(`審査用デモの Clerk ユーザーが見つからない（HTTP ${u.status}）`);
  // メールアドレスの無いユーザーの ticket は Clerk に断られる。サーバー（server/review-demo-login.ts の
  // ensureClerkDemoIdentification、#235）と同じく、審査用デモにだけメールアドレスをつける。
  if (!(list[0]?.email_addresses?.length > 0) && !list[0]?.username) {
    const add = await fetch('https://api.clerk.com/v1/email_addresses', {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ user_id: id, email_address: 'surechigai-app-review@kimito.link', verified: true, primary: true }),
    });
    console.log(`審査用デモにメールアドレスをつけた: HTTP ${add.status} ${(await add.text()).slice(0, 300)}`);
  }
  const t = await fetch('https://api.clerk.com/v1/sign_in_tokens', {
    method: 'POST',
    headers: h,
    body: JSON.stringify({ user_id: id, expires_in_seconds: 600 }),
  });
  const j = await t.json().catch(() => null);
  if (!j?.token) throw new Error(`sign_in_tokens failed: HTTP ${t.status}`);
  return j.token;
}

async function signIn(page) {
  await page.goto(`${BASE}/sign-in`, { waitUntil: 'networkidle', timeout: 90_000 }).catch(() => {});
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 60_000 }).catch(() => {});
  const info = await page.evaluate(() => ({
    hasClerk: !!window.Clerk,
    loaded: !!window.Clerk?.loaded,
    isSatellite: !!window.Clerk?.isSatellite,
    signInUrl: window.Clerk?.__unstable__environment?.displayConfig?.signInUrl ?? null,
  }));
  console.log('clerk:', JSON.stringify(info));

  const ticket = await getTicket();
  const direct = await page
    .evaluate(async (t) => {
      try {
        const res = await window.Clerk.client.signIn.create({ strategy: 'ticket', ticket: t });
        if (res.status !== 'complete') return `status=${res.status}`;
        await window.Clerk.setActive({ session: res.createdSessionId });
        return 'ok';
      } catch (e) {
        return `error: ${String(e?.message || e).slice(0, 200)}`;
      }
    }, ticket)
    .catch((e) => `evaluate error: ${e.message}`);
  console.log('ticket sign-in (direct):', direct);
  if (direct === 'ok') return true;

  // satellite のとき: primary のサインイン画面に ticket を渡して入り、こちらへ戻る。
  if (info.signInUrl) {
    const t2 = await getTicket();
    const u = new URL(info.signInUrl);
    u.searchParams.set('__clerk_ticket', t2);
    u.searchParams.set('redirect_url', `${BASE}/mypage`);
    await page.goto(u.toString(), { waitUntil: 'networkidle', timeout: 90_000 }).catch(() => {});
    await page.waitForTimeout(8000);
    console.log('after primary ticket url:', page.url().split('?')[0]);
    return true;
  }
  return false;
}

const chromium = await loadChromium();
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const ctx = await browser.newContext({
  viewport: { width: 430, height: 932 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  locale: 'ja-JP',
  timezoneId: 'Asia/Tokyo',
  geolocation: GEO,
  permissions: ['geolocation'],
  userAgent:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
});
await ctx.addInitScript(() => {
  try {
    for (const k of Object.keys(localStorage)) if (/onboarding/i.test(k)) localStorage.setItem(k, 'true');
    // 使い方の案内（lib/tutorial/constants.ts・hooks/use-tutorial.ts）は撮影では出さない
    localStorage.setItem('tutorial_seen_v2', 'true');
    localStorage.setItem('tutorial_completed_fan', 'true');
  } catch {}
});
const page = await ctx.newPage();
const ok = await signIn(page);
console.log('signed in attempt:', ok);

// 撮影用のチェックイン（2026-12-14 りんくさん承認: こん太で秋葉原まわりに数か所）。
// STORE_SCREEN_CHECKINS="lat,lng;lat,lng" の順に、その座標で「現在地を記録する」を押す。
const CHECKINS = (process.env.STORE_SCREEN_CHECKINS || '')
  .split(';')
  .map((p) => p.split(',').map(Number))
  .filter((p) => p.length === 2 && p.every(Number.isFinite));

async function shootScrolled(name, steps = 4) {
  for (let i = 0; i < steps; i++) {
    await page.screenshot({ path: path.join(OUT, `${name}-${i}.png`) });
    await page.mouse.move(215, 500);
    await page.mouse.wheel(0, 700);
    await page.waitForTimeout(2500);
  }
}

for (const [i, [lat, lng]] of CHECKINS.entries()) {
 try {
  await ctx.setGeolocation({ latitude: lat, longitude: lng, accuracy: 8 });
  await page.goto(`${BASE}/checkin`, { waitUntil: 'networkidle', timeout: 90_000 }).catch(() => {});
  await page.addStyleTag({ content: HIDE_CSS }).catch(() => {});
  await page.waitForTimeout(5000);
  const btn = page.getByText('現在地を記録する', { exact: false }).first();
  const visible = await btn.isVisible().catch(() => false);
  console.log(`checkin ${i + 1} (${lat},${lng}): button visible=${visible}`);
  if (!visible) continue;
  await btn.click();
  await page.waitForTimeout(4000);
  // 初回の説明（「次へ」）や確認が出たら進める。押した文言はログに残す。
  const listButtons = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('[role=button],button')].map((b) => b.textContent?.trim()).filter(Boolean).slice(0, 30),
    );
  for (let k = 0; k < 5; k++) {
    let clicked = null;
    for (const label of ['スキップ', '次へ', '記録する', '許可する', 'OK', '公開する', 'はい', '同意する']) {
      const c = page.getByRole('button', { name: label, exact: true }).first();
      if (await c.isVisible().catch(() => false)) {
        await c.click();
        clicked = label;
        break;
      }
    }
    console.log(`  step ${k}: clicked=${clicked} buttons=${JSON.stringify(await listButtons())}`);
    if (!clicked) break;
    await page.waitForTimeout(4000);
  }
  // 説明を閉じたあと、まだ記録されていなければもう一度押す
  const notYet = await page.getByText('今日まだチェックインしていません').first().isVisible().catch(() => false);
  if (notYet && (await btn.isVisible().catch(() => false))) {
    await btn.click();
    console.log('  pressed record again');
    await page.waitForTimeout(4000);
  }
  await page.waitForTimeout(12000);
  await shootScrolled(`checkin-done-${i + 1}`, i === CHECKINS.length - 1 ? 6 : 1);
 } catch (e) {
  console.log(`  checkin ${i + 1} failed: ${String(e.message).slice(0, 200)}`);
 }
}

for (const r of ROUTES) {
  await page.goto(`${BASE}${r}`, { waitUntil: 'networkidle', timeout: 90_000 }).catch(() => console.log(`timeout ${r}`));
  await page.addStyleTag({ content: HIDE_CSS }).catch(() => {});
  await page.waitForTimeout(6000);
  const name = r === '/' ? 'home' : r.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '');
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
  const signedIn = await page.evaluate(() => !!window.Clerk?.user).catch(() => false);
  console.log(`shot ${r} → ${name}.png (Clerk.user=${signedIn})`);
}
await browser.close();
