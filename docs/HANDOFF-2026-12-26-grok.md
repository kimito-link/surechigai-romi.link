# 引き継ぎ文書（2026-12-26 12:40 JST 時点）— すれ違ひ通信

この文書は、これまで Claude（Anthropic）が担当してきた開発・リリース運用を、別の AI（Grok）へ引き継ぐためのものです。
引き継ぎ先は Claude のプロジェクトメモ・スレッド・チャットを読めない前提で、この文書とリポジトリだけで続きができるように書いています。

- 書いた日時: 2026-12-26 12:40 JST（03:40 UTC）
- 依頼者: りんくさん（GitHub `kimito-link`、このアプリのオーナー）
- 状態は GitHub と本番で確かめた範囲で書き、確かめられなかったものは「未確認」としています。
- パスワード・鍵・トークンの値は書いていません。置き場所だけを書いています（§10）。
- 時刻は日本時間（JST）で書きます。りんくさんへ伝えるときも JST で（過去に UTC と取り違えて混乱しました）。

---

## 0. まず読むもの（順番どおりに）

1. この文書
2. リポジトリ直下の `CLAUDE.md`（AI 向けの決まりの正本。`AGENTS.md` は「CLAUDE.md を読め」だけ）
3. `DESIGN.md`（画面・文言を変える前に。特に「Anti-Slop」節）
4. 触る機能の近くのテスト（`__tests__/`）と、該当する PR の本文

`docs/HANDOFF-2026-08-*.md` と直下の `handoff.md` は 8〜10 月の古い記録です。今の状態はこの文書が新しいです。

---

## 1. アプリの概要

| 項目 | 内容 |
|---|---|
| 名前 | 君斗りんくのすれ違ひ通信（「すれ違**ひ**」は旧仮名。「すれ違い」と書かない） |
| コンセプト | 移動の足あとを正確に残し、後でその場所をたどれる。推しの軌跡をファンが聖地巡礼できる。DS のすれ違い通信の現代版 |
| 本番 Web | https://surechigai.kimito.link |
| iOS | https://apps.apple.com/jp/app/id6796909175 （App Store ID 6796909175） |
| Android | Google Play で公開中（パッケージ名は `app.config.ts` を参照） |
| リポジトリ | `kimito-link/surechigai-romi.link`（main は保護ブランチ。PR を作ってマージする） |
| 技術 | Expo Router（React Native＋Web, Expo SDK 54 / RN 0.81）、tRPC（`server/routers/`）、Drizzle ORM、Railway PostgreSQL、Clerk（X OAuth、kimito.link の Clerk を共有する satellite）、Vercel Functions（`api/`）、Vercel Blob、Cloudflare |
| 地図 | 本番の `/api/tile` 経由でタイルを取る（取得元は `lib/map/tile-source.ts`。端末が OSM を直接読むと「Access blocked」画像が返り、iOS 審査で却下された過去あり） |
| 見本の人 | ゆっくり3人＝りんく @yukkurilink・こん太 @yukkurikonta・たぬ姉 @yukkuritanunee（どれも本番に実在するアカウント） |

ネイティブには expo-updates が無いので、**アプリの画面の変更はストアに新しい版を出すまで届きません**。Web（`/`, `/u/`, `/s/`, `/e/`, `/lp/` など）はデプロイだけで全員に届きます。

---

## 2. りんくさんの決まり（プロジェクト指示・全文の要約。すべて守る）

