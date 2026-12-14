/**
 * 凍結済みのカード画像が「地図カード」か、禁止の形（紺の文字カード・夜景）かを画素で見分ける。
 *
 * 閾値は計器 scripts/measure-ogp.mjs の classifyPixels / pixelFractions と同じ
 * （__tests__/card-kind.test.ts で同じ答えになることを確かめている）。
 * 実測(2026-12-14 本番): 地図 bright≈0.47 dark≈0.004 / 紺の文字カード navy≈0.92 / 夜景 dark≈0.87。
 */
import sharp from "sharp";

export type CardKind = "map" | "navy-text" | "night";

export type PixelFractions = { bright: number; navy: number; dark: number };

export function classifyCardPixels(f: PixelFractions): CardKind {
  if (f.navy >= 0.5) return "navy-text";
  if (f.dark >= 0.6) return "night";
  return "map";
}

export async function cardPixelFractions(image: Uint8Array): Promise<PixelFractions> {
  const { data, info } = await sharp(image)
    .removeAlpha()
    .resize(300, 158, { fit: "fill" })
    .raw()
    .toBuffer({ resolveWithObject: true });
  let bright = 0;
  let navy = 0;
  let dark = 0;
  for (let i = 0; i < data.length; i += info.channels) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    if (y > 180) bright += 1;
    if (y < 60) dark += 1;
    if (r < 30 && Math.abs(g - 0x42) < 30 && Math.abs(b - 0x7b) < 35) navy += 1;
  }
  const n = info.width * info.height;
  return { bright: bright / n, navy: navy / n, dark: dark / n };
}

/** 画像の種類。読めないときは null（呼び出し側は今の画像をそのまま出す）。 */
export async function cardKindOf(image: Uint8Array): Promise<CardKind | null> {
  try {
    return classifyCardPixels(await cardPixelFractions(image));
  } catch {
    return null;
  }
}
