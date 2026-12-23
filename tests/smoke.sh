#!/usr/bin/env bash
# Requires an unlocked test emulator or device selected through adb/ANDROID_SERIAL.
set -euo pipefail
cd "$(dirname "$0")/.."
apk="${1:-build/optimal.apk}"
[[ -f "$apk" ]] || { echo "Build or specify a signed APK first." >&2; exit 1; }
mkdir -p build
package=com.thedynamiclinker.optimal
adb install -r "$apk"
adb shell am start -W -n "$package/.MainActivity"
remote_dump="/data/local/tmp/optimal-view-$$.xml"
trap 'adb shell rm -f "$remote_dump" >/dev/null 2>&1 || true' EXIT
for attempt in {1..12}; do
    sleep 1
    if adb shell uiautomator dump "$remote_dump" >/dev/null 2>&1 \
       && adb exec-out cat "$remote_dump" > build/android-view.xml \
       && grep -Fq "package=\"$package\"" build/android-view.xml \
       && grep -Fq 'android.webkit.WebView' build/android-view.xml \
       && grep -Eq 'android.widget.(Button|EditText)' build/android-view.xml; then
        adb exec-out screencap -p > build/android-smoke.png
        printf 'Optimal launched with an interactive WebView. See build/android-smoke.png.\n'
        exit 0
    fi
done
echo "The Optimal editor did not appear. Check build/android-view.xml." >&2
exit 1