### 2-1. アプリ共通：新しい版が出たら更新を促す（2026-12-22）
対象は iOS・Android・Chrome 拡張機能のすべて。
1. 新しい版を公開したら、古い版の人にアプリ内で更新を案内する。
2. 案内はストアで実際に入手できるようになってから。審査中の版では出さない。
3. 「何が良くなったか」を一言添え、ボタン1つで更新（iOS: App Store のページ／Android: Play のアプリ内更新、だめなら Play のページ／Chrome 拡張: 準備ができたら知らせて再読み込み）。
4. ふだんは「あとで」で閉じられ、同じ版の案内を何度も出さない。
5. 必須更新は、古い版が動かない・安全でないときだけ。
6. 版の確認に失敗しても、アプリはふつうに使える。
7. 仕組みが無いアプリは次の版に入れる。
8. リリース前に「古い版で出る・最新版で出ない」を確認する。
9. （12-26 補足）起動時のポップアップだけでは足りない。**ヘッダー右上のベル＋赤バッジ→「やること」に「すれ違ひ通信をバージョンアップしてください」を残す**（ココナラのヘッダーが見本）。

### 2-2. GitHub の push と検査の費用
- push や PR はしてよい。GitHub Actions の費用は抑える。
- 手元でテストを通してから、まとめて1回で push。細かい push をくり返さない。
- 検査が落ちたら原因を直してから回し直す。直さずに何度も回さない。

### 2-3. 人の表示（kimito.link シリーズ共通）
- 人を出すところは全部、**アイコン・アカウント名・@ID・フォロワー数をセット**で出す。
- 押すと、その人の **kimito.link のプロフィールページ**を開く。X へはそのページから。いきなり X へ飛ばさない。
- kimito.link の公開ページが無い人は、アプリ内のプロフィール（すれ違ひ通信では `/u/<shareSlug>`）。本人にだけ「kimito.link でページを作る」を見せる。本人の操作なしにページを作ったり公開したりしない。
- 取れていない数字は作らない。フォロワー数が無いときは「フォロワー未取得」。X をつないでいない人は「X 未連携」。
- ゲストや退会した人は押せない形にし、@ID や画像は出さない。

### 2-4. 見本（デモ）の人
- 存在しない人や架空の @ID を出さない。
- 見本はゆっくり3人（りんく・こん太・たぬ姉）。3人がそれぞれ使い、お互いに参加している様子を見せる。
- 見本には【デモ】と付け、本物の人数や順位に混ぜない。

### 2-5. ユーザー目線の点検（全アプリ共通）
- いつ: 新しい機能や画面を作ったとき、ストアに出す前、ユーザーから指摘が来たとき。
- やり方: 初めて使う人になりきって通しで使う。立場は3つ（SNS のリンクから来た初めての人／作る・投稿する中心の人／2回目以降に来た人）。スマホと PC の両方の幅、アプリがあるものはアプリでも。不具合だけでなく「面倒」「意味が分からない」「次に何をすればいいか分からない」も問題。
- 見る所: 押したら何かが起きる（できないなら理由を出す）／入力欄を減らす・前に入れたものは聞かない／済んだことは「済み」／読み込み中に「無効」「0件」「エラー」を一瞬も出さない／画像がぼやけない・文字が重ならない切れない／PC で横に間延びしない／押せるものは見て分かる／同じ言葉で違う数字を出さない／シェア前に文章とカード画像を確かめられ、シェア先でも画像が出る／人は4点セット＋kimito.link へ。
- 見つけたら: 困る度合いの大きい順に並べる。同じ問題をほかの画面でも探してまとめて直す。小さく迷わない直しはまとめて直し、使い方が変わるものはおすすめを付けて聞く。直したら本番の画面で実際に使って確かめ、確かめていないことは「未確認」と書く。確認のために、ほかの人に見える投稿や登録を勝手にしない。

---

## 3. 変えてはいけない仕様（CLAUDE.md とりんくさんの言葉から）

