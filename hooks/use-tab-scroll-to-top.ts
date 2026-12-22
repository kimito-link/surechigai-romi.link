import { useEffect, useRef } from "react";
import type { ScrollViewInstance } from "react-native";
import { useScrollToTop } from "expo-router/react-navigation";
import { subscribeHomeScroll } from "@/lib/home-scroll";

/** タブ再タップ＋ヘッダーホームリンクで ScrollView を先頭へ */
export function useTabScrollToTop() {
  const ref = useRef<ScrollViewInstance>(null);
  useScrollToTop(ref);

  useEffect(
    () =>
      subscribeHomeScroll(() => {
        ref.current?.scrollTo({ y: 0, animated: true });
      }),
    [],
  );

  return ref;
}
