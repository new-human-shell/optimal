#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
temp=$(mktemp -d "${TMPDIR:-/tmp}/optimal-test.XXXXXXXX")
trap 'rm -rf -- "$temp"' EXIT
javac -d "$temp" src/com/thedynamiclinker/optimal/ExportBuffer.java tests/ExportBufferTest.java
java -Xmx32m -cp "$temp" com.thedynamiclinker.optimal.ExportBufferTest "$temp"