1. **X 共有カード（OGP）**（CLAUDE.md ディレクティブ 0.7。りんくさん「この仕様は変えないで」）
   - 画像は `/api/og` が描く地図カード: 地図全面＋ピン＋「〇〇にいるよ」の白ラベル＋左上アプリ名バッジ＋下部コピー。
   - **紺の背景に地名だけの文字カードは禁止**（2026-10-24 に別 AI が入れて、11-14・12-01 と苦情）。
   - 場所は正確に出す。座標の丸め・縮尺制限・地名を市区町村までに削る、は入れない。
   - **投稿前の X の下書きでカードが出ること**。`ogp.createShareCard` が地図を JPEG にして Blob に凍結、チェックイン完了・マイページで先回り（`hooks/use-prefetched-share-card.ts`）。凍結が間に合わなくても og:image は `/api/og` の地図 URL。
   - 回帰テスト `__tests__/render-share-card-image.test.ts` / `__tests__/create-share-card.test.ts` を緩めない。
   - 計器 `scripts/measure-ogp.mjs`、良い版のタグ `known-good/<版>-<sha7>`（`.github/workflows/known-good.yml`）、戻すときは `node scripts/follow-target.mjs --pin known-good/<版> --reason "…"` を PR でマージ。
2. **正確な座標を保存し、消さない**。プライバシーのために場所を伏せる・ぼかす・「自分だけ」を勧める案は採らない（りんくさん「あえて居場所を教えるものだということ忘れないで」「そのための X だし」）。安心は X のプロフィールと、アプリ内に DM が無いことで担保する。
3. **コピー**: 最重要は「キミの現在地を刻む」（ヒーローは「キミの／現在地／を、刻む。」、「現在地」だけ橙）。説明が要る場所は「現在地でつながる、すれ違ひ通信」。ヒーローにアプリ名を出さない。コピーを変えたら `public/manifest.json` の `short_name`/`name` も見る（iOS ホーム画面名は12文字程度で切れる）。
4. **AI っぽい量産デザインを作らない**（DESIGN.md「Anti-Slop」節）。本物の地図・足あと・キャラ・kimito.link の紺/橙を主役に。kimito.link 本体の見た目に寄せる。
5. **Clerk は kimito.link のアプリを共有**（satellite）。primary の `<SignIn/>` を書き換えない・自前 OAuth にしない・共有 Clerk の設定を変えない。
6. キャラは「〜も入れて」と言われたら**追加**。既存のキャラ・画像を勝手に差し替えたり消したりしない（ゆっくりりんく と 君斗りんく は別物）。
7. `pnpm check`（tsc）エラー 0 を保つ。

---

## 4. りんくさんの判断基準と進め方の好み

- 細かい判断は「**100年後も安心できる設計で CVR・LTV 最大化、CPA 最適化**」で AI が決めて進めてよい。
- 「ぱっと見て分からない機能は無いのと同じ」。見つけやすさまで含めて作る。
- お願いは**一度に1操作だけ、短く**。説明は結論から、やさしい日本語で。
- 大きめの施策は「並列で調べる → 役割分担した会議で推奨案 → 合意後に実装」。
- コスパ重視。利用枠を気にしている。大量の下書きは無料枠の LLM や会社 PC の AI に回し、判断・検品・実画面確認に集中する。
- とにかく X を見に行く人を増やしたい（「ひとこと」「場所メモ」は X 上に移す方針）。集客軸は「腹ペコの人（いますぐ必要な人）を連れてくる」。
- 課金（12-23 決定）: 今は売らない。主催者・推し向けの無料の「当日ページ」`/e/<番号>` をりんくさん自身で試し、2組が「次は払う」と言ったら1回3,000円くらいで売る。応援は FANBOX などへのリンクだけ（URL はりんくさんの返事待ち）。自動チェックインは有料にしない。今無料のものは永久無料。

### りんくさんの確認が要ること（勝手にやらない）
- **PR のマージ**（例外は、りんくさんが番号を指定して「緑なら AI がマージしてよい」と言ったものだけ。今その許可が生きている PR は無い）
- **ストアへの提出・再提出、Play 本番への公開**、Apple への返信
- **本番 DB の書き換え**（PC からの接続は、りんくさんの承認と都度の「許可」が要る）
- ほかの人に見える投稿・登録
- Secrets・パスワードの入力（AI は入力しない。りんくさんに入れてもらう）

---

## 5. 現在の状態（2026-12-26 12:40 JST、GitHub と本番で確認）

