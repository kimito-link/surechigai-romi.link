/**
 * 地図タイル1枚。取れなかったら間をあけて読み直す（理由は lib/map/tile-retry.ts）。
 * みんなの居場所の地図（nearby-presence-map）と精密地図（precision-tile-map）の両方で使う。
 */
import { useEffect, useRef, useState } from "react";
import { Image, type ImageStyle, type StyleProp } from "react-native";
import { nextTileRetryDelay, tileRetryUrl } from "@/lib/map/tile-retry";

export function MapTile({ url, style }: { url: string; style: StyleProp<ImageStyle> }) {
  const [attempt, setAttempt] = useState(0);
  const failures = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 別のタイルに変わったら数え直す
  useEffect(() => {
    failures.current = 0;
    setAttempt(0);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [url]);

  const onError = () => {
    failures.current += 1;
    const delay = nextTileRetryDelay(failures.current);
    if (delay == null) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setAttempt(failures.current), delay);
  };

  return (
    <Image
      source={{ uri: tileRetryUrl(url, attempt) }}
      style={style}
      onError={onError}
      accessibilityIgnoresInvertColors
    />
  );
}
