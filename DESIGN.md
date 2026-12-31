---
identity:
  name: "surechigai-romi"
  productName: "君斗りんくのすれ違ひ通信"
  oneLine: "現在地でつながる、すれ違ひ通信"
  category: "location-based encounter memory app"
  audience:
    - "Xで自分の移動や推し活を共有したいユーザー"
    - "後から思い出の場所をたどりたいユーザー"
    - "推しの軌跡を聖地巡礼したいファン"
  mood:
    - "kimito light"
    - "precise location"
    - "nostalgic streetpass"
    - "X-native"
    - "fan pilgrimage"

designDials:
  designVariance: 7
  motionIntensity: 6
  visualDensity: 7
  emotionalSignal: 9
  operationalClarity: 8

brandCopy:
  primary: "現在地でつながる、すれ違ひ通信"
  supporting:
    - "すれちがいの足あとを、正確な場所として残す"
    - "あとで行ける精度で、思い出と軌跡をたどる"
    - "交流はXへ。アプリ内は一方向の合図に留める"
  avoid:
    - "近くの友達を探す"
    - "匿名で安全にマッチング"
    - "ぼかした位置だけを保存"

colorTokens:
  background: "#F0F4F8"
  surface: "#FFFFFF"
  surfaceEmphasis: "#E2EDF7"
  border: "#E2E8F0"
  text: "#0F172A"
  textSecondary: "#334155"
  textMuted: "#475569"
  primary: "#00427B"
  accent: "#DD6500"

typography:
  family: "system sans; monospace only for coordinates, h3 cells, debug-like data"
  letterSpacing: 0
  minBodySize: 12
  scale:
    meta: 12
    body: 14
    title: 16
    lg: 18
    section: 20
    screen: 24
    hero: 30
    maxHero: 36

layout:
  spacingBase: 8
  spacingScale: [4, 8, 12, 16, 24, 32, 48, 64]
  touchTargetMin: 44
  touchTargetMinSpacing: 8
  cardRadiusMax: 8
  circularControlsAllowed: true
  nestedCards: false
  decorativeFloatingCards: false
  firstScreen: "usable app surface, not a marketing landing page"
  contentMaxWidth:
    narrow: 720
    standard: 980
  breakpoints:
    sm: 640
    md: 768
    lg: 1024
    xl: 1280
    2xl: 1536

motion:
  motifs:
    - "radar pulse"
    - "scan line"
    - "signal glow"
    - "map pin focus"
  rules:
    - "Motion must clarify signal, location, or state."
    - "Respect reduced motion settings where the component already supports it."
    - "Do not add decorative blobs, orbs, or heavy gradient backgrounds."

verification:
  required:
    - "pnpm check"
  recommended:
    - "pnpm lint"
    - "pnpm test"
  visual:
    - "Check mobile and desktop widths for clipped text or overlapping UI."
    - "For map/location UI, verify the precise point, accuracy cue, and surrounding place context are visible."
---

# DESIGN.md

このファイルは、君斗りんくのすれ違ひ通信のUI/UXを実装するAIエージェント向けのデザイン契約です。  
UI、画面文言、レイアウト、配色、余白、モーション、地図表現を変更する前に必ず読みます。

## Core Identity

君斗りんくのすれ違ひ通信は、DSのすれ違い通信の懐かしさを、現代の位置情報とX前提の共有文化に合わせて再設計したアプリです。  
最重要メッセージは **「現在地でつながる、すれ違ひ通信」** です。このコピーは単なる見出しではなく、プロダクトの情緒と機能の中心です。

このアプリの価値は「誰かと近くで会えるかも」だけではありません。正確な場所を足あととして残し、後からその場所をたどれること、推しの軌跡をファンが聖地巡礼できることが重要です。地図、チェックイン、図鑑、レーダーのUIは、この価値が一目で伝わるように設計してください。

Web配信の正式対象は Chrome/Edge/Firefox 100+、Safari/iOS 15.4+ の現行ブラウザです。2021年以前から更新されていないブラウザはサポート対象外とします。

## Visual Taste

kimito.link 親ブランドに合わせ、**淡いクール白（#F0F4F8）** をページ地、**薄青（#E2EDF7）** をヘッダー・強調カード、**ネイビー（#00427B）** と **オレンジ（#DD6500）** をアクセントに使います。  
左上は kimito.link 本体・Kimito Link Voice と同じ筆記体の「Kimito Link」ロゴ（`assets/images/logos/kimitolink-logo-mark.webp`）＋「すれ違ひ通信」。姉妹サービスの一部に見えることを優先します（2026-11-13）。  
アプリ全体はライト UI 単一テーマです（旧 midnight ダークは廃止）。地図ヒーロー上のオーバーレイだけ、読みやすさのため白文字を許容します。

避けるべき方向:

