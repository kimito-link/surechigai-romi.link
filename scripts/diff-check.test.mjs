// Gate1 の宣言の扱いを確かめるテスト（node --test scripts/diff-check.test.mjs）。
// 守りたい約束: 宣言の無い危険な変更は赤のまま。宣言は「行頭・完全一致のパス・空でない理由」のときだけ効く。
import test from "node:test";
import assert from "node:assert/strict";
import { parseDangerDeclarations, splitDanger } from "./diff-check.mjs";

const WF = ".github/workflows/no-regression.yml";

test("宣言が無ければ危険な変更は全部止まる", () => {
  const r = splitDanger([WF, "vercel.json"], parseDangerDeclarations(""));
  assert.deepEqual(r.undeclared, [WF, "vercel.json"]);
  assert.deepEqual(r.declared, []);
});

test("本文が無い（undefined）ときも止まる", () => {
  assert.deepEqual(splitDanger([WF], parseDangerDeclarations(undefined)).undeclared, [WF]);
});

test("完全一致のパスと理由がある宣言だけ通る", () => {
  const d = parseDangerDeclarations(`担当AI: Claude\n危険な場所を変える: ${WF}（頼まれていない削除を止める検査を足す）`);
  const r = splitDanger([WF, "vercel.json"], d);
  assert.deepEqual(r.declared, [WF]);
  assert.deepEqual(r.undeclared, ["vercel.json"]);
});

test("半角の括弧・コロンと箇条書きの頭も読める", () => {
  const d = parseDangerDeclarations(`- 危険な場所を変える:${WF} (理由あり)`);
  assert.equal(d.get(WF), "理由あり");
});

test("理由が空の宣言は効かない", () => {
  const d = parseDangerDeclarations(`危険な場所を変える: ${WF}（ ）`);
  assert.deepEqual(splitDanger([WF], d).undeclared, [WF]);
});

test("フォルダ名だけの宣言では中のファイルは通らない", () => {
  const d = parseDangerDeclarations("危険な場所を変える: .github/workflows（まとめて）");
  assert.deepEqual(splitDanger([WF], d).undeclared, [WF]);
});

test("行の途中に書いた宣言（引用など）は効かない", () => {
  const d = parseDangerDeclarations(`例: 危険な場所を変える: ${WF}（理由）`);
  assert.deepEqual(splitDanger([WF], d).undeclared, [WF]);
});

test("別のファイルへの宣言では通らない", () => {
  const d = parseDangerDeclarations("危険な場所を変える: vercel.json（理由）");
  assert.deepEqual(splitDanger([WF], d).undeclared, [WF]);
});