### 5-1. ストア
| | 状態 | 確かめ方 |
|---|---|---|
| iOS 1.0.5（build 579） | **12-26 07:10 JST に App Store で公開済み**（12-26 07:02 JST 審査通過） | 本番 `/api/app-latest` が `ios: 1.0.5` を返す（iTunes lookup） |
| Android 1.0.5（versionCode 610、run 51648450603、12-25 04:0x JST に Play 本番の審査へ） | Play の作品ページが 1.0.5 を返している＝公開されていると見られる。**Play の審査結果メールは未確認** | 本番 `/api/app-latest` が `android: 1.0.5` |
| 更新案内の文 | 「どの画面にも戻るボタンとメニューが付き、ログイン中の表示が正しくなりました」 | `release-notes/CURRENT-ja.txt` の最初の見出し |

- `package.json` の version は `1.0.5`。
- `ios-appstore-release.yml` と `asc-review-poll.yml` は**手動で無効**（disabled_manually）。普段はこのまま。
- 審査用デモログイン（審査員向けの ID＋パスワード）は ASC の審査情報に入っている。**今後の提出でも ASC に残すこと**。仕組みは PR #302（`CLERK_SECRET_KEY` から HMAC で作るデモ専用セッション、`loginMethod=review_demo` だけ通す）。中身は @yukkurikonta の足あと・すれ違いで埋めてあり、デモ閲覧者にだけ見える。

### 5-2. Web 本番
- 本番の `version.json` は `4497343`（PR #311）。**main は `d2998fc`（PR #314、12-26 12:32 JST マージ）で、Deploy to Vercel が実行中**だった。反映は `https://surechigai.kimito.link/version.json` の `commitSha` が `d2998fc…` になったかで確かめる（未確認）。
- 良い版のタグ: 最新は `known-good/1.0.5-4497343`。

### 5-3. 動いている作業
| PR | 内容 | 状態 |
|---|---|---|
| **#312**（branch `claude/project-thread-20qg00`） | さがす: @ID で検索できない人がいる（Clerk で入った人は openId が `clerk:…` で X の @ID と結び付かない）・県の図で新潟が白い（24h だけ塗っていた）を直す。`zukan.visitedPrefectures` 追加、「これまでに誰か来た」を薄青、「いま記録中」を橙 | りんくさんの確認待ち（マージ前）。本番確認 Issue #313 |
| **#314** | Web のタブ外画面もアプリと同じ共通ヘッダー（AppHeader compact・戻る・画面名）・下のメニューにそろえる | **12-26 マージ済み**（d2998fc）、デプロイ中 |
| #311 | ヘッダー右上のベル＋「やること」に「すれ違ひ通信をバージョンアップしてください」 | 12-26 マージ済み。**アプリに出るのは次のストア版（1.0.6）から**。Web では出ない作り（`header-update-todo.web.tsx` が null） |

### 5-4. 次の版（1.0.6）に入れる予定の小さな直し（1.0.5 の確認で見つかったもの・未着手）
1. 審査用デモの ID 欄が日本語キーボードで、かなになる（`autoCapitalize`/`keyboardType` 等で英字入力に）
2. ログアウトの文が X 前提になっている
3. フォロワー数が「—」と出る所がある（決まりでは「フォロワー未取得」）
4. 「Sign in」がナビバーにかかる

ほかに次の版で届くもの: #311（更新ベル）、#305（地図タイルの読み直し）、#308/#310（X 未連携の表示）、#314 のうちアプリ側に関わる部分、#312（マージされれば）。

