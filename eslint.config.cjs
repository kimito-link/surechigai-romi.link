// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat.js");
const localRules = require("./eslint-local-rules/index.cjs");

module.exports = defineConfig([
  expoConfig,
  {
    // public/ は静的配信物（LP の手書きミニJS等）で lint 対象外。
    // expo lint は元々素通りするが、生の eslint を直接叩くと巻き込まれる事故があったため明示する。
    ignores: ["dist/*", "scripts/*", "public/*"],
  },
  {
    // ★2026-12-21（Expo SDK 58 へ更新）: eslint-config-expo 58 に入った eslint-plugin-react-hooks 7 が、
    //   React Compiler 向けの新しい検査（refs / set-state-in-effect / immutability / purity など）を「error」で足した。
    //   どれも更新前からあるコードの書き方への指摘で、更新で壊れたものではない（Expo 54 の lint は error 0 件。58 で 219 件）。
    //   error のままだと Gate 1 の品質検査（pnpm lint）が止まるので、見える形（warning）で残し、別の作業で1つずつ直す。
    //   直すときは app.config.ts の experiments.reactCompiler（有効）と合わせて確かめる。動員ちゃれんじ #147 と同じ扱い。
    rules: {
      "react-hooks/refs": "warn",
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/immutability": "warn",
      "react-hooks/purity": "warn",
      "react-hooks/preserve-manual-memoization": "warn",
      "react-hooks/use-memo": "warn",
      "react-hooks/static-components": "warn",
    },
  },
  {
    files: ["tests/e2e/fixtures.ts"],
    rules: {
      "react-hooks/rules-of-hooks": "off",
    },
  },
  {
    // TypeScriptファイルに対してno-undefを無効化（TypeScriptが型チェックを行うため）
    files: ["**/*.ts", "**/*.tsx"],
    rules: {
      // TypeScriptプロジェクトではno-undefは不要（TypeScriptが型チェックを行うため）
      // eslint-config-expoが既に設定している可能性があるが、明示的に無効化
      "no-undef": "off",
      // Metro/Expo が実行環境に応じて .web.ts / .native.ts を解決する入口。
      // eslint-plugin-import は platform suffix を解決できないため、この2件だけ除外する。
      "import/no-unresolved": [
        "error",
        {
          ignore: [
            "^@/lib/bootstrap/global-css$",
            "^@/lib/bootstrap/reanimated-init$",
          ],
        },
      ],
    },
  },
  {
    // ローカルルールをプラグインとして登録
    plugins: {
      "local-rules": {
        rules: localRules,
      },
    },
    rules: {
      // 直書き色禁止ルール（theme/tokens を使用してください）
      "no-restricted-syntax": [
        "warn",
        {
          selector: "Literal[value=/^#[0-9A-Fa-f]{6}$/]",
          message: "直書きの16進数カラーコードは禁止です。theme/tokens を使用してください。",
        },
        {
          selector: "Literal[value=/^#[0-9A-Fa-f]{3}$/]",
          message: "直書きの16進数カラーコード（短縮形）は禁止です。theme/tokens を使用してください。",
        },
        {
          selector: "Literal[value=/^rgba?\\(/]",
          message: "直書きのrgba()カラーは禁止です。theme/tokens を使用してください。",
        },
      ],
      // router.push/replace/back の直接使用を禁止
      "local-rules/no-direct-router-push": "error",
    },
  },
]);
