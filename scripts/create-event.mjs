#!/usr/bin/env node
/**
 * scripts/create-event.mjs — 運営が「会場のいま」（app/events.tsx）に出す集まりを作る／ライブにする。
 *
 * ★既定は「何もしない」（SQL を表示するだけ）。DB に書くのは --apply を付けたときだけ。
 * ★本番 DB（.env.local の DATABASE_URL）に書く。実行前に、表示された SQL を読んでから進めること。
 *
 * 使い方（C109 / 東京ビッグサイト / 2026-12-29〜31 JST の例）:
 *
 *   # 1) 予定として作る（今すぐ。「これから」に出る）
 *   node scripts/create-event.mjs create --creator-id <運営の users.id>            # SQL を見るだけ
 *   node scripts/create-event.mjs create --creator-id <運営の users.id> --apply    # 実際に作る → id が出る
 *
 *   # 2) ライブ化は不要（2026-12-23〜）。開始時刻（12/29 10:30）になると自動で「ライブ中」に出て、
 *   #    終了時刻（12/31 17:00）を過ぎると自動で消える。早めに手でライブにしたいときだけ:
 *   node scripts/create-event.mjs live --id <1で出た id> --apply
 *
 *   # 3) 早く閉じたいとき（一覧から消える）／登録を間違えたので丸ごと消すとき
 *   node scripts/create-event.mjs end --id <id> --apply
 *   node scripts/create-event.mjs delete --id <id> --apply   # 参加表明ごと消す（1つのトランザクション）
 *
 * 注意:
 * - event.listUpcoming は「開始時刻が未来」のもの、event.listLive は「開始時刻を過ぎて終了前」のもの（status=upcoming でも）か
 *   手で live にしたものを返す（modules/event/db/queries.ts の listLivePublic）。開始時刻の境目で一覧から消えることはない。
 * - 会場の地図は説明文の「座標: lat, lng」行から描く（events に座標の列は無い）。
 *   東京ビッグサイトの座標は国土地理院の住所検索の値（DEFAULTS のコメント参照）。
 * - 時刻は公式発表の開場・閉場時刻に合わせて --start / --end で上書きできる（ISO 8601、+09:00 付きで書く）。
 * - tRPC の event.create（protected）でも作れるが、運営アカウントのログイン Cookie が要るのでこのスクリプトは SQL で直接入れる。
 *   events テーブルの列・制約は drizzle/schema/event.ts と同じ（status/locationType/visibility の CHECK に合う値だけを使う）。
 */
import postgres from "postgres";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });

const DEFAULTS = {
  title: "コミックマーケット109（C109）",
  prefecture: "東京都",
  venueName: "東京ビッグサイト",
  // 国土地理院の住所検索「東京都江東区有明三丁目11番1号」（2026-12-23 確認）
  lat: 35.630508,
  lng: 139.792313,
  // 公式「C109 開催のご案内」: 毎日 10:30 開始、最終の終了は 17:00（企業・コスプレ。サークルは 16:00）
  start: "2026-12-29T10:30:00+09:00",
  end: "2026-12-31T17:00:00+09:00",
  typeTags: "offkai",
};

function arg(name, fallback = undefined) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith("--") ? process.argv[i + 1] : fallback;
}

const command = process.argv[2];
const apply = process.argv.includes("--apply");

/** events の timestamp 列は time zone なし。drizzle と同じく UTC の時刻で入れる。 */
function toUtcTimestamp(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) throw new Error(`日時を読めません: ${iso}`);
  return d.toISOString().replace("T", " ").replace("Z", "");
}

function plan() {
  if (command === "create") {
    const creatorId = Number(arg("creator-id"));
    if (!Number.isInteger(creatorId) || creatorId <= 0) throw new Error("--creator-id <運営の users.id> が必要です");
    const lat = Number(arg("lat", DEFAULTS.lat));
    const lng = Number(arg("lng", DEFAULTS.lng));
    const description = [
      "コミックマーケット109 の会場です。会場に着いたら「いまここにいる」で現在地を記録できます。",
      "すれ違ひ通信が載せている非公式の案内です。コミックマーケット準備会とは関係ありません。開催の情報は公式サイト https://www.comiket.co.jp/ を見てください。",
      `座標: ${lat}, ${lng}`,
    ].join("\n");
    const row = {
      creatorId,
      creatorName: arg("creator-name", "君斗りんくのすれ違ひ通信 運営"),
      title: arg("title", DEFAULTS.title),
      description,
      typeTags: DEFAULTS.typeTags,
      locationType: "offline",
      prefecture: DEFAULTS.prefecture,
      venueName: arg("venue", DEFAULTS.venueName),
      startAt: toUtcTimestamp(arg("start", DEFAULTS.start)),
      endAt: toUtcTimestamp(arg("end", DEFAULTS.end)),
      status: "upcoming",
      visibility: "public",
    };
    return {
      text: `INSERT INTO events (${Object.keys(row).map((k) => `"${k}"`).join(", ")}) VALUES (...) RETURNING id\n${JSON.stringify(row, null, 2)}`,
      run: (sql) => sql`INSERT INTO events ${sql(row)} RETURNING id, title, "startAt", "endAt"`,
    };
  }
  if (command === "delete") {
    const id = Number(arg("id"));
    if (!Number.isInteger(id) || id <= 0) throw new Error("--id <events.id> が必要です");
    return {
      text: `BEGIN; DELETE FROM event_participations WHERE "eventId"=${id}; DELETE FROM events WHERE id=${id}; COMMIT;`,
      run: (sql) =>
        sql.begin(async (tx) => {
          const p = await tx`DELETE FROM event_participations WHERE "eventId" = ${id} RETURNING id`;
          const e = await tx`DELETE FROM events WHERE id = ${id} RETURNING id, title`;
          return { participationsDeleted: p.length, eventsDeleted: e };
        }),
    };
  }
  if (command === "live" || command === "end") {
    const id = Number(arg("id"));
    if (!Number.isInteger(id) || id <= 0) throw new Error("--id <events.id> が必要です");
    if (command === "live") {
      return {
        text: `UPDATE events SET status='live', "liveCheckinAt"=now() AT TIME ZONE 'UTC', "updatedAt"=now() AT TIME ZONE 'UTC' WHERE id=${id}`,
        run: (sql) =>
          sql`UPDATE events SET status = 'live', "liveCheckinAt" = now() AT TIME ZONE 'UTC', "updatedAt" = now() AT TIME ZONE 'UTC' WHERE id = ${id} RETURNING id, status, "liveCheckinAt"`,
      };
    }
    return {
      text: `UPDATE events SET status='ended', "updatedAt"=now() AT TIME ZONE 'UTC' WHERE id=${id}`,
      run: (sql) =>
        sql`UPDATE events SET status = 'ended', "updatedAt" = now() AT TIME ZONE 'UTC' WHERE id = ${id} RETURNING id, status`,
    };
  }
  throw new Error("使い方: create --creator-id <n> | live --id <n> | end --id <n> | delete --id <n>（DB に書くときは --apply）");
}

async function main() {
  const p = plan();
  console.log(p.text);
  if (!apply) {
    console.log("\n(--apply なし: DB には何も書いていません)");
    return;
  }
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL がありません（.env.local）");
  const sql = postgres(process.env.DATABASE_URL, { ssl: "require", max: 1 });
  try {
    console.log(await p.run(sql));
  } finally {
    await sql.end();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
