#!/usr/bin/env bash
# One-time setup. After this, the skill runs fully offline (no API keys, no cloud).
set -euo pipefail
S="$(cd "$(dirname "$0")" && pwd)"
command -v ffmpeg >/dev/null || { echo "need ffmpeg (brew install ffmpeg)"; exit 1; }
[ -x "$S/.venv/bin/python" ] || python3 -m venv --system-site-packages "$S/.venv"
"$S/.venv/bin/pip" install -q kokoro-onnx soundfile playwright faster-whisper
"$S/.venv/bin/python" -m playwright install chromium
mkdir -p "$S/models"
BASE=https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0
[ -s "$S/models/kokoro-v1.0.onnx" ] || curl -L -o "$S/models/kokoro-v1.0.onnx" "$BASE/kokoro-v1.0.onnx"
[ -s "$S/models/voices-v1.0.bin" ] || curl -L -o "$S/models/voices-v1.0.bin" "$BASE/voices-v1.0.bin"
echo "ready: $S/scripts/make_video.sh your/scenes.json"
