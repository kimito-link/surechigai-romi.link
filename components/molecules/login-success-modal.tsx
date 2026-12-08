import MaterialIcons from "@/lib/icons/material-icons";
import { color, palette } from "@/theme/tokens";
import { Image } from "expo-image";
import { useEffect, useState, useCallback } from "react";
import { Animated, Modal, Text, Pressable, View, Platform } from "react-native";
import * as Haptics from "expo-haptics";

// キャラクター画像のURL
const CHARACTER_IMAGES = {
  rinku: "https://pbs.twimg.com/profile_images/1919057498083651584/rFPjWJiD_400x400.jpg",
  rinkuIdol: "https://pbs.twimg.com/media/GrPNmKMbYAA0jyU?format=png&name=small",
  konta: "https://pbs.twimg.com/profile_images/1919057498083651584/rFPjWJiD_400x400.jpg",
  tanune: "https://pbs.twimg.com/profile_images/1919057498083651584/rFPjWJiD_400x400.jpg",
};

// ログイン直後のひとこと。絵文字・グラデーション・紙吹雪は使わない（DESIGN.md「Anti-Slop」）。
// 主役はりんくの絵と、次にやること1つ。
const SUCCESS_PATTERNS = [
  { id: "welcome", character: CHARACTER_IMAGES.rinkuIdol, message: "今日いる場所を地図に残そう" },
  { id: "nearby", character: CHARACTER_IMAGES.rinkuIdol, message: "同じ場所を通った人がいるかも" },
  { id: "zukan", character: CHARACTER_IMAGES.rinkuIdol, message: "出かけた先でチェックインすると、図鑑に印がつきます" },
];

interface LoginSuccessModalProps {
  visible: boolean;
  onClose: () => void;
  userName?: string;
  userProfileImage?: string;
}

export function LoginSuccessModal({
  visible,
  onClose,
  userName,
  userProfileImage,
}: LoginSuccessModalProps) {
  const [pattern] = useState(() => 
    SUCCESS_PATTERNS[Math.floor(Math.random() * SUCCESS_PATTERNS.length)]
  );
  const [scaleAnim] = useState(new Animated.Value(0));
  const [fadeAnim] = useState(new Animated.Value(0));

  const handleClose = useCallback(() => {
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    Animated.parallel([
      Animated.timing(scaleAnim, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }),
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start(() => {
      onClose();
    });
  }, [fadeAnim, onClose, scaleAnim]);

  useEffect(() => {
    if (visible) {
      // アニメーションシーケンス
      Animated.sequence([
        // フェードイン
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
        // スケールアップ
        Animated.spring(scaleAnim, {
          toValue: 1,
          friction: 8,
          tension: 40,
          useNativeDriver: true,
        }),
      ]).start();

      // 3秒後に自動で閉じる
      const timer = setTimeout(() => {
        handleClose();
      }, 3000);

      return () => {
        clearTimeout(timer);
      };
    }
  }, [fadeAnim, handleClose, scaleAnim, visible]);

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={handleClose}
    >
      <Animated.View
        style={{
          flex: 1,
          backgroundColor: palette.black + "B3",
          justifyContent: "center",
          alignItems: "center",
          opacity: fadeAnim,
        }}
      >
        <Pressable
          style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
          onPress={handleClose}
        />

        <Animated.View
          style={{
            transform: [{ scale: scaleAnim }],
            width: "85%",
            maxWidth: 340,
          }}
        >
          {/* メインカード */}
          <View
            style={{
              backgroundColor: color.surface,
              borderRadius: 8,
              overflow: "hidden",
              borderWidth: 1,
              borderColor: color.border,
            }}
          >
            {/* りんくとユーザーのアイコン */}
            <View
              style={{
                backgroundColor: color.surfaceEmphasis,
                paddingVertical: 20,
                paddingHorizontal: 20,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 16,
              }}
            >
              <Image
                source={{ uri: pattern.character }}
                style={{ width: 72, height: 72, borderRadius: 36, borderWidth: 2, borderColor: color.surface }}
              />
              {userProfileImage ? (
                <Image
                  source={{ uri: userProfileImage }}
                  style={{ width: 72, height: 72, borderRadius: 36, borderWidth: 2, borderColor: color.surface }}
                />
              ) : (
                <View
                  style={{
                    width: 72,
                    height: 72,
                    borderRadius: 36,
                    backgroundColor: color.surface,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <MaterialIcons name="person" size={36} color={color.textMuted} />
                </View>
              )}
            </View>

            <View style={{ padding: 20, alignItems: "center" }}>
              <Text style={{ color: color.textPrimary, fontSize: 20, fontWeight: "bold", marginBottom: 8 }}>
                {userName ? `${userName}さん、ログインしました` : "ログインしました"}
              </Text>
              <Text
                style={{
                  color: color.textSecondary,
                  fontSize: 14,
                  textAlign: "center",
                  lineHeight: 22,
                  marginBottom: 20,
                }}
              >
                {pattern.message}
              </Text>

              <Pressable
                onPress={handleClose}
                accessibilityRole="button"
                style={({ pressed }) => [
                  {
                    minHeight: 44,
                    alignSelf: "stretch",
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: 8,
                    backgroundColor: color.accentPrimary,
                  },
                  pressed && { opacity: 0.85 },
                ]}
              >
                <Text style={{ color: color.textOnAccent, fontSize: 15, fontWeight: "bold" }}>はじめる</Text>
              </Pressable>
            </View>
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}