- 黒一色のオンボード/モーダル（ライト shell と混在させない）
- 汎用SaaSのような白いカード中心の画面
- ベージュ、淡色グラデーション、抽象的な装飾だけで雰囲気を作る画面
- 機能説明テキストだけが目立つチュートリアル風の画面
- 角丸カードを何重にも重ねた、どこを押すべきかわからない画面
- 位置情報アプリなのに、地図や座標や周辺文脈が見えない画面

## Copy Hierarchy

`現在地でつながる、すれ違ひ通信` は、最初に目に入る感情の核として扱います。  
UI上では「現在地」を特に強調してよいです。これは、正確な場所を保存して後でたどれるという現行方針と直結します。

文言は短く、少し詩的で、でも操作判断は迷わせないこと。  
ボタンやエラーは実用的に書き、見出しや状態表示で情緒を出します。

良い方向:

- `現在地を記録する`
- `この場所に足あとを残す`
- `すれちがいを確認`
- `Xで続きを見る`
- `正確な場所を保存します`

避ける方向:

- `マッチングを開始`
- `友達を検索`
- `匿名で安全`
- `位置情報は保存されません`

## Layout Rules

最初の画面は、説明ページではなく使える画面にします。  
レーダー、チェックイン、地図、図鑑など、ユーザーが今すぐ状態を読めるUIを優先します。

カードは反復項目、モーダル、入力フォーム、明確に区切る必要がある道具に限定します。ページ全体をカード化したり、カードの中にさらにカードを重ねたりしないでください。標準カードの角丸は原則8px以下です。アイコンボタンやピンなど、形自体に意味がある要素だけ円形を使ってよいです。

モバイルでは、文字がボタンやカードからはみ出さないことを最優先します。長い文言は改行し、必要なら文言自体を短くします。フォントサイズをviewport幅で乱暴に拡大縮小してはいけません。

## Design System Contract

主軸はこのファイルと `theme/tokens/` です。新しい並行デザインシステムは作りません。  
プラットフォームの作法は Apple Human Interface Guidelines を優先します（iOS / Android / Web のアプリ）。  
Material Design 3、Fluent 2、IBM Carbon、Atlassian Design System、Ant Design からは、既存規則と矛盾しない具体ルールだけを借ります。

判断に迷ったら、見た目の形容詞ではなく、この節とトークンの数値で決めます。

### Tokens

色・余白・文字・角丸・タッチ・ブレークポイントは `theme/tokens/` の名前付き値を使います。  
画面ごとに別のスケールを足しません。`ux-design-guidelines.md` と食い違うときは、このファイルとトークンを優先します。

### Spacing Scale

基準は `spacingBase: 8`（`theme/tokens/layout.ts` の `spacing.sm`）。  
使う値は既存スケールだけです。

| token | px | 使いどころ |
| --- | --- | --- |
| `xs` | 4 | 既存の半段階。アイコンと文字の隙間など、密度が要る所 |
| `sm` | 8 | 基準。近い要素の gap、タッチ同士の最小間隔 |
| `md` | 12 | 既存の半段階。枠のある操作の内側など |
| `lg` | 16 | 画面左右の余白、カード内の標準 padding |
| `xl` | 24 | 節と節の間 |
| `2xl` | 32 | 大きな区切り |
| `3xl` | 48 | 画面の上下の大きな余白 |
| `4xl` | 64 | 特に広い区切り |

4px を新しい基準にはしません。`xs` と `md` は既存の半段階として残します。  
6 / 10 / 14 / 20 のようなスケール外の余白は、その画面を触るときに近いトークンへ寄せます。  
Material 3 の padding / gap / margin の分け方だけ借ります。部品の内側は padding、並びの間は gap、親の外へ足すときだけ margin を使います。

### Typography Scale

文字サイズは `theme/tokens/typography.ts` と `layout.ts` の既存段だけを使います。

| 役割 | px | token |
| --- | --- | --- |
| meta / 補助 | 12 | `typographyScale.meta` / `fontSize.xs` |
| body / 本文 | 14 | `typographyScale.body` / `fontSize.sm` |
| title / 見出し | 16 | `typographyScale.title` / `fontSize.base` |
| 強調 | 18 | `typographyScale.lg` / `fontSize.lg` |
| section | 20 | `typographyScale.section` / `fontSize.xl` |
| 画面見出し | 24 | `typographyScale.screen` / `fontSize.2xl` |
| hero | 30 | `typographyScale.hero` / `fontSize.3xl` |
| maxHero | 36 | `typographyScale.maxHero` / `fontSize.4xl` |

