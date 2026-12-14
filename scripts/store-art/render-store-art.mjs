#!/usr/bin/env node
/**
 * ストア掲載用の絵を作る（App Store のヘッダ・検索結果、Play のフィーチャーグラフィック、
 * 実機スクショの仕上げ）。2026-12-10 りんくさん依頼「ヘッダとかもぜんぶやって」。
 *
 * 方針（DESIGN.md「Anti-Slop」・CLAUDE.md 0.7 / 1.5）:
 *   - 主役は本物の地図。本番 /api/tile（OpenStreetMap）のタイルを敷き、ピンは実座標に置く。
 *     ピンをずらして見栄えを作らない（地図の中心ごと動かす）。
 *   - 右下に「© OpenStreetMap contributors」を入れる（OSM の利用条件）。
 *   - キャラはリポの画像（りんく＝アプリアイコン、こん太、たぬ姉）だけを使う。
 *   - 文字は看板コピー「キミの現在地を、刻む。」と実際の機能の説明だけ。根拠のない数字は書かない。
 *
 * 使い方:
 *   node scripts/store-art/render-store-art.mjs art
 *     → store-assets/play/feature-graphic.png（1024x500、コミットする。Play の提出で使われる）
 *       store-art-out/appstore-header-3840x1646.png（ASC「ヘッダと検索結果」→ヘッダ。手でアップロード）
 *       store-art-out/appstore-search-3840x2560.jpg（同 → 検索結果）
 *       store-art-out/*-guide.png（Apple の「切れない範囲」を赤点線で描いた確認用。アップロードしない）
 *   node scripts/store-art/render-store-art.mjs frames
 *     → store-assets/appstore/raw/<slot>.png（実機スクショ）と screenshot-plan.json の framedCaptions から
 *       store-assets/appstore/screenshots/iphone-67-<slot>.png / iphone-65-<slot>.png
 *       store-assets/play/screenshots-curated/<slot>.png（1080x1920）
 *       を作る。これらがあると提出ワークフローは Web の撮り直しをせず、こちらを上げる。
 *
 * Apple の規格（developer.apple.com/help/app-store-connect/reference/app-information/creative-assets-specifications/）:
 *   ヘッダ 21:9 3840x1646 PNG・安全域 1646x661 (x1097,y493)
 *   検索結果 3:2 1920x1280〜3840x2560 JPEG/PNG・安全域 2168x1030 (x836,y765)
 *   透過は不可。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = path.join(ROOT, 'store-art-out');
const TILE_BASE = process.env.STORE_ART_TILE_BASE || 'https://surechigai.kimito.link/api/tile';
const FONT_CSS = 'https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@500;700;900&display=block';
const NAVY = '#00427B';
const ORANGE = '#DD6500';
const INK = '#0F172A';
const Z = 17; // 地図のズーム。256px タイルを2倍で敷く（iPhone で切り出されても道と駅名が読める）
const S = 2;

async function loadChromium() {
  try {
    return (await import('playwright')).chromium;
  } catch {
    return createRequire(import.meta.url)('playwright').chromium;
  }
}

const b64 = (file) => `data:image/png;base64,${fs.readFileSync(path.join(ROOT, file)).toString('base64')}`;

/** 緯度経度 → ズーム Z の世界ピクセル座標 */
function world(lat, lon) {
  const n = 2 ** Z * 256;
  const x = ((lon + 180) / 360) * n;
  const r = (lat * Math.PI) / 180;
  const y = ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n;
  return [x, y];
}

// 秋葉原駅を「いまいる場所」に、神田明神からの足あとと、近くにいる2人を置く（どれも実座標）。
const ME = { lat: 35.69838, lon: 139.77302, label: '秋葉原にいるよ', handle: '@kimitolink' };
const TRAIL = [
  [35.70203, 139.76797], // 神田明神
  [35.7005, 139.7707],
  [ME.lat, ME.lon],
];
const FRIENDS = [
  { lat: 35.697, lon: 139.767, img: 'assets/images/characters/konta.png', label: '神田にいるよ' },
  { lat: 35.7008, lon: 139.778, img: 'assets/images/characters/tanune.png', label: '聖地巡礼中' },
];