### 5-5. 開いている PR（ほかに）
| PR | 内容・扱い |
|---|---|
| #244 | Expo 58 化＋iOS 27 SDK で起動直後に落ちない対応。**Xcode 27 化はこの PR と同時に**（§9-1）。iPhone 実機確認 Issue #243 が残り |
| #280 / #278 | Web とアプリの行き来（AASA/assetlinks・ページごとのバナー）、ストアのリンクに出所の印。Issue #279 / #277 |
| #276 | Web とアプリのログイン判定を部品1つにまとめる。Issue #275 |
| #259 / #257 / #255 / #253 / #251 | 統合 PR #266（12-24 マージ）や #270 系に取り込み済みの元 PR。**閉じずに残してある**（りんくさんの方針）。上書き・再利用しない |
| #222（下書き） | RevenueCat のアプリ内課金。販売しない方針なので**出さない** |
| #162（下書き） | 「マージしない」と明記された残りブランチ |
| #121 / #120 / #99 | 12-05 から止まっている古い PR。マージ前にりんくさんに要否を聞く |
| #286 / #137 / #136 / #135 / #134 / #19 / #9 | dependabot。**nativewind と react-native-css-interop は同時に同じ版にしか上げない**（§9-2）。一括更新の後はネイティブ画面をシミュレータで見てから |

### 5-6. 開いている Issue（実機確認待ちが中心）
- `verify-pending` ラベル: #313（#312 の本番確認）、#307、#306、#301（1.0.5 のログイン後画面・デモログイン・位置の許可・iOS）、#300、#297、#269、#267、#265、#258、#256、#254、#243
- ラベルなしの確認待ち: #262、#252、#249（お知らせの許可を断った人を本体の設定へ案内）、#248（古い版への更新ダイアログ）、#240、#225（Xcode 更新、期限 2027-04）、#223、#221、#205、#204、#200、#191
- 機能: #289（Web のログイン後の戻り先が `/` 固定）、#39（迷子支援）
- 注意: no-regression の R3b ルールで、7日を超えて開いたままの未確認 Issue があると、「未確認:」行のある新しい PR が赤になる（§8-2）。

---

## 6. 次にやること（おすすめの順）

1. **#314 の本番反映を確かめる**（version.json の commitSha、Web のタブ外画面のヘッダー・下メニュー）。
2. **#312 はりんくさんの「マージしてよい」を待つ**。マージ後に Issue #313 の本番確認（「ruseak」検索が当たる・新潟が薄青）。
3. **Android 1.0.5 の Play 審査結果**を確かめる（Play Console。`play-review-poll.yml` は手動で回してよいが、審査中と承認後を区別できない）。
4. **1.0.6 の準備**: §5-4 の4つを直す → ユーザー目線の点検（§2-5）→ 版上げ PR（`scripts/release-bump.mjs`、`release-notes/CURRENT-ja.txt`、審査メモ `store-assets/appstore/review-notes-en.txt`、OGP の台帳 `node scripts/record-improvement.mjs --ogp <JSON>`）→ **提出はりんくさんの承認後**。
5. 1.0.6 を出す前に、**1.0.4/1.0.5 の端末で起動時の更新案内とベルが出るか**を確かめる（Issue #248。1.0.4 の端末で出るかは未確認）。
6. 期限もの: Xcode 27（2027-04 から必須、Expo 57+ が前提、PR #244）。Google Play 位置情報の権限申告（期限 2027-01-27、12-04 に Play Console で審査へ送信済み。結果は未確認）。
7. 未決のまま残っているもの: ストアのスクショ・カスタムヘッダの差し替え（ASC のアセットライブラリにヘッダは上げ済み・未承認。検索結果画像はりんくさんの手動アップロード待ち）、未ログイン画面のログインボタンを Apple＋X の黒ボタン2つにする案、FANBOX の URL、X・LINE 集客の第2弾、忘れ物の「助けてもらった」お礼、自動チェックイン案。

---

## 7. 主な機能と実装の場所（最近のものほど上）

