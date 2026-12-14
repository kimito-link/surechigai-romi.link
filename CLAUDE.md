# 君斗りんくのすれ違ひ通信 — AIアシスタント向けコア・ディレクティブ

このドキュメントは、AIアシスタントがこのプロジェクトで開発を行う際に遵守しなければならないコア・ディレクティブを定義します。

---

## プロジェクト概要

**君斗りんくのすれ違ひ通信**（GitHub リポジトリ: `surechigai-romi.link`）

DSのすれ違い通信を現代的に再現する位置情報マッチングアプリ。
Expo Router + tRPC + Drizzle (Railway PostgreSQL) + Clerk (X OAuth)。
本番ドメイン: https://surechigai.kimito.link

### 設計原則

> ⚠️ **方針転換済み（重要）**: 当初の V2-SURECHIGAI-DESIGN.md は「生座標を保存しない・48h削除・プライバシー最優先」だったが、
> コンセプトを「**移動の足あとを正確に残し、後でその思い出の場所をたどれる／推しの軌跡をファンが聖地巡礼できる**」へ転換した。
> よって現行方針は以下。古い設計書の記述よりこちらが優先。

1. **正確な座標を保存し、消さない** — `locations` に正確な `lat`/`lng`/`accuracyM` を保存（後で行ける精度）。48h削除は廃止＝永続保存。
   すれ違いマッチング用に H3 res8（約460m）+ 500mグリッドの丸め値（`latGrid`/`lngGrid`/`h3R8`）も併せて保持する。
   プライバシーの自衛は「移動専用アカウントの利用」をユーザーに委ねる方針（Xで名前を出してやる前提のため）。
2. **Vercel Functions に API を同居** — Railway のプロキシ中継は廃止（API側は月0円）。ただし DB は Railway PostgreSQL を採用（後述）
3. **タイムシフトマッチング** — 過去30日に同セルを通った人とマッチング（コールドスタート対策）
4. **DM禁止、X連携** — アプリ内通信は一方向スタンプのみ。交流はXに委譲
5. **tsc 必須** — `pnpm check` が 0 エラーで通ること

### 技術スタック

- フロント: Expo Router (React Native + Web)
- API: tRPC (server/routers/)
- DB: Drizzle ORM + Railway PostgreSQL（`DATABASE_URL` は Railway 外部URL `*.proxy.rlwy.net`）
- 認証: Clerk + X (Twitter) OAuth 2.0
- 地図: MapLibre + OpenFreeMap（フェーズ2）
- モデレーション: Groq llama-3.1-8b-instant（フェーズ2）

### MVP データスキーマ（後工程で追加）

| テーブル | 要点 |
|---------|------|
| `users` | Clerk連携（既存） |
| `locations` | userId, h3R8, latGrid, lngGrid, **lat, lng, accuracyM（正確な座標）**, municipality, prefecture, recordedAt — **永続保存（48h削除は廃止）** |
| `encounters` | userAId, userBId, tier 1-5, h3R7, areaName, prefecture, occurredAt, openedAt |
| `reactions` | encounterId, senderId, emoji |
| `visitedAreas` | userId, municipality, h3R7, firstVisitedAt |
| `blocks` / `reports` | 自動停止・通報 |
| `userSettings` | locationPausedUntil, homeMaskCell |

---

## ディレクティブ 0: このファイルの絶対遵守

このファイルは永続的な記憶領域であり、すべての行動の基礎となるルールブックです。
行動の前に必ずこのファイルのルールを確認してください。

---

## ディレクティブ 0.5: Clerk は kimito.link アプリを共有する（2026-08 統合）

**重要な訂正**: 以前は surechigai 独自の Clerk アプリ(`surechigai-nico.link`)を使っていたが、
真の fc2id（1ログインで全 `*.kimito.link` サービス）にするため、**kimito.link の Clerk アプリを
primary（王冠）として共有**し、surechigai はその **satellite** として動く方針に統合した。

