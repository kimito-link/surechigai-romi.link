#!/usr/bin/env bash
# リリースビルド（R8 で縮小・最適化・難読化したもの）をエミュレータに入れて起動し、
# ネイティブ側で落ちないことを確かめる。PR の android-r8-probe.yml から呼ぶ。
#
# 使い方: scripts/android-smoke-launch.sh <apk> <applicationId> [待つ秒数=40]
#
# 見ていること:
#   - 起動後もプロセスが生きている
#   - logcat に R8 の消しすぎで出る例外（ClassNotFound / NoSuchMethod など）や
#     FATAL EXCEPTION が出ていない
# 見ていないこと（緑でもここは確かめていない）:
#   - ログイン・課金・通知など、画面を操作して初めて通る経路
#   - 実機（arm64）での動き。ここは x86_64 のエミュレータ
set -uo pipefail

APK="${1:?apk path}"
PKG="${2:?applicationId}"
WAIT="${3:-40}"
OUT="${SMOKE_OUT_DIR:-android-smoke}"
mkdir -p "$OUT"

adb wait-for-device
# 起動直後のエミュレータは install を弾くことがあるので、ブート完了を待つ
for _ in $(seq 1 60); do
  [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = "1" ] && break
  sleep 2
done

adb install -r -g "$APK" || { echo "::error::APK を入れられなかった: $APK"; exit 1; }
adb logcat -c || true
adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1 \
  || { echo "::error::ランチャーから起動できなかった（$PKG）"; exit 1; }

sleep "$WAIT"

adb logcat -d > "$OUT/logcat.txt" || true
adb exec-out screencap -p > "$OUT/screen.png" 2>/dev/null || true
PID="$(adb shell pidof "$PKG" 2>/dev/null | tr -d '\r')"

fail=0
# このアプリのプロセスで起きた致命的な例外だけを拾う（他アプリ・システムのものは無視）
if grep -A40 "FATAL EXCEPTION" "$OUT/logcat.txt" | grep -q "Process: $PKG"; then
  echo "::error::起動中にアプリが落ちた（FATAL EXCEPTION）。logcat の抜粋:"
  grep -A40 "FATAL EXCEPTION" "$OUT/logcat.txt" | head -80
  fail=1
fi
# R8 が必要なクラス・メソッドを消した／名前を変えたときに出る例外
if grep -E "(ClassNotFoundException|NoClassDefFoundError|NoSuchMethodError|NoSuchMethodException|NoSuchFieldError|NoSuchFieldException|AbstractMethodError|IncompatibleClassChangeError)" "$OUT/logcat.txt" \
  | grep -E "$PKG|com\.facebook|expo\.|com\.getcapacitor|com\.revenuecat|com\.capacitorjs|app\.capgo" ; then
  echo "::error::R8 で消えた・名前が変わったクラスやメソッドを探している例外がある（上の行）。keep ルールが要る。"
  fail=1
fi
if [ -z "$PID" ]; then
  echo "::error::${WAIT} 秒後にアプリのプロセスが残っていない（落ちたか、起動していない）"
  fail=1
else
  echo "OK: ${WAIT} 秒後もプロセスが生きている（pid $PID）"
fi
exit "$fail"