| 機能 | 場所・PR |
|---|---|
| 更新案内（起動時の Alert＋ヘッダーのベル） | `/api/app-latest`（iTunes lookup と Play 作品ページ、分ごとのクエリ値＋`s-maxage=300`、一度知った新しい版は下げない）、`lib/notifications/native-store-update.ts`、Android は `modules/play-in-app-update`、必須更新は `shared/store-update.ts` の `MINIMUM_SUPPORTED_VERSION`（普段 null）。PR #247/#311 |
| 共通ヘッダー・下メニュー | `ScreenContainer`（タブ外は `nativeTitle` を渡す、外すのは `nativeChrome={false}`）、AppHeader、`WebFixedTabBar`。PR #259→#268/#270/#314 |
| 人の表示 | `components/molecules/person-identity.tsx`、`lib/x/person-link.ts`（`personTarget`）、`server/kimito-public-page.ts`。画面移動は `navigate.toPublicTrail`（`router.push` 直書きは lint で禁止）。PR #281/#296/#308/#310 |
| 集まりの当日ページ | `/e/<番号>`（PR #283）、`modules/event/`。C109 は events.id 13（https://surechigai.kimito.link/e/13）。取り消しは `scripts/create-event.mjs delete --id 13` |
| チェックイン | 全画面のヘッダーに固定（PR #295、右下の浮きボタンはやめた） |
| 初めての人の参加シェア | `components/post/first-checkin-share-card.tsx`、本文 `JOIN_SHARE_TEXT`（`lib/share.ts`）。PR #257 |
| 忘れ物さがし | `/lost`、「ここで落としました」X 下書き（#すれ違ひ忘れ物）。PR #253 |
| 雪道の渋滞シェア | チェックイン後に1タップ、#すれ違ひ渋滞、地図に直近3時間。本番 DB に `road_reports`。PR #239 |
| さがす（人さがし） | `zukan.searchCreators`（public）。PR #202、#312 |
| X 共有カード | §3-1。`lib/ogp/heal-share-card.ts`、`lib/ogp/verify-share-location.ts`（なりすまし対策） |
| 近くの乗りもの・トイレ | 別アプリ nearby-ride-map と連携、中継 `api/nearby-ride.ts` |
| 川のライブカメラ | 国交省 河川カメラ。画像は日本の外から 403 になるので、失敗時は案内に切り替え |
| LP | 世界観版 `/lp/` と説明版 `/lp/simple/`。配る URL は説明版（`?from=x|line|qr|ads|story`） |

---

## 8. 運用手順

### 8-1. 変更の流れ
1. 作業ブランチを切る（main は保護。直接 push 不可）。
2. `pnpm check`（tsc 0）、関係するテスト（vitest）を手元で通す。
3. まとめて1回 push → PR 作成 → 検査が緑か確認。
4. **りんくさんの承認でマージ**（API で squash マージできる）。
5. デプロイ確認: GHA「Deploy to Vercel」と「deploy-verify」が緑、または `https://surechigai.kimito.link/version.json` の `commitSha` がマージ後の SHA。反映されないときは `theme/tokens/index.ts` の `CDN_CACHE_EPOCH` を +1（CLAUDE.md ディレクティブ 4）。
6. 画面の変更は本番の画面で実際に見て確かめる。確かめていないことは「未確認」と書き、`verify-pending` ラベルの Issue を作る。

CLAUDE.md には「main へ直接 push」とあるが、今は main が保護されているので PR 経由が正しい。

### 8-2. PR 本文に要る行（CI の no-regression / Gate1 が読む）
- `実地: <どこで何をした> → <見えた結果>`（変えたファイル名入り。Playwright などで実際に見たこと）
- `未確認: <理由（実機が無い等）> ＋ verify-pending Issue 番号`（Web 画面だけの変更は「未確認」にできない）
- 画面を変えたら `分かりやすさ: 「実際の画面の文言」`
- テストや大きなファイルを消したら `消してよい: <名前やパス>（理由: …）`（describe 名と it 名の両方）
- 危険な場所（`.github/workflows`, `vercel.json`, `drizzle`, `server/_core/auth` など、`scripts/diff-check.config.json` の dangerFiles）を変えたら `危険な場所を変える: <パス>（理由）`
- 追加行に禁止語（`scripts/diff-check.config.json` の forbiddenWords）を入れない。コメント内でも赤になる
- 別 AI レビューの記録（`check-cross-review`）: PR 本文に「別AIレビュー:」行。会社 PC の `web-ios-android` リポの `docs/ai-workflows/tools/cross_review.py` で作る（grok が動く。codex はクレジット切れ、neon は 12-29 頃まで枠切れ）
- R3b: 「未確認:」行がある PR は、7日を超えて開いた未確認 Issue があると赤。12-20 にはりんくさんが赤のまま管理者マージを承認したことがある（毎回確認が要る）