- Vercel の `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` / `CLERK_SECRET_KEY` は **kimito.link アプリの
  本番鍵(pk_live_/sk_live_)**。surechigai 独自アプリの鍵ではない。
- satellite は `lib/clerk-provider-props.ts` が env(`EXPO_PUBLIC_CLERK_IS_SATELLITE` /
  `EXPO_PUBLIC_CLERK_DOMAIN` / `EXPO_PUBLIC_CLERK_SIGN_IN_URL`)を読んで自動有効化する。
- 手順・Dashboard 操作・ロールバックは **リポ直上 `../KIMITO-CLERK-UNIFICATION-PLAN.md`**。
- 鉄則: primary の `<SignIn/>` を書き換えない・自前 OAuth 化しない（`CLERK_X_LOGIN_PLAYBOOK.md` §1）。
- コードに `clerk.kimito.link` 文字列があっても「共有が稼働中」と即断しない。Clerk Dashboard の
  実アプリ構成で裏取りすること（過去にコードの文字列だけで共有と誤認した）。

---

## ディレクティブ 0.7: X 共有カード（OGP）の仕様 — ★変えてはいけない（2026-12-01 りんくさん）

X にシェアしたときのカードは、Web・iOS・Android すべてで次の形にする。デザインも経路も勝手に変えないこと。

1. **画像は `/api/og` が描く地図カード**: 地図全面＋記録地点のピン＋「〇〇にいるよ」の白ラベル＋左上のアプリ名バッジ＋下部コピー。
   **紺の背景に地名だけの文字カードは禁止**（2026-10-24 の 023b405 で入り、2026-11-14・12-01 と2度苦情）。
2. **場所は正確に出す**: 座標の丸め・縮尺の制限・地名を市区町村までに削る処理を入れない（番地を隠す指示は出ていない）。
3. **投稿前の X の下書きでカードが出ること**: `/s/<id>` の og:image はシェア時点で取得できる状態にしておく。
   - `ogp.createShareCard` が `/api/og` の地図を JPEG にして Blob に凍結する。チェックイン完了・マイページ表示で先回り（`hooks/use-prefetched-share-card.ts`、prefetch は地図を最後まで待つ）。
   - 凍結が間に合わなくても og:image は `/api/og` の地図URL（クライアントが X を開く前に温める）。静的画像や文字カードに落とさない。
   - 12-10 以前に紺（文字カード・夜景）で凍結された古いカードは、`/api/s/<id>?img=1` が取りに来たときに画素で見分け、作った時点の足あとで地図を描いて凍結し直す（`lib/ogp/heal-share-card.ts`）。受け皿の `og-default.png`・`public/og/prefectures/*.jpg` も `/api/og` の絵（`scripts/generate-prefecture-og.mts` で作り直せる）。
4. 回帰テスト: `__tests__/render-share-card-image.test.ts` / `__tests__/create-share-card.test.ts`。これを緩める変更は、りんくさんの明示の許可なしにしない。
5. 本番の計器: `scripts/measure-ogp.mjs`（症状＝正解と違う・結果が出ない・開けない を数える）。main の本番照合後に `.github/workflows/known-good.yml` が測り、全部測れて 0 件の版にだけ動かないタグ `known-good/<版>` を付ける（条件は `scripts/known-good.mjs`）。版ごとの数は台帳1か所（`scripts/improvement-history.mjs`、版上げの PR で `node scripts/record-improvement.mjs --ogp <JSON>`）。悪化を認めるときは説明(note)ではなく承認欄(accept)に理由を書く。時間は5回測った揺れ幅より小さい差では原因を言わない（注意止まり）。
   戻すときは `node scripts/follow-target.mjs --pin known-good/<版> --reason "<理由>"` を PR でマージ（`follow-target.json` を見て deploy-vercel.yml がそのタグを出す。普段はファイル無し＝main）。再開は `--resume`。原因のコミット探しは `.github/workflows/bisect.yml`（手動・試験で 0/1/125）。

---