/**
 * W x H の絵。meAt = 「いまいる場所」を置く画面上の位置（地図の中心ごと動かすので座標はずれない）。
 */
function sceneHtml({ W, H, meAt, copy, safe }) {
  const [mx, my] = world(ME.lat, ME.lon);
  const x0 = mx - meAt[0] / S;
  const y0 = my - meAt[1] / S;
  const P = (lat, lon) => {
    const [x, y] = world(lat, lon);
    return [(x - x0) * S, (y - y0) * S];
  };
  const tx0 = Math.floor(x0 / 256);
  const ty0 = Math.floor(y0 / 256);
  const tx1 = Math.floor((x0 + W / S) / 256);
  const ty1 = Math.floor((y0 + H / S) / 256);
  const tiles = [];
  for (let tx = tx0; tx <= tx1; tx++) {
    for (let ty = ty0; ty <= ty1; ty++) {
      tiles.push(
        `<img class="t" src="${TILE_BASE}?z=${Z}&x=${tx}&y=${ty}" style="left:${(tx * 256 - x0) * S}px;top:${(ty * 256 - y0) * S}px">`,
      );
    }
  }
  const me = P(ME.lat, ME.lon);
  const trail = TRAIL.map((p) => P(...p));
  const friends = FRIENDS.map((f) => ({ ...f, at: P(f.lat, f.lon) }));
  return `<!doctype html><html><head><link href="${FONT_CSS}" rel="stylesheet"><style>
*{margin:0;box-sizing:border-box}
body{width:${W}px;height:${H}px;position:relative;overflow:hidden;font-family:'Noto Sans JP',sans-serif;background:#eee}
.t{position:absolute;width:${256 * S}px;height:${256 * S}px;filter:saturate(.8)}
.wash{position:absolute;inset:0;background:rgb(255 255 255 / 30%)}
svg{position:absolute;inset:0}
.ring{position:absolute;border-radius:50%;border:6px solid rgb(0 66 123 / 55%);background:rgb(0 66 123 / 10%)}
.av{position:absolute;border-radius:50%;background:#fff;border:12px solid #fff;box-shadow:0 10px 30px rgb(0 0 0 / 30%)}
.av img{width:100%;height:100%;border-radius:50%;display:block}
.lbl{position:absolute;background:#fff;color:${INK};font-weight:900;border-radius:8px;padding:14px 34px;box-shadow:0 8px 24px rgb(0 0 0 / 22%);white-space:nowrap;transform:translateX(-50%)}
.tag{position:absolute;background:${NAVY};color:#fff;font-weight:700;border-radius:999px;padding:8px 26px;transform:translateX(-50%);white-space:nowrap}
.f{position:absolute;transform:translate(-50%,-50%)}
.attr{position:absolute;right:18px;bottom:12px;font-size:26px;color:#333;background:rgb(255 255 255 / 80%);padding:2px 10px;border-radius:6px}
.copybox{position:absolute;background:#fff;border-radius:8px;padding:36px 48px;box-shadow:0 10px 30px rgb(0 0 0 / 20%)}
.copy{color:${NAVY};font-weight:900;line-height:1.08}
.copy b{color:${ORANGE};font-size:1.45em;display:block}
.sub{font-weight:700;color:${INK};margin-top:18px}
.safe{position:absolute;outline:6px dashed red}
</style></head><body>
${tiles.join('')}<div class="wash"></div>
<svg width="${W}" height="${H}">
<polyline points="${trail.map((p) => p.join(',')).join(' ')}" fill="none" stroke="${ORANGE}" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"/>
${trail.slice(0, -1).map((p) => `<circle cx="${p[0]}" cy="${p[1]}" r="22" fill="#fff" stroke="${ORANGE}" stroke-width="10"/>`).join('')}
${friends.map((f) => `<line x1="${f.at[0]}" y1="${f.at[1]}" x2="${me[0]}" y2="${me[1]}" stroke="${NAVY}" stroke-width="8" stroke-dasharray="4 22" stroke-linecap="round"/>`).join('')}
</svg>
<div class="ring" style="left:${me[0] - 330}px;top:${me[1] - 330}px;width:660px;height:660px"></div>
<div class="av" style="left:${me[0] - 150}px;top:${me[1] - 150}px;width:300px;height:300px"><img src="${b64('assets/images/icon.png')}"></div>
<div class="lbl" style="left:${me[0]}px;top:${me[1] - 300}px;font-size:64px">${ME.label}</div>
<div class="tag" style="left:${me[0]}px;top:${me[1] + 170}px;font-size:40px">${ME.handle}</div>
${friends
  .map(
    (f) => `<div class="f" style="left:${f.at[0]}px;top:${f.at[1]}px"><img src="${b64(f.img)}" width="220"></div>
<div class="lbl" style="left:${f.at[0]}px;top:${f.at[1] - 190}px;font-size:44px">${f.label}</div>`,
  )
  .join('')}
${copy ?? ''}
<div class="attr">© OpenStreetMap contributors</div>
${safe ? `<div class="safe" style="left:${safe[0]}px;top:${safe[1]}px;width:${safe[2]}px;height:${safe[3]}px"></div>` : ''}
</body></html>`;
}