### 8-3. iOS の提出（りんくさんの承認後）
1. 版上げ PR をマージ（`scripts/release-bump.mjs`、リリースノート、審査メモ）。
2. `ios-appstore-release.yml` を有効化（`gh api -X PUT repos/kimito-link/surechigai-romi.link/actions/workflows/ios-appstore-release.yml/enable`）→ workflow_dispatch（再提出なら `force_resubmit=true`。TestFlight だけなら `false`）→ **終わったら無効に戻す**（`…/disable`）。有効中は特定 paths への main push で自動提出が走る。
3. 提出後に `asc-review-attachment.yml` を回して審査メモを入れ直す（提出スクリプトが汎用文で上書きするため。`video_branch` は空）。審査メモは 4,000 文字以内（テストあり）。
4. 409 `ASSET_IN_POST_PROCESSING` なら `keep_screenshots=true` で再実行。
5. **`asc-review-poll.yml` は無断で回さない**（却下時に自動で再提出しうる）。iOS の審査状態は ASC の画面かメールで見る。
6. Xcode は 26.x 固定（`xcode-27` ランナーで作ると Expo 54 は起動直後に落ちる。提出ワークフローに SDK 27 以上なら止めるガードあり）。

### 8-4. Android の提出（りんくさんの承認後）
- `android-play-release.yml` を workflow_dispatch。versionCode は run_number で自動採番。リリースノートは iOS と共通の `release-notes/CURRENT-ja.txt`（`.manual` で手書き保持）。
- R8 の注意: 1.0.4（609）は R8 が `expo.modules.kotlin.records.Field` を改名して起動画面で止まった。keep 規則（`@interface …Field/Required`）を外さない。`android-r8-probe` では落ちないので見えない。
- 会社 PC に Android 実機（moto g64y）と Appium 3.2 がある（iOS 実機確認はりんくさん頼み）。

### 8-5. 本番 DB
- Railway の本番 DB（プロジェクト名 cooperative-quietude）。りんくさんの PC は railway CLI ログイン済みで `railway run` で接続できる。Railway MCP は変数値が伏せられ SQL も流せない。
- スキーマは `drizzle/`（反映は `pnpm db:push` か `drizzle/migrations/` の SQL）。新しい表を足すときは本番に適用するまで壊れずに空になる作りにする。
- 本番 DB の書き換えはりんくさんの承認が要る。

### 8-6. 画面をクラウドで見る方法
- `EXPO_PUBLIC_API_BASE_URL=https://surechigai.kimito.link` と偽の `pk_test` 鍵で `npx expo start --web --clear`、Playwright で本番 `/api/**` を `route.fetch` して CORS ヘッダーを付ける。初回に nativewind の web.css SHA-1 エラーが出たら `--clear` で立て直す。
- iOS の未ログイン画面は `ios-ipad-screens.yml`（シミュレータ）で撮れる。ログイン後の画面とアプリの実機はクラウドから見られない。

---

## 9. 地雷と過去の事故（同じことを踏まない）