## ディレクティブ 1: tsc エラー 0 の維持

すべてのコード変更後に `pnpm check` を実行し、エラー 0 を確認すること。

- 新しいルーターを追加する場合: `server/routers/index.ts` に登録する
- 新しいスキーマを追加する場合: `drizzle/schema/index.ts` にエクスポートする
- 削除したモジュールへの import が残らないよう注意する

---

## ディレクティブ 1.5: UI/UX変更時の DESIGN.md 遵守

UI、画面文言、レイアウト、配色、余白、モーション、地図表現を変更する前に、必ず `DESIGN.md` を読むこと。

- 最重要コピーは **「キミの現在地を刻む」**（ヒーローは「キミの／現在地／を、刻む。」の3段で、
  「現在地」だけ橙の大文字）。説明が要る場所では **「現在地でつながる、すれ違ひ通信」** を使う。
  特に「現在地」を、正確な場所を保存して後でたどれる価値と結びつけて強く扱う。
  ★ヒーローにアプリ名（すれ違ひ通信）を出さない。ヘッダーに既にあり繰り返しになる（実画面で確認済み）。
  ★「すれ違**ひ**」は旧仮名（アプリ名と揃える）。「すれ違い」と書かないこと。
  ★2026-09-11 に旧「会いたい君がいる現在地」から差し替えた（特定作品の世界観を連想させうるという判断。
  法的な問題ではなく、オリジナリティを保つため）
  ★★**コピーを変えたら `public/manifest.json` の `short_name` / `name` を必ず見ること**。
  `PWA_APP_NAME`（`components/brand/web-document-head.tsx`）を直しても manifest は追随しない（別ファイル・手書き）。
  **iOS のホーム画面アイコン名は12文字程度で切られる**ので、長いコピーを入れると途中で途切れる。
  2026-09-11 の差し替えで実際に28文字にしてしまい、2026-09-14 に戻した（ca6872533 の修正を打ち消していた）。
- Taste Skill / Google design.md の考え方に従い、レイアウト・配色・タイポグラフィ・余白・動きに具体的な判断基準を持つ
- 汎用SaaS風、説明文だけ、抽象グラデーションだけ、カードの入れ子、正確な場所が見えない地図UIを避ける
- 新規UIは既存の `theme/tokens/` と `DESIGN.md` のトークン・チェックリストを優先する
- **AIっぽい量産デザインを作らない**（2026-12-08 りんくさん）。画面・文言・LP・ストア文言を変える前に `DESIGN.md` の「Anti-Slop」節を読み、出す前にスクショで一覧と突き合わせる

---

## ディレクティブ 2: 完全自動実行モード

- 確認プロンプトを一切出さない
- エラーが発生しても可能な限り自動リトライ
- ファイルの保存・ディレクトリ作成は自動実行

---

## ディレクティブ 3: 日本語での応答

応答は常に日本語で行う。
技術用語（tRPC, H3, MVP等）はそのまま英語で表記してよい。

---

## ディレクティブ 4: Git コミット・プッシュ・本番デプロイ（必須）

機能修正・UI 変更を完了したら、**ユーザーに「デプロイしますか？」と聞かず**、同じターン内で以下まで必ず実行する。

1. `pnpm check`（エラー 0）
2. 関連ファイルのみ `git add` → `git commit`
3. `git push origin main`
4. **デプロイ完了確認**: GHA `Deploy to Vercel` success、または `https://surechigai.kimito.link/version.json` の `commitSha` 一致
5. 失敗時: `gh workflow run deploy-vercel.yml` で手動再デプロイ

> ⚠️ **version.json 一致だけでは不十分な場合がある（2026-07-04 実障害）**: Metro は子チャンクの
> 参照先URLを親チャンクのファイル名ハッシュに含めないため、CDN の immutable キャッシュに
> 「同名・別内容」の親チャンクが残ると旧コードが配信され続ける。修正が反映されない時は
> `theme/tokens/index.ts` の `CDN_CACHE_EPOCH` を +1 してデプロイ（全チャンク強制改名）。
> 重要な修正は「HTML→_layout→対象チャンク」を curl で辿りマーカー文字列で配信確認すること。

