/**
 * improvement-history.mjs — ★版ごとの【実測値】そのもの（データだけ・判定ロジックを置かない）。
 *
 * ───────────────────────────────────────────────────────────────────────────
 * ■ ★書き方の掟（これを守らないと台帳が死ぬ）
 *   1. ★**実際に測った数字だけ**書く。体感・推定・目標値は書かない。
 *   2. ★**どこで測ったか(source)を必ず書く**。後から検算できない数字は載せない。
 *   3. 改善したときだけでなく、★**退化したときも書く**。隠すと台帳の意味が消える。
 *   4. 指標は improvement-metrics.mjs に宣言してあるものだけ。
 *      無ければ★**先に指標を宣言する**（方向 better を決める＝これが一番大事）。
 *
 * ■ ★なぜ「オプトインの台帳は死ぬ」のに、これは生きられるか
 *   ★登録制の台帳は3ヶ月で登録1件のまま死んだ実績がある（tsuioku）。
 *   ★だからこの台帳には**門番**(check-improvement.mjs)を付けた:
 *     ・過去最良より悪い値を書いたら ★赤（退化を素通しできない）
 *     ・宣言に無い指標を書いたら ★赤
 *   ＝ 「書かないと赤くなる」ではなく★**「間違って書くと赤くなる」**。
 *   ★書くこと自体は強制しない（強制すると【嘘の数字】が入る。嘘の入った台帳は無い方がマシ）。
 *   ★そのかわり、いまの版が台帳に無ければ **exit 2** で鳴らし続ける
 *     → 忘れたことを【忘れられない】。fail にしないので嘘を入れる動機は作らない。
 *
 * ■ ★悪化してよい場合は「数字を消す」のではなく note に理由を書く
 *   ★note を書いた行は退化として数えないが、★過去最良は更新しない。
 *   ＝ 一度大目に見た値が新しい基準にならない（★ラチェットが緩まない）。
 *
 * ■ 行の形
 *   { version: '0.1.0', metric: '<宣言済みID>', value: 1360,
 *     source: 'どこで測ったか', note: '悪化を許す理由(任意)' }
 *
 *   ★source は必須の運用。★[auto] で始まるものは機械が書いた印
 *     （手書きと見分けが付かない印は印ではない — tsuioku の実損）。
 * ───────────────────────────────────────────────────────────────────────────
 */

/**
 * @typedef {object} ImprovementRow
 * @property {string} version 版（package.json の version と揃える）
 * @property {string} metric 指標ID（improvement-metrics.mjs に宣言済みのもの）
 * @property {number} value ★実測値。★測れなかったときは行ごと書かない（0を書かない）
 * @property {string} source どこで測ったか（後から検算できる形で）
 * @property {string} [note] ★悪化を許す理由。書くと退化として数えないが過去最良は据え置き
 */

/**
 * ★実測値。**空で始める**。
 * @type {ReadonlyArray<ImprovementRow>}
 */
