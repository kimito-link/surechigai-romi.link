/**
 * components/premium/native-purchase-panel.tsx — iOS / Android の申し込みと購入の復元。
 *
 * ★マウント条件は呼び出し側（app/premium.tsx）で守る:
 *   ネイティブ・ログイン済み・tRPC 準備済み・アプリ内課金が有効（isNativePurchaseEnabled）。
 *   tRPC フックを呼ぶので、Provider が無い窓でマウントすると画面ごと落ちる。
 *
 * ★購入が済んでも、プレミアムかどうかはサーバーの premium.status で決める。
 *   ストアの結果は RevenueCat → webhook → premium_entitlements の順に届くので、
 *   購入直後は少し待って読み直す（クライアントの申告を信用しない。docs/monetization-DESIGN.md D-2）。
 *
 * ★価格はストアが返す文字列をそのまま出す（現地通貨・税込み。ハードコードしない）。
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Platform, Pressable, Text, View } from "react-native";
import { trpc } from "@/lib/trpc";
import { trackFunnel } from "@/lib/funnel-track";
import { loadMonthlyOffer, purchaseMonthly, restorePurchases } from "@/lib/purchases/store";
import { color } from "@/theme/tokens";

/** 購入後にサーバーの状態を読み直す間隔と回数（webhook の到着待ち。約1分） */
const POLL_INTERVAL_MS = 3000;
const POLL_MAX_TRIES = 20;

type Busy = "idle" | "purchasing" | "restoring" | "confirming";

/** 購入・復元で使う案内（同じ言い回しを1か所にまとめる） */
const MSG_DELAY = "反映まで少し時間がかかることがあります。";
const MSG_RETRY = "通信状態を確かめて、もう一度お試しください。";

export function NativePurchasePanel({ funnelEntry }: { funnelEntry?: string }) {
  const platform = Platform.OS === "android" ? "android" : "ios";
  const status = trpc.premium.status.useQuery(
    { platform },
    { retry: false, refetchOnWindowFocus: false },
  );
  const utils = trpc.useUtils();
  const rcAppUserId = status.isSuccess ? status.data.rcAppUserId : null;
  const isPremium = status.isSuccess ? Boolean(status.data.isPremium) : false;

  const [priceString, setPriceString] = useState<string | null>(null);
  const [offerError, setOfferError] = useState(false);
  const [busy, setBusy] = useState<Busy>("idle");
  const [message, setMessage] = useState<string | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!rcAppUserId) return;
    let cancelled = false;
    loadMonthlyOffer(rcAppUserId)
      .then((offer) => {
        if (cancelled) return;
        setPriceString(offer?.priceString ?? null);
        setOfferError(!offer);
      })
      .catch(() => {
        if (!cancelled) setOfferError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [rcAppUserId]);

  /** サーバーにプレミアムが反映されるまで読み直す。反映されたら true */
  const waitForServer = useCallback(async (): Promise<boolean> => {
    for (let i = 0; i < POLL_MAX_TRIES; i++) {
      const res = await utils.premium.status.fetch({ platform }, { staleTime: 0 }).catch(() => null);
      if (res?.isPremium) {
        await utils.premium.status.invalidate();
        return true;
      }
      await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
      if (!mounted.current) return false;
    }
    return false;
  }, [platform, utils]);

  const onPurchase = useCallback(async () => {
    if (!rcAppUserId || busy !== "idle") return;
    trackFunnel("checkout_start", funnelEntry);
    setMessage(null);
    setBusy("purchasing");
    try {
      const outcome = await purchaseMonthly(rcAppUserId);
      if (outcome === "cancelled") {
        if (mounted.current) setBusy("idle");
        return;
      }
      if (mounted.current) setBusy("confirming");
      const ok = await waitForServer();
      if (!mounted.current) return;
      setMessage(
        ok
          ? "ありがとうございます。プレミアムが使えるようになりました。"
          : `お支払いは受け付けました。${MSG_DELAY}しばらくしてから開き直してください。`,
      );
    } catch {
      if (mounted.current) setMessage(`お申し込みを完了できませんでした。${MSG_RETRY}`);
    } finally {
      if (mounted.current) setBusy("idle");
    }
  }, [busy, funnelEntry, rcAppUserId, waitForServer]);

  const onRestore = useCallback(async () => {
    if (!rcAppUserId || busy !== "idle") return;
    setMessage(null);
    setBusy("restoring");
    try {
      const found = await restorePurchases(rcAppUserId);
      if (!found) {
        if (mounted.current) setMessage("復元できるご購入は見つかりませんでした。");
        return;
      }
      if (mounted.current) setBusy("confirming");
      const ok = await waitForServer();
      if (!mounted.current) return;
      setMessage(
        ok
          ? "ご購入を復元しました。"
          : `ご購入は見つかりました。${MSG_DELAY}`,
      );
    } catch {
      if (mounted.current) setMessage(`購入を復元できませんでした。${MSG_RETRY}`);
    } finally {
      if (mounted.current) setBusy("idle");
    }
  }, [busy, rcAppUserId, waitForServer]);

  const canPurchase = Boolean(rcAppUserId) && !isPremium && !offerError && priceString !== null && busy === "idle";
  const buttonLabel = isPremium
    ? "ご利用中です"
    : busy === "purchasing"
      ? "お手続き中…"
      : busy === "confirming"
        ? "反映を確かめています…"
        : offerError
          ? "いまはお申し込みいただけません"
          : priceString
            ? `プレミアムに申し込む（${priceString}／月）`
            : "料金を読み込んでいます…";

  return (
    <View style={{ gap: 6 }}>
      <Pressable
        onPress={() => void onPurchase()}
        disabled={!canPurchase}
        accessibilityRole="button"
        accessibilityState={{ disabled: !canPurchase, busy: busy !== "idle" }}
        testID="premium-purchase"
        style={{
          minHeight: 48,
          borderRadius: 14,
          backgroundColor: canPurchase ? color.accentPrimary : color.textDisabled,
          alignItems: "center",
          justifyContent: "center",
          paddingHorizontal: 16,
          flexDirection: "row",
          gap: 8,
        }}
      >
        {busy === "purchasing" || busy === "confirming" ? <ActivityIndicator color={color.textOnAccent} /> : null}
        <Text style={{ color: color.textOnAccent, fontSize: 16, fontWeight: "800" }}>{buttonLabel}</Text>
      </Pressable>

      {message ? (
        <Text accessibilityLiveRegion="polite" style={{ fontSize: 14, lineHeight: 21, color: color.textSecondary }}>
          {message}
        </Text>
      ) : null}

      {/* 購入の復元（Apple 必須） */}
      <Pressable
        onPress={() => void onRestore()}
        disabled={!rcAppUserId || busy !== "idle"}
        accessibilityRole="button"
        testID="premium-restore"
        style={{ minHeight: 44, alignItems: "center", justifyContent: "center" }}
      >
        <Text
          style={{
            color: color.accentPrimary,
            fontSize: 14,
            fontWeight: "700",
            textDecorationLine: "underline",
            lineHeight: 20,
          }}
        >
          {busy === "restoring" ? "確かめています…" : "購入を復元する"}
        </Text>
      </Pressable>
    </View>
  );
}
