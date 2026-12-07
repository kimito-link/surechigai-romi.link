/**
 * 本番デプロイ(deploy-vercel.yml)と、その照合(deploy-verify.yml)が同じ push だけで走ることを固定する。
 * 2026-12-08: サイトの中身が変わらない push ではデプロイしないよう push.paths を入れた。
 * 照合だけが全 push で走ると「本番が今の commit でない」と毎回赤になるので、一覧を揃える。
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import yaml from "yaml";

const load = (name: string) =>
  yaml.parse(fs.readFileSync(path.join(__dirname, "..", ".github", "workflows", name), "utf8"));

describe("deploy の push.paths", () => {
  const deploy = load("deploy-vercel.yml").on.push.paths as string[];
  it("deploy-vercel.yml は全部拾ってから外し、自分自身の変更では必ず走る", () => {
    expect(deploy[0]).toBe("**");
    expect(deploy.at(-1)).toBe(".github/workflows/deploy-vercel.yml");
  });
  it("deploy-verify.yml は同じ一覧", () => {
    expect(load("deploy-verify.yml").on.push.paths).toEqual(deploy);
  });
});
