// 一時的な調査用（マージしない）: iOS でボタンの背景色が消える条件の切り分け。
import React from "react";
import { View, Text, Pressable, TouchableOpacity, StyleSheet } from "react-native";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const RawPressable = require("react-native/Libraries/Components/Pressable/Pressable").default;

const box = { width: 44, height: 44, alignItems: "center" as const, justifyContent: "center" as const, backgroundColor: "#FF0000", borderRadius: 8 };
const s = StyleSheet.create({ box });

function L({ t }: { t: string }) {
  return <Text style={{ color: "#FFFFFF", fontWeight: "900" }}>{t}</Text>;
}

export function PressableProbe() {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, padding: 6, backgroundColor: "#FFFF00" }}>
      <View style={box}><L t="A" /></View>
      <Pressable style={box}><L t="B" /></Pressable>
      <Pressable style={[s.box]}><L t="C" /></Pressable>
      <Pressable style={() => box}><L t="D" /></Pressable>
      <Pressable style={({ pressed }) => [s.box, pressed && { opacity: 0.5 }]}><L t="E" /></Pressable>
      <TouchableOpacity style={box}><L t="F" /></TouchableOpacity>
      <RawPressable style={box}><L t="G" /></RawPressable>
      <RawPressable style={() => [s.box]}><L t="H" /></RawPressable>
      <Pressable disabled style={box}><L t="I" /></Pressable>
      <Pressable accessibilityRole="button" style={box}><L t="J" /></Pressable>
    </View>
  );
}
