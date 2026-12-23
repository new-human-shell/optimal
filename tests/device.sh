#!/usr/bin/env bash
# Usage: bash tests/device.sh path/to/signed.apk (fresh, booted Android SDK emulator)
set -euo pipefail
[[ $# -eq 1 && -s "$1" ]] || { echo "Supply one signed APK." >&2; exit 2; }
export ANDROID_SERIAL="${ANDROID_SERIAL:-$(adb -e get-serialno)}"
if [[ ! $ANDROID_SERIAL =~ ^emulator-[0-9]+$ ]] ||
   ! adb shell getprop | grep -E '^\[ro\.(kernel|boot)\.qemu\]: \[1\]' >/dev/null; then
    echo "Select an Android SDK emulator using ANDROID_SERIAL." >&2
    exit 2
fi
app=com.thedynamiclinker.optimal
adb install "$1" >/dev/null
adb shell am start -W -n "$app/.MainActivity" >/dev/null
python3 - "$app" <<'PY'
import os, re, subprocess, sys, time, xml.etree.ElementTree as ET
app = sys.argv[1]
path = f"/data/local/tmp/optimal-{os.getpid()}.xml"

def adb(*args):
    return subprocess.check_output(["adb", *args], stderr=subprocess.DEVNULL, timeout=15)

def wait_for(stage, before=None):
    deadline = time.monotonic() + 55
    while time.monotonic() < deadline:
        time.sleep(1)
        try:
            adb("shell", "uiautomator", "dump", path)
            tree = ET.fromstring(adb("exec-out", "cat", path))
        except (ET.ParseError, subprocess.SubprocessError):
            continue
        for web in tree.iter("node"):
            if web.get("package") != app or web.get("class") != "android.webkit.WebView":
                continue
            rows = [(" ".join(n.get(k, "") for k in ("text", "content-desc")).lower(),
                     n.get("bounds", "")) for n in web.iter("node")]
            labels = {label for label, _ in rows}
            if before is not None:
                if any(re.search(r"\b(ends?|floats?)\b", s) for s in labels - before):
                    return
                continue
            text = " ".join(labels)
            if "optimal" not in text or "ice plum" not in text or "opening ice plum" in text:
                continue
            for label, bounds in rows:
                if re.search(r"\binspect\b", label) and bounds:
                    x, y, r, b = map(int, re.findall(r"-?\d+", bounds))
                    if r > x and b > y:
                        adb("shell", "input", "tap", str((x+r)//2), str((y+b)//2))
                        return labels
    sys.exit(f"Optimal timed out waiting for {stage} in the WebView.")

try:
    before = wait_for("Ice Plum and the Inspect control")
    wait_for("End or Float after tapping Inspect", before)
    print("Optimal opened Ice Plum and displayed Inspect controls.")
finally:
    adb("shell", "rm", "-f", path)
PY