const COPY = (left, top, size, sub) =>
  `<div class="copybox" style="left:${left}px;top:${top}px"><div class="copy" style="font-size:${size}px">キミの<b>現在地</b>を、刻む。</div><div class="sub" style="font-size:${sub}px">Xでシェアすると、地図のカードで届く</div></div>`;

const SCENES = [
  // ヘッダは文字なし（App Store がアプリ名・アイコンを重ねる）。主役は安全域の中央に。
  { name: 'appstore-header-3840x1646', W: 3840, H: 1646, meAt: [1920, 823], safe: [1097, 493, 1646, 661], type: 'png' },
  {
    name: 'appstore-search-3840x2560',
    W: 3840,
    H: 2560,
    meAt: [2480, 1360],
    safe: [836, 765, 2168, 1030],
    copy: COPY(880, 820, 96, 44),
    type: 'jpeg',
  },
  // Play のフィーチャーグラフィックは 3072x1500 で描いて 1/3 に縮める（1024x500）。
  { name: 'feature-graphic', W: 3072, H: 1500, meAt: [2250, 750], copy: COPY(90, 380, 100, 44), type: 'png', scale: 1 / 3 },
];

async function renderArt(chromium) {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
  for (const sc of SCENES) {
    const variants = sc.safe ? [false, true] : [false];
    for (const guide of variants) {
      const scale = sc.scale ?? 1;
      const page = await browser.newPage({ viewport: { width: Math.round(sc.W * scale), height: Math.round(sc.H * scale) } });
      let html = sceneHtml({ ...sc, safe: guide ? sc.safe : null });
      if (scale !== 1) html = html.replace('<body>', `<body style="zoom:${scale}">`);
      await page.setContent(html, { waitUntil: 'networkidle', timeout: 120_000 });
      await page.evaluate(() => document.fonts.ready);
      const broken = await page.evaluate(() => [...document.images].filter((i) => !i.complete || i.naturalWidth === 0).length);
      if (broken > 0) throw new Error(`${sc.name}: 地図タイルなど ${broken} 枚が読めなかった（${TILE_BASE}）`);
      let file;
      if (sc.name === 'feature-graphic' && !guide) file = path.join(ROOT, 'store-assets', 'play', 'feature-graphic.png');
      else file = path.join(OUT, `${sc.name}${guide ? '-guide' : ''}.${guide ? 'png' : sc.type === 'jpeg' ? 'jpg' : 'png'}`);
      await page.screenshot({ path: file, type: guide ? 'png' : sc.type, ...(sc.type === 'jpeg' && !guide ? { quality: 90 } : {}) });
      await page.close();
      console.log(`wrote ${path.relative(ROOT, file)}`);
    }
  }
  await browser.close();
}

// --- 実機スクショの仕上げ（紺の地＋見出し＋実画面）---
const FRAME_SIZES = [
  { out: (n) => path.join(ROOT, 'store-assets', 'appstore', 'screenshots', `iphone-67-${n}.png`), W: 1290, H: 2796 },
  { out: (n) => path.join(ROOT, 'store-assets', 'appstore', 'screenshots', `iphone-65-${n}.png`), W: 1242, H: 2688 },
  { out: (n) => path.join(ROOT, 'store-assets', 'play', 'screenshots-curated', `${n}.png`), W: 1080, H: 1920 },
];

