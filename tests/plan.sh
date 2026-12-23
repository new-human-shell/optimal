#!/usr/bin/env bash
# Run on a booted SDK emulator. No app install, login, network or persisted credentials.
set -euo pipefail
cd "$(dirname "$0")/.."
export ANDROID_SERIAL="${ANDROID_SERIAL:-$(adb -e get-serialno)}"
if [[ ! $ANDROID_SERIAL =~ ^emulator-[0-9]+$ ]] ||
   ! adb shell getprop | grep -E '^\[ro\.(kernel|boot)\.qemu\]: \[1\]' >/dev/null; then
    echo "Select an Android SDK emulator using ANDROID_SERIAL." >&2
    exit 2
fi

sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Android/Sdk}}"
platform="$sdk/platforms/android-${COMPILE_SDK:-35}/android.jar"
d8="$sdk/build-tools/${BUILD_TOOLS:-35.0.0}/d8"
temp=$(mktemp -d "${TMPDIR:-/tmp}/optimal-plan.XXXXXXXX")
remote="/data/local/tmp/${temp##*/}.jar"
trap 'rm -rf -- "$temp"; adb shell rm -f "$remote" >/dev/null || true' EXIT
mkdir "$temp/classes"
javac --release 8 -encoding UTF-8 -classpath "$platform" -d "$temp/classes" \
    src/com/thedynamiclinker/optimal/PlanProtocol.java tests/PlanProtocolTest.java
jar --create --file "$temp/test.jar" -C "$temp/classes" .
"$d8" --release --min-api 29 --lib "$platform" --output "$temp/plan.jar" "$temp/test.jar"
adb push "$temp/plan.jar" "$remote" >/dev/null
adb shell chmod 444 "$remote"
adb shell "CLASSPATH=$remote app_process /system/bin com.thedynamiclinker.optimal.PlanProtocolTest" | tee "$temp/log"
grep -Fq 'Optimal offline protocol tests passed' "$temp/log"