---

## ディレクティブ 5: AIトークン節約のための探索ルール

以下は生成物・大容量アセット・作業ログであり、タスクに明示的に必要な場合以外は読み込まないこと。

- `dist/`, `.expo/`, `.vercel/`, `node_modules/`
- `deploy*.log`, `dev-server.log`, `*.log`
- `public/lp/img/`, `public/lp/sounds/`
- `council/`

探索時はファイル全体を雑に読むのではなく、対象ファイルを絞ってから必要範囲だけ読むこと。

---

## 開発ロードマップ（現在地: 週1 初期）

- [x] テンプレート複製・不要ルーター/スキーマ削除（本タスク）
- [ ] Supabase 接続・locations/encounters スキーマ定義
- [ ] locations API + オンデマンドマッチング実装
- [ ] maplibre-gl 描画検証（技術リスクを先頭で潰す）
- [ ] 封筒UI・リアクション・図鑑・ブロック/通報
- [ ] OGPシェア（市区町村粒度）
- [ ] スイープ GitHub Actions workflow
- [ ] Web リリース（MVP完了）

---

## 注意事項

### 削除済みモジュール（使用禁止）

以下は君斗りんくのすれ違ひ通信で削除済み。インポートしないこと:

- features/home, features/mypage, features/events etc. → 削除済み
- server/routers/events, server/routers/participations etc. → 削除済み（**下記の注意を読むこと**）
- drizzle/schema/challenges, drizzle/schema/gamification etc. → 削除済み
- components/molecules/doin-animation, colorful-challenge-card etc. → 削除済み

> ⚠️ **「イベント機能が死んでいる」と誤読しないこと（2026-08-15 追記）**
> 上の一覧は**旧テンプレートのパス**が消えたという意味で、集まり（イベント）機能自体は
> **生きている**。実体は `modules/event/` に移設済み:
> - API: `modules/event/api/event.ts`（`eventRouter`）/ `modules/event/api/participation.ts`
> - スキーマ: `drizzle/schema/event.ts`（`events`）/ `event-participation.ts`（本番DBに実在）
> - 画面: `app/(tabs)/events.tsx` の1画面に集約（**イベント詳細ページは存在しない**）
> - カレンダーも生きている（`components/molecules/event-calendar.tsx`）
>
> **`lib/navigation/app-routes.ts` には実在しないルート定数が28件残っている**
> （`/event/[id]`, `/invite/[id]`, `/join/[code]`, `/settings` 等。旧テンプレートの名残）。
> ここの `navigate.toXxx` を新しく使うときは、**必ず `app/` 配下に実ファイルがあるか
> 確認してから**にすること。無いルートへ push すると not-found に落ちる
> （実際 `host-events-summary.tsx` が `toEventDetail` でこれを踏んでいた）。

### Vercel Functions について

vercel.json の /api/* rewrites は現在ローカルにフォールバック設定。
本番デプロイ時は Vercel Functions (api/ ディレクトリ) として実装する。

### Railway / データベースについて

旧テンプレートの Railway **プロキシ構成**（API中継）は廃止済み。新規 API は Vercel Functions に実装する。

ただし **DB は Railway PostgreSQL を採用**（有料プラン契約済み）。
当初は Supabase Free を想定していたが、Railway の Postgres に変更した。

- 接続は `.env.local` の `DATABASE_URL`（Railway の **外部URL** = `*.proxy.rlwy.net`。
  内部URL `*.railway.internal` はローカルからは繋がらない）。
- スキーマ反映は `pnpm db:push`。初期マイグレーションは `drizzle/migrations/` にコミット済み。
- このため設計原則の「月0円」は**DBについては当てはまらない**（Railway課金あり）。
  Vercel / GitHub Actions 側は無料枠を維持する。