行の高さは `lineHeight.tight`（1.2）/ `normal`（1.5）/ `relaxed`（1.75）。  
ウェイトは Regular 400 / Medium 500 / Semibold 600 / Bold 700。細いウェイトは使いません。  
補助テキストの下限は 12px。タブラベル 11px だけ例外です。幅 480px 未満で「マイページ」が切れるときは、既存どおり 10px / 9px まで下げて文字を切りません。  
本文の既定は 14px のままです。Apple の 17pt 本文や Material の 15 段スケールには乗り換えません。

### Visual Hierarchy

大事な情報ほど大きく、上または leading 側に置きます。階層はサイズ、ウェイト、位置で付け、色だけに頼りません。  
1画面の主操作は1つにします。見出し、本文、補助の3段が読めれば足ります。

### Grid And Responsive

ブレークポイントは `theme/tokens/layout.ts` の `breakpoints` だけを使います。  
本文の最大幅は `contentMaxWidth.narrow`（720）と `standard`（980）。  
スマホは1列、広い幅では既存の地図＋リスト分割を使います。12列や 24 分割の新しいグリッドは入れません。  
セーフエリア（時計、ホームインジケータ、システムナビ）を避けます。文字サイズを画面幅で比例拡大しません。

### Touch And Contrast

押せる領域の最小は 44×44（Apple HIG、既存 `touchTarget.minSize`）。見た目が小さくても、当たり判定は 44 を確保します。  
隣り合うタッチの間隔は最小 8（既存 `touchTarget.minSpacing`）。  
Material の 48dp には上げません。既存の 44 を守ります。  
本文と小さい文字のコントラストは 4.5:1 以上。小さい警告文は `color.warning`（面・アイコン用）ではなく `color.warningText` を使います。小さい橙文字は `accentOrangeText`。

### 画面を出したあとの不整合レビュー

その画面について、次を見ます。

- 余白が上のスケール以外になっていないか
- 文字サイズが上の段以外、または 12px 未満になっていないか（タブの例外を除く）
- 押せる領域が 44 未満になっていないか
- 小さい文字のコントラストが 4.5:1 を割っていないか
- 紺 `#00427B`、橙 `#DD6500`、kimito の明るい地が保たれているか
- 場所がぼかされたり、座標が丸められていないか

## Map And Location UI

正確な場所が価値の中心です。地図UIでは、可能な限り以下を見せます。

- 最新地点のピン
- 精度を示す円やラベル
- 周辺の道路、建物、ランドマーク
- 記録時刻
- 市区町村や都道府県

すれ違いマッチング用のH3や500mグリッドは内部処理として重要ですが、ユーザーに見せる主役は「あとで行ける具体的な場所」です。ぼかしすぎたり、抽象的なエリア名だけで終わらせたりしないでください。

## Screen Guidance

### Radar / Home

感情の入口です。`現在地でつながる、すれ違ひ通信` を強く扱い、レーダー、電波、信号、現在地の存在感を出します。  
ただし、説明過多にせず、今ログインしているか、記録できるか、次に押すべき操作は明確にします。

### Check-in

実用画面です。正確な位置を保存すること、保存後に何が起きるかを明確にします。  
ボタンは迷わせず、成功時は地図や軌跡の確認へ自然につながるようにします。

### Map

Appleの「探す」のように、場所が正確にわかることを優先します。  
ピン、精度円、周辺文脈、足あとリストを同時に理解できる密度にします。

### Zukan

コレクション画面です。達成感は出してよいですが、装飾よりも「どこを通ったか」「誰とすれ違ったか」が読み取れることを優先します。

### My Page / Settings

操作と設定の画面です。静かで高密度にし、過度な演出を避けます。アカウント、X連携、位置情報停止、ブロック/通報などの境界は誤操作しにくくします。

## Components

既存の `theme/tokens/` を優先して使います。`#RRGGBB` の直書きは原則 `theme/tokens/palette.ts` に集約してください。  
スペーシング、フォントサイズ、角丸、タッチターゲットは `theme/tokens/layout.ts` に従います。

アイコンが意味を伝えられる場合は、テキストだけの角丸ボタンにしないでください。React Native / Expo の既存アイコンセットや既存コンポーネントを優先し、新しいアイコン体系を勝手に増やさないでください。

## Motion

モーションは「信号を受信している」「現在地を測位している」「足あとが残った」ことを伝えるために使います。  
レーダーパルス、スキャンライン、ピンのフォーカス、軽いグローは許容します。画面全体を重くする装飾アニメーションは避けます。

## Contrast Contract（WCAG 2.1 AA）