export const IMPROVEMENT_HISTORY = Object.freeze([
  Object.freeze({
    version: '1.0.0', metric: 'tests-passed', value: 851,
    source: '[auto] node scripts/qa/count-metric.mjs tests-passed'
  }),
  Object.freeze({
    version: '1.0.0', metric: 'gates', value: 5,
    source: '[auto] node scripts/qa/count-metric.mjs gates'
  }),
  Object.freeze({
    version: '1.0.0', metric: 'selftest-missing', value: 7,
    source: '[auto] node scripts/qa/count-metric.mjs selftest-missing'
  }),
  Object.freeze({
    version: '1.0.1', metric: 'gates', value: 18,
    source: '[auto] node scripts/qa/count-metric.mjs gates'
  }),
  Object.freeze({
    version: '1.0.1', metric: 'selftest-missing', value: 7,
    source: '[auto] node scripts/qa/count-metric.mjs selftest-missing'
  }),
  Object.freeze({
    version: '1.0.2', metric: 'tests-passed', value: 1225,
    source: '[auto] node scripts/qa/count-metric.mjs tests-passed'
  }),
  Object.freeze({
    version: '1.0.2', metric: 'gates', value: 18,
    source: '[auto] node scripts/qa/count-metric.mjs gates'
  }),
  Object.freeze({
    version: '1.0.2', metric: 'selftest-missing', value: 7,
    source: '[auto] node scripts/qa/count-metric.mjs selftest-missing'
  }),
  Object.freeze({
    version: '1.0.2', metric: 'ogp-wrong-cards', value: 0,
    source: '[auto] measure-ogp・5回の中央値・ee2e3e800b61b8584b3b8f81656ee6b2da40c97c'
  }),
  Object.freeze({
    version: '1.0.2', metric: 'ogp-no-result', value: 0,
    source: '[auto] measure-ogp・5回の中央値・ee2e3e800b61b8584b3b8f81656ee6b2da40c97c'
  }),
  Object.freeze({
    version: '1.0.2', metric: 'ogp-unopenable', value: 0,
    source: '[auto] measure-ogp・5回の中央値・ee2e3e800b61b8584b3b8f81656ee6b2da40c97c'
  }),
  Object.freeze({
    version: '1.0.2', metric: 'ogp-render-ms', value: 1562,
    source: '[auto] measure-ogp・5回の中央値・ee2e3e800b61b8584b3b8f81656ee6b2da40c97c・揺れ幅 98ms'
  }),
  Object.freeze({
    version: '1.0.3', metric: 'tests-passed', value: 1381,
    source: '[auto] node scripts/qa/count-metric.mjs tests-passed'
  }),
  Object.freeze({
    version: '1.0.3', metric: 'gates', value: 18,
    source: '[auto] node scripts/qa/count-metric.mjs gates'
  }),
  Object.freeze({
    version: '1.0.3', metric: 'selftest-missing', value: 7,
    source: '[auto] node scripts/qa/count-metric.mjs selftest-missing'
  }),
  Object.freeze({
    version: '1.0.3', metric: 'ogp-wrong-cards', value: 0,
    source: '[auto] measure-ogp・5回の中央値・46f5b415fd0c75e5c530361c0c5c61e115e707ea'
  }),
  Object.freeze({
    version: '1.0.3', metric: 'ogp-no-result', value: 0,
    source: '[auto] measure-ogp・5回の中央値・46f5b415fd0c75e5c530361c0c5c61e115e707ea'
  }),
  Object.freeze({
    version: '1.0.3', metric: 'ogp-unopenable', value: 0,
    source: '[auto] measure-ogp・5回の中央値・46f5b415fd0c75e5c530361c0c5c61e115e707ea'
  }),
  Object.freeze({
    version: '1.0.3', metric: 'ogp-render-ms', value: 1553,
    source: '[auto] measure-ogp・5回の中央値・46f5b415fd0c75e5c530361c0c5c61e115e707ea・揺れ幅 151ms'
  }),
  Object.freeze({
    version: '1.0.4', metric: 'tests-passed', value: 1381,
    source: '[auto] node scripts/qa/count-metric.mjs tests-passed'
  }),
  Object.freeze({
    version: '1.0.4', metric: 'gates', value: 18,
    source: '[auto] node scripts/qa/count-metric.mjs gates'
  }),
  Object.freeze({
    version: '1.0.4', metric: 'selftest-missing', value: 7,
    source: '[auto] node scripts/qa/count-metric.mjs selftest-missing'
  }),
  Object.freeze({
    version: '1.0.4', metric: 'ogp-wrong-cards', value: 0,
    source: '[auto] measure-ogp・5回の中央値・407c386909fc3352963c1a67b88606e38bf0b3f9'
  }),
  Object.freeze({
    version: '1.0.4', metric: 'ogp-no-result', value: 0,
    source: '[auto] measure-ogp・5回の中央値・407c386909fc3352963c1a67b88606e38bf0b3f9'
  }),
  Object.freeze({
    version: '1.0.4', metric: 'ogp-unopenable', value: 0,
    source: '[auto] measure-ogp・5回の中央値・407c386909fc3352963c1a67b88606e38bf0b3f9'
  }),
  Object.freeze({
    version: '1.0.4', metric: 'ogp-render-ms', value: 1599,
    source: '[auto] measure-ogp・5回の中央値・407c386909fc3352963c1a67b88606e38bf0b3f9・揺れ幅 281ms'
  }),
  Object.freeze({
    version: '1.0.5', metric: 'ogp-wrong-cards', value: 0,
    source: '[auto] measure-ogp・5回の中央値・e632f583a6bd67c16393c9334f8866dd3b656cf1'
  }),
  Object.freeze({
    version: '1.0.5', metric: 'ogp-no-result', value: 0,
    source: '[auto] measure-ogp・5回の中央値・e632f583a6bd67c16393c9334f8866dd3b656cf1'
  }),
  Object.freeze({
    version: '1.0.5', metric: 'ogp-unopenable', value: 0,
    source: '[auto] measure-ogp・5回の中央値・e632f583a6bd67c16393c9334f8866dd3b656cf1'
  }),
  Object.freeze({
    version: '1.0.5', metric: 'ogp-render-ms', value: 1512,
    source: '[auto] measure-ogp・5回の中央値・e632f583a6bd67c16393c9334f8866dd3b656cf1・揺れ幅 52ms'
  }),
  Object.freeze({
    version: '1.0.6', metric: 'ogp-wrong-cards', value: 0,
    source: '[auto] measure-ogp・5回の中央値・f7bc404a53bbb541f27fab1b2af080aa33d06ec3'
  }),
  Object.freeze({
    version: '1.0.6', metric: 'ogp-no-result', value: 0,
    source: '[auto] measure-ogp・5回の中央値・f7bc404a53bbb541f27fab1b2af080aa33d06ec3'
  }),
  Object.freeze({
    version: '1.0.6', metric: 'ogp-unopenable', value: 0,
    source: '[auto] measure-ogp・5回の中央値・f7bc404a53bbb541f27fab1b2af080aa33d06ec3'
  }),
  Object.freeze({
    version: '1.0.6', metric: 'ogp-render-ms', value: 1533,
    source: '[auto] measure-ogp・5回の中央値・f7bc404a53bbb541f27fab1b2af080aa33d06ec3・揺れ幅 137ms'
  }),
  Object.freeze({
    version: '1.0.7', metric: 'ogp-wrong-cards', value: 0,
    source: '[auto] measure-ogp・5回の中央値・990135c344306323f084cb188e3e033c83b9bef6'
  }),
  Object.freeze({
    version: '1.0.7', metric: 'ogp-no-result', value: 0,
    source: '[auto] measure-ogp・5回の中央値・990135c344306323f084cb188e3e033c83b9bef6'
  }),
  Object.freeze({
    version: '1.0.7', metric: 'ogp-unopenable', value: 0,
    source: '[auto] measure-ogp・5回の中央値・990135c344306323f084cb188e3e033c83b9bef6'
  }),
  Object.freeze({
    version: '1.0.7', metric: 'ogp-render-ms', value: 1537,
    source: '[auto] measure-ogp・5回の中央値・990135c344306323f084cb188e3e033c83b9bef6・揺れ幅 42ms'
  }),
  Object.freeze({
    version: '1.0.8', metric: 'ogp-wrong-cards', value: 0,
    source: '[auto] measure-ogp・5回の中央値・d7ce4fb703a5122344e5243c1dcdb48d4daf3861'
  }),
  Object.freeze({
    version: '1.0.8', metric: 'ogp-no-result', value: 0,
    source: '[auto] measure-ogp・5回の中央値・d7ce4fb703a5122344e5243c1dcdb48d4daf3861'
  }),
  Object.freeze({
    version: '1.0.8', metric: 'ogp-unopenable', value: 0,
    source: '[auto] measure-ogp・5回の中央値・d7ce4fb703a5122344e5243c1dcdb48d4daf3861'
  }),
  Object.freeze({
    version: '1.0.8', metric: 'ogp-render-ms', value: 1497,
    source: '[auto] measure-ogp・5回の中央値・d7ce4fb703a5122344e5243c1dcdb48d4daf3861・揺れ幅 76ms'
  })
]);
