#!/usr/bin/env bash
# Offline APK build. Requires a JDK 17+, Android SDK platform 35+ and build-tools 35+.
set -euo pipefail
cd "$(dirname "$0")"

fail() { printf 'Build error: %s\n' "$*" >&2; exit 1; }

sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Android/Sdk}}"
[[ -d "$sdk/platforms" && -d "$sdk/build-tools" ]] || fail 'Set ANDROID_HOME to an installed Android SDK.'
if [[ -z "${COMPILE_SDK:-}" ]]; then
    COMPILE_SDK=$(for path in "$sdk"/platforms/android-*/android.jar; do
        [[ -f "$path" ]] || continue
        platform=${path%/android.jar}
        version=${platform##*android-}
        if [[ "$version" =~ ^[0-9]+$ ]]; then echo "$version"; fi
    done | sort -n | tail -1)
fi
[[ "$COMPILE_SDK" =~ ^[0-9]+$ && "$COMPILE_SDK" -ge 35 ]] || fail 'Install Android SDK platform 35 or later.'
android_jar="$sdk/platforms/android-$COMPILE_SDK/android.jar"
[[ -f "$android_jar" ]] || fail "Missing $android_jar"
if [[ -z "${BUILD_TOOLS:-}" ]]; then
    BUILD_TOOLS=$(for path in "$sdk"/build-tools/*/aapt2; do
        [[ -x "$path" ]] || continue
        version=${path%/aapt2}
        version=${version##*/}
        if [[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then echo "$version"; fi
    done | sort -V | tail -1)
fi
bt="$sdk/build-tools/$BUILD_TOOLS"
for tool in aapt2 d8 zipalign; do
    [[ -x "$bt/$tool" ]] || fail "Missing $tool. Install Android SDK build-tools 35 or newer."
done
for tool in javac java jar zip; do
    command -v "$tool" >/dev/null || fail "Missing $tool on PATH."
done
[[ -s assets/index.html ]] || fail 'Missing assets/index.html.'
VERSION_CODE="${VERSION_CODE:-23}"
VERSION_NAME="${VERSION_NAME:-1.8.3}"
[[ "$VERSION_CODE" =~ ^[1-9][0-9]*$ ]] || fail 'VERSION_CODE must be a positive integer.'
target="${TARGET_SDK:-$COMPILE_SDK}"
[[ "$target" =~ ^[0-9]+$ && "$target" -ge 35 && "$target" -le "$COMPILE_SDK" ]] \
    || fail 'TARGET_SDK should be between 35 and COMPILE_SDK.'

mkdir -p build
temp=$(mktemp -d "${TMPDIR:-/tmp}/optimal-build.XXXXXXXX")
trap 'rm -rf -- "$temp"' EXIT
mkdir -p "$temp/classes" "$temp/dex"
printf 'Building Optimal %s (%s) with Android %s, build-tools %s, target %s\n' \
    "$VERSION_NAME" "$VERSION_CODE" "$COMPILE_SDK" "$BUILD_TOOLS" "$target"
"$bt/aapt2" compile --dir res -o "$temp/resources.zip"
"$bt/aapt2" link -I "$android_jar" --manifest AndroidManifest.xml \
    --min-sdk-version 29 --target-sdk-version "$target" \
    --version-code "$VERSION_CODE" --version-name "$VERSION_NAME" \
    -A assets -o "$temp/app.apk" "$temp/resources.zip"
javac --release 8 -encoding UTF-8 -classpath "$android_jar" \
    -d "$temp/classes" src/com/thedynamiclinker/optimal/*.java src/org/yhwh/surface/*.java src/org/yhwh/runtime/*.java src/app/featurehost/*.java
jar --create --file "$temp/code.jar" -C "$temp/classes" .
"$bt/d8" --release --min-api 29 --lib "$android_jar" --output "$temp/dex" "$temp/code.jar"
zip -q -j -0 "$temp/app.apk" "$temp"/dex/classes*.dex
"$bt/zipalign" -f 4 "$temp/app.apk" "$temp/aligned.apk"
if [[ "${UNSIGNED:-0}" == 1 ]]; then
    "$bt/zipalign" -c 4 "$temp/aligned.apk"
    jar tf "$temp/aligned.apk" > "$temp/entries"
    if grep -qi '^META-INF/' "$temp/entries"; then
        fail 'Unexpected META-INF entry in unsigned APK.'
    fi
    mv -f "$temp/aligned.apk" build/optimal-unsigned.apk
    chmod 0644 build/optimal-unsigned.apk
    printf 'Unsigned APK ready at %s/build/optimal-unsigned.apk\n' "$PWD"
    exit 0
fi

# Keep keys and passwords outside both source control and build outputs.
[[ -x "$bt/apksigner" ]] || fail "Missing apksigner."
umask 077
if [[ -n "${OPTIMAL_KEYSTORE_BASE64:-}" ]]; then
    [[ -z "${OPTIMAL_KEYSTORE:-}" ]] || fail 'Supply either OPTIMAL_KEYSTORE or OPTIMAL_KEYSTORE_BASE64.'
    OPTIMAL_KEYSTORE="$temp/signing.jks"
    printf '%s' "$OPTIMAL_KEYSTORE_BASE64" | base64 --decode > "$OPTIMAL_KEYSTORE"
    unset OPTIMAL_KEYSTORE_BASE64
fi
if [[ -n "${OPTIMAL_KEYSTORE:-}" ]]; then
    [[ -s "$OPTIMAL_KEYSTORE" ]] || fail 'The configured keystore is missing or empty.'
    [[ -n "${OPTIMAL_STORE_PASSWORD:-}" && -n "${OPTIMAL_KEY_ALIAS:-}" ]] \
        || fail 'Set OPTIMAL_STORE_PASSWORD and OPTIMAL_KEY_ALIAS to use the configured keystore.'
    export OPTIMAL_KEY_PASSWORD="${OPTIMAL_KEY_PASSWORD:-$OPTIMAL_STORE_PASSWORD}"
else
    if [[ -n "${OPTIMAL_STORE_PASSWORD:-}${OPTIMAL_KEY_ALIAS:-}${OPTIMAL_KEY_PASSWORD:-}" ]]; then
        fail 'Signing environment incomplete. Set OPTIMAL_KEYSTORE or OPTIMAL_KEYSTORE_BASE64.'
    fi
    keys="$HOME/.android/optimal"
    mkdir -p "$keys"
    OPTIMAL_KEYSTORE="$keys/local.p12"
    OPTIMAL_KEY_ALIAS=optimal
    if [[ ! -e "$OPTIMAL_KEYSTORE" && ! -e "$keys/local.pass" ]]; then
        od -An -N32 -tx1 /dev/urandom | tr -d ' \n' > "$keys/local.pass"
        export OPTIMAL_STORE_PASSWORD="$(cat "$keys/local.pass")"
        keytool -genkeypair -noprompt -keystore "$OPTIMAL_KEYSTORE" -storetype PKCS12 \
            -storepass:env OPTIMAL_STORE_PASSWORD -keypass:env OPTIMAL_STORE_PASSWORD \
            -alias "$OPTIMAL_KEY_ALIAS" -keyalg RSA -keysize 3072 -validity 10950 \
            -dname "CN=Optimal, O=Local build"
        printf 'Local signing key created in %s. Keep it to sign compatible updates.\n' "$keys" >&2
    fi
    [[ -s "$OPTIMAL_KEYSTORE" && -s "$keys/local.pass" ]] || fail "Incomplete key in $keys."
    export OPTIMAL_STORE_PASSWORD="$(cat "$keys/local.pass")"
    export OPTIMAL_KEY_PASSWORD="$OPTIMAL_STORE_PASSWORD"
    if [[ -n "${CI:-}" ]]; then
        printf 'Warning: A fresh CI runner generates a different local key. Use a persistent key for updates.\n' >&2
    fi
fi
export OPTIMAL_STORE_PASSWORD
"$bt/apksigner" sign --ks "$OPTIMAL_KEYSTORE" --ks-key-alias "$OPTIMAL_KEY_ALIAS" \
    --ks-pass env:OPTIMAL_STORE_PASSWORD --key-pass env:OPTIMAL_KEY_PASSWORD \
    --out "$temp/optimal.apk" "$temp/aligned.apk"
"$bt/apksigner" verify --verbose --print-certs "$temp/optimal.apk"
"$bt/zipalign" -c 4 "$temp/optimal.apk"
mv -f "$temp/optimal.apk" build/optimal.apk
chmod 0644 build/optimal.apk
printf 'APK ready at %s/build/optimal.apk\n' "$PWD"
