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

def wait_for(phrase, tap=False, retry=None, *, swipe_up=False):
    tried = False
    seen=set()
    deadline = time.monotonic() + 35
    while time.monotonic() < deadline:
        time.sleep(1)
        try:
            adb("shell", "uiautomator", "dump", path)
            tree = ET.fromstring(adb("exec-out", "cat", path))
        except (ET.ParseError, subprocess.SubprocessError):
            continue
        if not tried and retry and time.monotonic() > deadline - 20:
            tried=True
            print('Checking if first tap landed', flush=True)
            if not any("from sketch to woven wrap" in n.get("text","").lower() for n in tree.iter("node")):
                wait_for(retry,True)
                continue
        # WebView containers can repeat every child label. Match a real button
        # by its compact caption before considering any child text bounds.
        nodes=sorted(tree.iter("node"), key=lambda n: (not n.get("class","").endswith("Button"),
                     len(n.get("text",""))+len(n.get("content-desc",""))))
        for n in nodes:
            if n.get("package") != app:
                continue
            label = " ".join(n.get(k, "") for k in ("text","content-desc")).lower()
            if phrase in label and label not in seen:
                seen.add(label)
                print("Visible while awaiting",phrase,repr(label[:95]),n.get('bounds',''), flush=True)
            # A guide button includes its subtitle in Android's accessible label.
            is_button=n.get("class","").endswith("Button")
            if phrase not in label or ((tap or swipe_up) and not is_button and len(label.strip()) > 65):
                continue
            if not (tap or swipe_up):
                return
            bounds = n.get("bounds","")
            if not bounds:
                continue
            x, y, r, b = map(int, re.findall(r"-?\d+", bounds))
            if r>x and b>y:
                if swipe_up:
                    if not any(n.get(k,"").strip().lower() == phrase for k in ("text","content-desc")):
                        continue
                    cx = str((x+r)//2)
                    adb("shell","input","swipe",cx,str(y+(b-y)*3//4),cx,str(y+(b-y)//4),"350")
                    return
                print("Tap",phrase,bounds,flush=True)
                adb("shell","input","tap",str((x+r)//2),str((y+b)//2))
                return
    with open("build/timeout.png","wb") as f:
        f.write(adb("exec-out","screencap","-p"))
    sys.exit("Timed out in Optimal waiting for " + phrase)

try:
    wait_for("angora rabbit")
    wait_for("pattern preview",swipe_up=True)
    wait_for("make a wrap, step by step", True)
    wait_for("factories",True,"make a wrap, step by step")
    wait_for("select shown",True)
    wait_for("copy for gmail",True)
    wait_for("copied 5 addresses")
    wait_for("add more",True)
    wait_for("show fewer")
    wait_for("clear all",True)
    adb("shell","input","keyevent","4")
    wait_for("try a pencil sketch",True)
    wait_for("make a repeat",True)
    for button in ("choose weave", "pocket weave"):
        wait_for(button, True)
    wait_for("two layers that trade places")
    for button in ("check threads", "get mill files", "review email with zip"):
        wait_for(button, True)
    wait_for("plum-study-pocket.zip")
    wait_for("choose email app", True)
    # Stop at the Android chooser. Never select a destination.
    for i in range(50):
        time.sleep(1)
        view = adb("shell", "dumpsys","activity","activities")
        if b'ChooserActivity' in view or b'android.intent.action.CHOOSER' in view:
            break
    else:
        sys.exit("Android chooser did not open")
    print("Optimal traced a drawing and chose pocket weave, created the ZIP and reached the Android chooser.")
finally:
    adb("shell", "rm", "-f", path)
PY