1. **Xcode 27**: PR #127 をマージして build 570 が起動時クラッシュで却下（12-06）。Xcode 27 化は Expo 57+（PR #244）と同じ変更でやる。期限 2027-04。
2. **nativewind 二重読み込み**: 依存の一括更新で react-native-css-interop が2つ入り、iOS でマイページ真っ白・ボタン白文字（12-10）。nativewind は 4.2.1 固定、テスト `__tests__/nativewind-single-css-interop.test.ts`。
3. **地図タイル**: 端末が OSM を直接読むと「Access blocked」。`/api/tile` 経由を崩さない（iOS 却下 12-09）。
4. **審査用デモログイン**: kimito.link の Clerk 本番はメール/ユーザー名/電話が無効で、Clerk の ticket ログインは使えない。PR #302 のデモ専用セッションを使う。共有 Clerk の設定は変えない。
5. **Clerk の @ID**: Clerk で入った人は `users.openId` が `clerk:…` で、`twitter_user_cache` と結び付かない（#312 で対処中）。
6. **iTunes lookup の遅れ**: 公開後1時間以上古い版を返すことがある。
7. **OGP**: Vercel では「レスポンスを返した後の await」が止められる → `@vercel/functions` の `waitUntil` を使う。X は投稿時に `?img=1` を取りに来る。
8. **lib/navigation/app-routes.ts** には実在しないルート定数が多数残っている。`navigate.toXxx` を使う前に `app/` に実ファイルがあるか確かめる。
9. イベント機能は生きている（`modules/event/`）。「削除済み」の一覧は旧テンプレートのパスのこと。
10. 古い試験の集まり（6〜7月、終了時刻なし）が本番 DB に残っている。自動ライブは「終了時刻ありのものだけ」（PR #290）。
11. クラウドの Claude からは GitHub のリリース作成・ブランチ削除ができなかった。
12. 作業ツリーに CRLF だけの差分が出ることがある（クローン由来）。コミットに混ぜない。

---

## 10. 認証情報の置き場所（値は書かない）

| もの | 置き場所 |
|---|---|
| Clerk の本番鍵（kimito.link アプリの pk_live/sk_live）、DATABASE_URL、Blob、地図タイル鍵など | Vercel のプロジェクト環境変数（Vercel MCP からはこのチームのプロジェクトが見えない。Dashboard で） |
| App Store Connect API 鍵、Play のサービスアカウント、署名関係 | GitHub Actions の Secrets |
| ローカル開発の DATABASE_URL（Railway 外部 URL） | りんくさんの PC の `.env.local` |
| 本番 DB | Railway（りんくさんの PC の railway CLI） |
| 審査用デモの ID とパスワード | App Store Connect の「App Review に関する情報」（Play 側もデモ情報欄） |
| Cloudflare（X の取得ログを見る GraphQL など） | りんくさんのアカウント。Claude には Cloudflare のコネクタがあった |

---

## 11. 外部とのつながり

- **kimito.link**（別リポ `kimitolink-linktree`）: プロフィールページの本体。公開ページの有無は共有 Clerk で `users.getUserList({username:[name]})` と `publicMetadata.publicPageSettings.visibility`。
- **web-ios-android**（別リポ）: 全アプリ共通の決まり・テンプレート・別 AI レビューの道具。
- **kimito-hub 同期**: 本家 kimito.link の共通部品を同期する PR が自動で来る（#303/#309）。
- **nearby-ride-map**: 近くの乗りもの・トイレの別アプリ。
- 更新案内の形は、ほかの10プロジェクトにも伝えてあり、それぞれのプロジェクトで進行中（状況はこのリポからは見えない）。

---

## 12. 参照先

- 決まり: `CLAUDE.md`、`DESIGN.md`、`docs/RELEASE-LOGIN-CHECK.md`（リリース前のログイン確認）
- 共有カード: `lib/ogp/`、`scripts/measure-ogp.mjs`、`scripts/known-good.mjs`、`scripts/improvement-history.mjs`
- リリース: `scripts/release-bump.mjs`、`scripts/appstore-submit.mjs`、`release-notes/`、`store-assets/`
- CI: `.github/workflows/`（no-regression, gate1-diff-check, deploy-vercel, deploy-verify, known-good, ios-appstore-release, android-play-release, asc-review-attachment, play-review-poll, ios-ipad-screens, ios-crash-probe, bisect, rollback-rehearsal）
- 直近のコミット: `git log origin/main --oneline -30`