- **本文（14px+）**: 背景とのコントラスト比 **4.5:1 以上** — `textPrimary` / `textSecondary` / `textMuted` on `kimitoBg` / `white` / `kimitoBlueSoft`
- **CTA**: 背景 `kimitoBlue` + 文字 `textOnAccent`（白）。X のログインボタンも本体 kimito.link と同じ紺（2026-11-13 に X の黒 `#0F1419` から変更）
- **禁止**: `textWhite` を `#E2EDF7` / `#FFFFFF` / 白カード上に使用。本文に `opacity < 0.75` を使わない
- **Web CTA**: `Link asChild` + `Pressable` だけに頼らず、[`KimitoLoginCta`](components/molecules/kimito-login-cta.tsx) のように `<a>` / `Link` へ背景色を直付け
- **最小サイズ**: 補助テキスト 12px（タブラベル 11px のみ例外。幅 480px 未満で切れるときは既存どおり 10px / 9px）
- **警告の小さい文字**: `color.warning`（`#A855F7`）はページ地で 4.5:1 に届かない。文字には `color.warningText` を使う

## Anti-Slop（AIっぽい量産デザインを作らない）

基準: 池田泰延「AIで失敗しがちなHTMLコーディング」(MTDDC Meetup TOKYO 2026, 2026-12-05)
https://speakerdeck.com/clockmaker/261205-ai-slop
りんくさんの方針(2026-12-08)「全体設計としてこれにならないようにして」。アプリ画面・LP・課金ページ・ストア文言のすべてに適用する。

### まず素材を決める

NG を消すだけでは、別の定番表現に入れ替わるだけ。画面の主役は、このアプリにしかない素材から選ぶ。

- 本物の地図、実際に記録された足あと、実際の画面（X 下書きに出る地図カードなど）
- りんく・こん太・たぬ姉の絵と口調
- kimito.link の紺 `#00427B`・橙 `#DD6500`・筆記体ロゴ
- 取得日つきの本物のデータ（空き台数、歩いて何分）

### 見た目で使わないもの

- 1辺だけの太線（左線など）＋角丸のカード。カードは枠線1本・角丸8px以下
- 紫・ピンクのグラデーション、半透明カード（すりガラス）
- ベージュ地＋赤茶の明朝体、強調色をあちこちに散らす配色
- 見出し・ボタン・完了表示の絵文字（スタンプなど、絵文字そのものが機能の所は可）
- 「10秒で完了」のような色つきバッジ、STEP 1/2/3 の飾り番号、英字の飾り見出し
- 根拠のない数字。数字は実測か仕様（±5m、72時間、30日）だけ
- 日本語本文の字間 0.1em 超。見出しは語が行で割れないよう `word-break: auto-phrase` か `<wbr>`

### 文章で使わないもの

- 「〜を、〜。」「〜で、〜。」のような、読点で間を作る見出し（例外は看板コピーだけ）
- 中身のないポエム調の見出し。見出しは「何ができるか」を一文で
- 同じ説明・同じボタンを一画面に2回以上。同じ話を別ページで言い換えて繰り返さない
- 内部の言葉（H3、生座標、セル、マッチング）

### コードで使わないもの（Web）

- `rgba(0,0,0,.5)` → `rgb(0 0 0 / 50%)`、`max-width:600px` → `(width <= 600px)`
- `0.31s` `scale(1.078)` のような細かすぎる数値
- 自作モーダル（`<dialog>` を使う）、標準タグで足りる `aria-*`
- 対応済みブラウザーへの代替処理（対象は Chrome/Edge/Firefox 100+、Safari/iOS 15.4+）

既存コードを書き換えるだけの PR は作らない。その画面を触るついでに直す。

### 守るもの（この節より優先）

- X 共有カードは地図全面＋ピン＋「〇〇にいるよ」＋左上バッジ（CLAUDE.md ディレクティブ 0.7）
- 場所は正確に出す。ぼかし・丸めを「落ち着いたデザイン」の名目で入れない

### 出す前の確認

その画面をスクショして、上の一覧に1つでも当てはまれば直す。
「アプリ名を伏せても、すれ違ひ通信の画面だと分かるか」を毎回問う。

## Anti-Slop Checklist

UI変更後、最低限これを確認してください。

- 最初の画面で、このアプリが位置情報のアプリだとわかる
- `現在地でつながる、すれ違ひ通信` または同等の核が弱くなっていない
- 正確な場所、足あと、すれ違い、X連携のどれかが視覚的に伝わる
- ボタンやカードの文字がモバイルで切れない
- 余白が広すぎて情報密度が失われていない
- 紺（`#00427B`）・橙（`#DD6500`）と地図以外の色が主役になっていない
- 上の「Anti-Slop」の一覧に当てはまるものが無い
- 説明文を増やすだけでデザイン問題をごまかしていない
- 既存の仕様、認証、位置情報保存方針を変えていない

## Implementation Rule

UI/UXを変更する実装担当モデルは、作業前にこのファイルと `AGENTS.md` / `CLAUDE.md` を読み、変更理由をこのデザイン契約に結びつけて説明してください。  
判断に迷う場合は、見た目の好みではなく「正確な場所を残し、あとでたどれる体験が強くなるか」で決めます。
