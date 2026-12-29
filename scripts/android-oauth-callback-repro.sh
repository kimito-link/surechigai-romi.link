#!/usr/bin/env bash
# アプリのログインの戻り（surechigai://oauth-native-callback）を、エミュレータで再現して記録する。
# android-oauth-callback-repro.yml（手動）から、直す前（main）と直した後の APK で1回ずつ呼ぶ。
#
# 使い方: scripts/android-oauth-callback-repro.sh <apk> <applicationId> <出力フォルダ>
#
# 再現すること（2026-12-29 Android 1.0.6 の実機で起きたこと）:
#   A. アプリが生きているときに戻りが届く                    → 画面に何が出るか（404 か）
#   B. 戻りが届く前にアプリが終了させられている（起動しなおし）→ 画面に何が出るか
#   C. 「X で続ける」を押して認可の画面（Chrome）を開いたまま、裏のアプリを終了させ（am kill＝メモリ不足と同じ）、
#      そこへ戻りが届く → 起動しなおしのアプリが何をするか
#   戻りの rotating_token_nonce は作り物（X の認可はしない）なので、C で Clerk の照合は通らない。
#   直した後は「照合して続けようとし、通らないので『もう一度』の案内を出す」ことまでを見る。
# 見ていないこと: 本物の X 認可のあとの続き（作り物の nonce では通らない）。iPhone。
set -uo pipefail

APK="${1:?apk path}"
PKG="${2:?applicationId}"
OUT="${3:?output dir}"
mkdir -p "$OUT"
FAKE_NONCE="reproFakeNonce_0123456789"
CALLBACK="surechigai://oauth-native-callback?rotating_token_nonce=${FAKE_NONCE}"

adb wait-for-device
for _ in $(seq 1 90); do
  [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = "1" ] && break
  sleep 2
done

adb uninstall "$PKG" >/dev/null 2>&1 || true
adb install -r -g "$APK" || { echo "APK を入れられなかった: $APK"; exit 1; }

shot() { # 名前
  adb exec-out screencap -p > "$OUT/$1.png" 2>/dev/null || true
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true
  adb shell cat /sdcard/ui.xml > "$OUT/$1.xml" 2>/dev/null || true
  python3 - "$OUT/$1.xml" > "$OUT/$1.txt" <<'PY'
import re, sys
try:
    xml = open(sys.argv[1], encoding="utf-8", errors="ignore").read()
except OSError:
    xml = ""
seen = []
for m in re.finditer(r'(?:text|content-desc)="([^"]+)"', xml):
    t = m.group(1).strip()
    if t and t not in seen:
        seen.append(t)
print("\n".join(seen))
PY
  echo "---- $1: 画面の文字 ----"
  head -40 "$OUT/$1.txt"
}

tap_label() { # 含まれる文字（content-desc か text）
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true
  adb shell cat /sdcard/ui.xml > "$OUT/_tap.xml" 2>/dev/null || true
  local xy
  xy="$(python3 - "$OUT/_tap.xml" "$1" <<'PY'
import re, sys
xml = open(sys.argv[1], encoding="utf-8", errors="ignore").read()
needle = sys.argv[2]
for node in re.finditer(r'<node [^>]*>', xml):
    n = node.group(0)
    label = " ".join(re.findall(r'(?:text|content-desc)="([^"]*)"', n))
    if needle in label:
        b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', n)
        if b:
            x1, y1, x2, y2 = map(int, b.groups())
            print((x1 + x2) // 2, (y1 + y2) // 2)
            break
PY
)"
  if [ -z "$xy" ]; then
    echo "見つからない: $1"
    return 1
  fi
  # shellcheck disable=SC2086
  adb shell input tap $xy
  echo "押した: $1 ($xy)"
}

pid_of() { adb shell pidof "$PKG" 2>/dev/null | tr -d '\r'; }

open_callback() {
  adb shell am start -W -a android.intent.action.VIEW -d "'$CALLBACK'" "$PKG" >/dev/null 2>&1 || true
}

adb logcat -c || true

# 起動してトップまで待つ
adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
sleep 30
shot "0-top"

# A. アプリが生きているときに戻りが届く
echo "pid(A 前): $(pid_of)"
open_callback
sleep 2
shot "A-warm-2s"
sleep 6
shot "A-warm-8s"

# B. アプリが終了している（起動しなおし）ときに戻りが届く
adb shell am force-stop "$PKG"
sleep 2
open_callback
sleep 3
shot "B-cold-3s"
sleep 17
shot "B-cold-20s"

# C. 認可の画面を開いたまま、裏のアプリが終了させられる
adb shell am force-stop "$PKG"
adb shell am start -W -a android.intent.action.VIEW -d "'surechigai://sign-in'" "$PKG" >/dev/null 2>&1 || true
sleep 25
shot "C-1-sign-in"
tap_label "利用規約（EULA）に同意します" || true
sleep 2
tap_label "X（旧 Twitter）で続ける" || tap_label "Xで続ける" || true
sleep 12
shot "C-2-browser"
echo "pid(C、認可の画面を開いている間): $(pid_of)"
adb shell am kill "$PKG"
sleep 3
echo "pid(C、am kill のあと): $(pid_of)"
open_callback
sleep 3
shot "C-3-after-callback-3s"
sleep 20
shot "C-4-after-callback-23s"
echo "pid(C、戻りのあと): $(pid_of)"

adb logcat -d > "$OUT/logcat.txt" || true
grep -E "\[Auth\]|\[Navigation\]|oauth-native-callback|Unmatched|not-found|ActivityManager: (Killing|Start proc).*${PKG}|has died" "$OUT/logcat.txt" \
  | sed -E 's/(rotating_token_nonce=)[A-Za-z0-9._-]+/\1<伏せた>/g; s/(ticket=)[A-Za-z0-9._-]+/\1<伏せた>/g' \
  > "$OUT/logcat-auth.txt" || true
echo "---- logcat（ログイン・画面の移動・プロセス）----"
tail -80 "$OUT/logcat-auth.txt"
exit 0