/** "…{強調}…\n…" → HTML。{ } は橙、\n は改行。 */
function captionHtml(s) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/\{([^}]*)\}/g, '<em>$1</em>')
    .replace(/\n/g, '<br>');
}

async function renderFrames(chromium) {
  const plan = JSON.parse(fs.readFileSync(path.join(ROOT, 'store-assets', 'screenshot-plan.json'), 'utf8'));
  const rawDir = path.join(ROOT, 'store-assets', 'appstore', 'raw');
  const raws = fs.existsSync(rawDir) ? fs.readdirSync(rawDir).filter((f) => /^\d+\.png$/.test(f)).sort((a, b) => parseInt(a) - parseInt(b)) : [];
  if (raws.length === 0) throw new Error(`実機スクショがありません: ${path.relative(ROOT, rawDir)}/<番号>.png`);
  const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
  for (const raw of raws) {
    const slot = parseInt(raw, 10);
    const cap = plan.framedCaptions?.[String(slot)];
    if (!cap) throw new Error(`screenshot-plan.json の framedCaptions に ${slot} がありません`);
    const src = `data:image/png;base64,${fs.readFileSync(path.join(rawDir, raw)).toString('base64')}`;
    for (const sz of FRAME_SIZES) {
      const k = sz.W / 1290; // 1290 幅を基準に文字と余白を縮める
      const headTop = Math.round(170 * k * (sz.H / sz.W / (2796 / 1290)));
      const page = await browser.newPage({ viewport: { width: sz.W, height: sz.H } });
      await page.setContent(
        `<!doctype html><html><head><link href="${FONT_CSS}" rel="stylesheet"><style>
*{margin:0;box-sizing:border-box}
body{width:${sz.W}px;height:${sz.H}px;background:${NAVY};font-family:'Noto Sans JP',sans-serif;overflow:hidden;position:relative}
.h{color:#fff;font-weight:900;font-size:${Math.round(104 * k)}px;line-height:1.25;text-align:center;padding:${headTop}px ${Math.round(60 * k)}px 0;word-break:auto-phrase}
.h em{font-style:normal;color:#FFB070}
.s{color:#D6E4F5;font-weight:700;font-size:${Math.round(50 * k)}px;text-align:center;margin-top:${Math.round(34 * k)}px;padding:0 ${Math.round(60 * k)}px}
.d{position:absolute;left:50%;transform:translateX(-50%);bottom:0;border-radius:${Math.round(64 * k)}px ${Math.round(64 * k)}px 0 0;overflow:hidden;border:${Math.round(14 * k)}px solid #0A1E33;border-bottom:0}
.d img{display:block;width:100%}
</style></head><body><div class="h">${captionHtml(cap.headline)}</div><div class="s">${captionHtml(cap.sub ?? '')}</div><div class="d" id="d"><img src="${src}"></div></body></html>`,
        { waitUntil: 'networkidle' },
      );
      await page.evaluate(() => document.fonts.ready);
      // 見出しの下から画面の下端までに実画面を収める（上端は見出しの下 + 余白）。
      await page.evaluate(
        ({ W, H, k }) => {
          const s = document.querySelector('.s').getBoundingClientRect();
          const top = s.bottom + 70 * k;
          const d = document.getElementById('d');
          const img = d.querySelector('img');
          const ratio = img.naturalHeight / img.naturalWidth;
          const width = Math.min(W * 0.82, (H - top) / ratio);
          d.style.width = `${width}px`;
          d.style.top = `${top}px`;
        },
        { W: sz.W, H: sz.H, k },
      );
      const file = sz.out(slot);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      await page.screenshot({ path: file, type: 'png' });
      await page.close();
      console.log(`wrote ${path.relative(ROOT, file)}`);
    }
  }
  await browser.close();
}

const mode = process.argv[2];
const chromium = await loadChromium();
if (mode === 'art') await renderArt(chromium);
else if (mode === 'frames') await renderFrames(chromium);
else {
  console.error('usage: render-store-art.mjs art | frames');
  process.exit(1);
}
