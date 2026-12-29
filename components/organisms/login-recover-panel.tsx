/**
 * アプリのログインが、認可シートを閉じた・失敗したあとも行き止まりにならない案内。
 *
 * 2026-12-26 kimito.link の iPhone: X のアプリに横取りされ、閉じると何も出なかった。
 * 姉妹（kimito.link #720・Voice #268・動員 #507）と同じ文言と次の一手。
 * もう一度・ほかの方法・デモは、既存の start(provider) / onOpenDemo だけを呼ぶ（新しいログイン処理は作らない）。
 */
import { Pressable, Text, View } from "react-native";

export type LoginMethod = "x" | "apple" | "kimito";
export type LoginNotice = { kind: "cancelled" | "failed"; method: LoginMethod };

const NOTICE_TITLE: Record<LoginNotice["kind"], string> = {
  cancelled: "ログインはまだ完了していません。",
  failed: "ログインを完了できませんでした。",
};

// ★2文に（2026-12-28 iPhone で4行あり、ボタンが画面の下へ押されていた）。
const X_NOTICE_BODY =
  "X のアプリに切り替わると止まることがあります。もう一度押すか、ほかの方法で入れます。";
const OTHER_NOTICE_BODY = "もう一度押すか、ほかの方法で入れます。";

const CONTINUE_LABEL: Record<LoginMethod, string> = {
  x: "Xで続ける",
  apple: "Appleで続ける",
  kimito: "kimito.link で続ける",
};

const METHOD_ORDER: LoginMethod[] = ["x", "apple", "kimito"];

export function loginNoticeCopy(notice: LoginNotice): { title: string; body: string } {
  return {
    title: NOTICE_TITLE[notice.kind],
    body: notice.method === "x" ? X_NOTICE_BODY : OTHER_NOTICE_BODY,
  };
}

export function LoginRecoverPanel({
  notice,
  onStart,
  onOpenDemo,
  onClose,
}: {
  notice: LoginNotice;
  onStart: (provider: LoginMethod) => void;
  onOpenDemo?: () => void;
  onClose: () => void;
}) {
  const failed = notice.kind === "failed";
  const { title, body } = loginNoticeCopy(notice);
  const others = METHOD_ORDER.filter((m) => m !== notice.method);

  return (
    <View
      testID="native-login-recover"
      style={{
        borderWidth: 1,
        borderColor: failed ? "#fecdd3" : "#E2E8F0",
        backgroundColor: "#FFFFFF",
        borderRadius: 14,
        padding: 16,
        gap: 12,
        maxHeight: "90%",
      }}
    >
      <View
        // 失敗だけ割り込み読み上げ。自分で閉じたときは静かに知らせる（姉妹アプリと同じ）。
        accessibilityRole={failed ? "alert" : undefined}
        accessible={failed}
        accessibilityLiveRegion={failed ? "assertive" : "polite"}
      >
        <Text
          style={{
            color: failed ? "#9F1239" : "#0F172A",
            fontSize: 17,
            fontWeight: "700",
            lineHeight: 24,
          }}
        >
          {title}
        </Text>
        <Text style={{ color: "#334155", fontSize: 15, lineHeight: 22, marginTop: 8 }}>{body}</Text>
      </View>

      <Pressable
        onPress={() => onStart(notice.method)}
        accessibilityRole="button"
        accessibilityLabel={`もう一度（${CONTINUE_LABEL[notice.method]}）`}
        style={({ pressed }) => ({
          backgroundColor: "#00427B",
          borderRadius: 14,
          minHeight: 48,
          alignItems: "center",
          justifyContent: "center",
          paddingHorizontal: 16,
          opacity: pressed ? 0.6 : 1,
        })}
      >
        <Text style={{ color: "#FFFFFF", fontSize: 17, fontWeight: "700" }}>
          もう一度（{CONTINUE_LABEL[notice.method]}）
        </Text>
      </Pressable>

      {others.map((m) => (
        <Pressable
          key={m}
          onPress={() => onStart(m)}
          accessibilityRole="button"
          accessibilityLabel={CONTINUE_LABEL[m]}
          style={({ pressed }) => ({
            backgroundColor: "#FFFFFF",
            borderWidth: 1,
            borderColor: "#CBD5E1",
            borderRadius: 14,
            minHeight: 48,
            alignItems: "center",
            justifyContent: "center",
            paddingHorizontal: 16,
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <Text style={{ color: "#0F172A", fontSize: 17, fontWeight: "700" }}>{CONTINUE_LABEL[m]}</Text>
        </Pressable>
      ))}

      {onOpenDemo ? (
        <Pressable
          onPress={onOpenDemo}
          accessibilityRole="button"
          accessibilityLabel="デモアカウントでログイン"
          style={({ pressed }) => ({
            minHeight: 44,
            alignItems: "center",
            justifyContent: "center",
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <Text style={{ color: "#475569", fontSize: 14, textDecorationLine: "underline" }}>
            デモアカウントでログイン
          </Text>
        </Pressable>
      ) : null}

      <Pressable
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="閉じる"
        style={({ pressed }) => ({
          minHeight: 44,
          alignItems: "center",
          justifyContent: "center",
          opacity: pressed ? 0.6 : 1,
        })}
      >
        <Text style={{ color: "#475569", fontSize: 15, textDecorationLine: "underline" }}>閉じる</Text>
      </Pressable>
    </View>
  );
}
